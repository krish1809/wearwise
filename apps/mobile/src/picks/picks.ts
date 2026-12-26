/** Weekly picks, as the website's apps/web/lib/digests.ts. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { components } from "@wearwise/api-client";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";

export type Digest = components["schemas"]["DigestOut"];
export type DigestPick = components["schemas"]["PickOut"];

const digestQueryKey = ["digest", "latest"] as const;

/** The latest weekly picks; null before there are any. */
export function useLatestDigest() {
  return useQuery({
    queryKey: digestQueryKey,
    queryFn: async (): Promise<Digest | null> => {
      const { data, error, response } = await api.GET("/api/v1/digests/latest");
      if (data !== undefined) return data;
      if (response.status === 404) return null;
      throw new ApiRequestError(readApiError(error));
    },
  });
}

/** Work out this week's picks now, without emailing them. */
export function useWorkOutPicks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<Digest> => {
      const { data, error } = await api.POST("/api/v1/digests/preview");
      if (data !== undefined) return data;
      throw new ApiRequestError(readApiError(error));
    },
    onSuccess: (digest) => queryClient.setQueryData(digestQueryKey, digest),
  });
}

/** "Not for me", or taking it back. */
export function useNotForMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      notForMe,
    }: {
      id: string;
      notForMe: boolean;
    }): Promise<Digest> => {
      const path = "/api/v1/digest-picks/{pick_id}/not-for-me";
      const options = { params: { path: { pick_id: id } } };
      const { data, error } = notForMe
        ? await api.POST(path, options)
        : await api.DELETE(path, options);
      if (data !== undefined) return data;
      throw new ApiRequestError(readApiError(error));
    },
    onSuccess: (digest) => queryClient.setQueryData(digestQueryKey, digest),
  });
}
