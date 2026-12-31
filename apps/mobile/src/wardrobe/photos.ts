/**
 * Photos for items, as the website's apps/web/lib/photo-upload.ts: shrunk on the phone before
 * they're sent, the longest side to 2000 px, saved as JPEG. A 5 MB phone photo becomes about
 * half a megabyte, so uploads are quick on mobile data. Drawing the photo again also drops its
 * metadata, so the location a phone records never leaves it. The API checks and converts the
 * file again, whatever sends it.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import type { components } from "@wearwise/api-client";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { ImagePickerAsset } from "expo-image-picker";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";
import { photoForm } from "../api/photos";

export type Photo = components["schemas"]["PhotoOut"];
export type PhotoRef = components["schemas"]["PhotoRef"];

const MB = 1024 * 1024;
const MAX_SIDE = 2000;

/** The biggest original accepted; it is shrunk before upload. */
export const MAX_ORIGINAL_MB = 25;

export const NOT_A_PHOTO =
  "That photo couldn't be read. Try another, or take a new one.";
export const UPLOAD_FAILED =
  "Couldn't upload the photo. Check your connection and try again.";

export const CUTOUT_FAILED =
  "Couldn't remove the background. Check your connection and try again.";

/** A problem with the chosen photo, described for the person. */
export class PhotoProblem extends Error {}

export function tooLarge(size: number | undefined): string | null {
  if (size === undefined || size <= MAX_ORIGINAL_MB * MB) return null;
  return `That photo is ${(size / MB).toFixed(1)} MB. Photos can be up to ${MAX_ORIGINAL_MB} MB.`;
}

/** The photo, upright, at most 2000 px on its longest side, as a JPEG without metadata. */
export async function preparePhoto(asset: ImagePickerAsset): Promise<string> {
  const large = tooLarge(asset.fileSize);
  if (large) throw new PhotoProblem(large);
  const context = ImageManipulator.manipulate(asset.uri);
  try {
    // One side is enough: the other keeps the photo's shape.
    if (Math.max(asset.width, asset.height) > MAX_SIDE) {
      context.resize(
        asset.width >= asset.height
          ? { width: MAX_SIDE }
          : { height: MAX_SIDE },
      );
    }
    const image = await context.renderAsync();
    const saved = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.9,
    });
    // The full-size pictures are freed now: twenty in a row would fill a phone's memory.
    image.release();
    return saved.uri;
  } catch {
    throw new PhotoProblem(NOT_A_PHOTO);
  } finally {
    context.release();
  }
}

async function ok<T>(
  request: Promise<{ data?: T; error?: unknown }>,
): Promise<T> {
  const { data, error } = await request;
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

export function useUploadPhoto() {
  return useMutation({
    mutationFn: async (asset: ImagePickerAsset): Promise<Photo> => {
      const uri = await preparePhoto(asset);
      const form = photoForm(uri);
      let result;
      try {
        result = await api.POST("/api/v1/photos", {
          body: form as unknown as { file: string },
          bodySerializer: (body) => body as unknown as FormData,
        });
      } catch (error) {
        // The screen says only that it failed; the cause goes to the device log.
        console.warn("Photo upload failed", error);
        throw new PhotoProblem(UPLOAD_FAILED);
      }
      if (result.data) return result.data;
      const problem = readApiError(result.error);
      throw new PhotoProblem(problem.fields.file ?? problem.message);
    },
  });
}

/** A new photo of the piece without its background; the original isn't changed. */
export function useRemoveBackground() {
  return useMutation({
    mutationFn: async (photoId: string): Promise<Photo> => {
      let result;
      try {
        result = await api.POST("/api/v1/photos/{photo_id}/cutout", {
          params: { path: { photo_id: photoId } },
        });
      } catch (error) {
        console.warn("Removing a background failed", error);
        throw new PhotoProblem(CUTOUT_FAILED);
      }
      if (result.data) return result.data;
      throw new PhotoProblem(readApiError(result.error).message);
    },
  });
}

/** Whether the stylist and photo tagging can be used; off until a key is set. */
export function useAIStatus() {
  return useQuery({
    queryKey: ["ai-status"],
    queryFn: () => ok(api.GET("/api/v1/ai/status")),
    staleTime: 5 * 60_000,
  });
}

export function useTagPhoto() {
  return useMutation({
    mutationFn: (photoId: string) =>
      ok(
        api.POST("/api/v1/photos/{photo_id}/tag", {
          params: { path: { photo_id: photoId } },
        }),
      ),
  });
}
