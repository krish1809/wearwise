import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api/client";
import { ApiRequestError, readApiError } from "@/lib/api/errors";
import { meQueryKey, type User } from "@/lib/auth";
import { type Crop, type Size, square } from "@/lib/crop";
import { PhotoProblem } from "@/lib/photo-upload";

/** The side of the square that's sent: the biggest size the API keeps. */
export const SENT_SIDE = 512;

export const NOT_SAVED =
  "This browser couldn't save the cropped photo. Try again.";

/** The chosen square of the photo, drawn at 512 × 512 and saved as a JPEG. */
export async function cropToBlob(
  photo: CanvasImageSource,
  size: Size,
  crop: Crop,
): Promise<Blob> {
  const { left, top, side } = square(crop, size);
  const canvas = document.createElement("canvas");
  canvas.width = SENT_SIDE;
  canvas.height = SENT_SIDE;
  const context = canvas.getContext("2d");
  if (!context) throw new PhotoProblem(NOT_SAVED);
  context.imageSmoothingQuality = "high";
  context.drawImage(photo, left, top, side, side, 0, 0, SENT_SIDE, SENT_SIDE);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob) throw new PhotoProblem(NOT_SAVED);
  return blob;
}

/** Keeps the cached current user in step, so the avatar changes without another request. */
function setPhoto(
  queryClient: ReturnType<typeof useQueryClient>,
  photo: User["photo"],
) {
  queryClient.setQueryData<User | null>(meQueryKey, (user) =>
    user ? { ...user, photo } : user,
  );
}

export function useUploadProfilePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (square: Blob) => {
      const form = new FormData();
      form.append("file", square, "photo.jpg");
      const { data, error } = await api.PUT("/api/v1/profile/photo", {
        body: form as unknown as { file: string },
        bodySerializer: (body) => body as unknown as FormData,
      });
      if (data) return data;
      const problem = readApiError(error);
      throw new PhotoProblem(problem.fields.file ?? problem.message);
    },
    onSuccess: (photo) => setPhoto(queryClient, photo),
  });
}

export function useRemoveProfilePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.DELETE("/api/v1/profile/photo");
      // 404: it was already removed, in another tab, which is what was asked for.
      if (!response.ok && response.status !== 404) {
        throw new ApiRequestError(readApiError(error));
      }
    },
    onSuccess: () => setPhoto(queryClient, null),
  });
}
