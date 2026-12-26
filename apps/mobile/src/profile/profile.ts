/** The profile and the lists its forms offer, as the website's apps/web/lib/profile.ts. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@wearwise/api-client";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";

export type Profile = components["schemas"]["ProfileOut"];
export type ProfileChanges = components["schemas"]["ProfileUpdate"];
export type Reference = components["schemas"]["ReferenceOut"];
export type ColorFamily = components["schemas"]["ColorFamilyOut"];

export const profileQueryKey = ["profile"] as const;
export const referenceQueryKey = ["reference"] as const;

// The number of onboarding steps; the backend checks the same number.
export const ONBOARDING_STEPS = 6;

/** The lists the forms offer. They change only when the API is deployed. */
export function useReference() {
  return useQuery({
    queryKey: referenceQueryKey,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/reference");
      if (data) return data;
      throw new ApiRequestError(readApiError(error));
    },
    staleTime: Infinity,
  });
}

export function useProfile() {
  return useQuery({
    queryKey: profileQueryKey,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/profile");
      if (data) return data;
      throw new ApiRequestError(readApiError(error));
    },
    staleTime: 5 * 60_000,
  });
}

/** Save some answers. Only the fields given change; null clears one. */
export function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: ProfileChanges) => {
      const { data, error } = await api.PATCH("/api/v1/profile", {
        body: changes,
      });
      if (data) return data;
      throw new ApiRequestError(readApiError(error));
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(profileQueryKey, profile);
      // Remix goes by the occasions, and stays open behind Settings.
      void queryClient.invalidateQueries({ queryKey: ["outfits", "remix"] });
      // The plan goes by the city, the weather setting and the usual week.
      void queryClient.invalidateQueries({ queryKey: ["plan"] });
      // What a purchase would add goes by the occasions and the budget; what the wardrobe can
      // do, by the occasions.
      for (const key of ["candidates", "candidate", "shopping", "insights"])
        void queryClient.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Mark onboarding done. `skipped` is true for "Skip all", so Home offers to finish later. */
export function useFinishOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (skipped: boolean) => {
      const { error, response } = await api.POST("/api/v1/onboarding/finish", {
        body: { skipped },
      });
      if (!response.ok) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileQueryKey });
    },
  });
}

/** The list with the value added, or removed if it was there. Order of choosing is kept. */
export function toggle(values: readonly string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((existing) => existing !== value)
    : [...values, value];
}

/** "Not now" on Home's reminder to finish setting up. */
export function useDismissOnboardingReminder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.POST(
        "/api/v1/onboarding/reminder/dismiss",
      );
      if (!response.ok) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: () => {
      queryClient.setQueryData<Profile>(profileQueryKey, (profile) =>
        profile ? { ...profile, show_onboarding_reminder: false } : profile,
      );
    },
  });
}

/** Every field of a section set back to "not answered". */
export function clearing(
  fields: readonly (keyof ProfileChanges)[],
): ProfileChanges {
  return Object.fromEntries(fields.map((field) => [field, null]));
}
