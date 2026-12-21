/**
 * The account's sign-in parts, as the website's settings: how you sign in, where you're
 * logged in, the weekly email, the profile photo, and deleting the account. The phone signs
 * in with tokens, not cookies, so logging out everywhere uses the apps' own route (D70).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@wearwise/api-client";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { ImagePickerAsset } from "expo-image-picker";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";
import { photoForm } from "../api/photos";
import { PhotoProblem, tooLarge, UPLOAD_FAILED } from "../wardrobe/photos";

export type Methods = components["schemas"]["MethodsOut"];
export type Device = components["schemas"]["DeviceOut"];
export type DigestSettings = components["schemas"]["DigestSettingsOut"];
export type ProfilePhoto = components["schemas"]["ProfilePhotoOut"];

export const methodsQueryKey = ["auth", "methods"] as const;
export const devicesQueryKey = ["devices"] as const;
const digestSettingsQueryKey = ["digest", "settings"] as const;

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/** The side of the square that's sent: the biggest size the API keeps. */
export const SENT_SIDE = 512;

async function ok<T>(
  request: Promise<{ data?: T; error?: unknown }>,
): Promise<T> {
  const { data, error } = await request;
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

/** For routes that answer 204: throws the API's problem unless it worked. */
async function done(
  request: Promise<{ error?: unknown; response: Response }>,
): Promise<void> {
  const { error, response } = await request;
  if (!response.ok) throw new ApiRequestError(readApiError(error));
}

export function useMethods() {
  return useQuery({
    queryKey: methodsQueryKey,
    queryFn: () => ok(api.GET("/api/v1/auth/methods")),
  });
}

export function useDisconnectGoogle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => done(api.DELETE("/api/v1/auth/google")),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: methodsQueryKey }),
  });
}

export function useAddPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (password: string) =>
      done(api.POST("/api/v1/auth/password", { body: { password } })),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: methodsQueryKey }),
  });
}

export function useDevices() {
  return useQuery({
    queryKey: devicesQueryKey,
    queryFn: () => ok(api.GET("/api/v1/auth/devices")),
  });
}

export function useLogOutDevice() {
  return useMutation({
    mutationFn: (id: string) =>
      done(
        api.DELETE("/api/v1/auth/devices/{family_id}", {
          params: { path: { family_id: id } },
        }),
      ),
  });
}

export function useLogOutEverywhere() {
  return useMutation({
    mutationFn: () => done(api.POST("/api/v1/auth/app/logout-all")),
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (confirmEmail: string) =>
      done(
        api.POST("/api/v1/account/delete", {
          body: { confirm_email: confirmEmail },
        }),
      ),
  });
}

export function useDigestSettings() {
  return useQuery({
    queryKey: digestSettingsQueryKey,
    queryFn: () => ok(api.GET("/api/v1/digest-settings")),
  });
}

type DigestChange =
  | { action: "on"; weekday: number }
  | { action: "off" }
  | { action: "day"; weekday: number };

/** Turn the weekly email on (a confirmation link goes out first if the address isn't
 * confirmed yet), off, or move it to another day. */
export function useChangeDigestSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: DigestChange) =>
      ok(
        change.action === "on"
          ? api.POST("/api/v1/digest-settings/on", {
              body: { weekday: change.weekday },
            })
          : change.action === "off"
            ? api.POST("/api/v1/digest-settings/off")
            : api.PATCH("/api/v1/digest-settings", {
                body: { weekday: change.weekday },
              }),
      ),
    onSuccess: (found) =>
      queryClient.setQueryData(digestSettingsQueryKey, found),
  });
}

/**
 * The square the person cropped in the system picker, drawn again at 512 × 512 as a JPEG,
 * so its metadata stays on the phone. As the website's cropToBlob.
 */
export async function prepareProfilePhoto(
  asset: ImagePickerAsset,
): Promise<string> {
  const large = tooLarge(asset.fileSize);
  if (large) throw new PhotoProblem(large);
  try {
    const context = ImageManipulator.manipulate(asset.uri);
    // The centre square first: a picker's crop can be a pixel off, or ignore the shape.
    const side = Math.min(asset.width, asset.height);
    context.crop({
      originX: Math.floor((asset.width - side) / 2),
      originY: Math.floor((asset.height - side) / 2),
      width: side,
      height: side,
    });
    context.resize({ width: SENT_SIDE, height: SENT_SIDE });
    const image = await context.renderAsync();
    const saved = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.9,
    });
    return saved.uri;
  } catch {
    throw new PhotoProblem(
      "That photo couldn't be read. Try another, or take a new one.",
    );
  }
}

export function useUploadProfilePhoto() {
  return useMutation({
    mutationFn: async (asset: ImagePickerAsset): Promise<ProfilePhoto> => {
      const uri = await prepareProfilePhoto(asset);
      const form = photoForm(uri);
      let result;
      try {
        result = await api.PUT("/api/v1/profile/photo", {
          body: form as unknown as { file: string },
          bodySerializer: (body) => body as unknown as FormData,
        });
      } catch (error) {
        // The screen says only that it failed; the cause goes to the device log.
        console.warn("Profile photo upload failed", error);
        throw new PhotoProblem(UPLOAD_FAILED);
      }
      if (result.data) return result.data;
      const problem = readApiError(result.error);
      throw new PhotoProblem(problem.fields.file ?? problem.message);
    },
  });
}

export function useRemoveProfilePhoto() {
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.DELETE("/api/v1/profile/photo");
      // 404: it was already removed elsewhere, which is what was asked for.
      if (!response.ok && response.status !== 404) {
        throw new ApiRequestError(readApiError(error));
      }
    },
  });
}
