"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { TextLink } from "@/components/text-link";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { problemFrom } from "@/lib/api/errors";
import type { User } from "@/lib/auth";
import { NOT_A_PHOTO, PhotoProblem, preparePhoto } from "@/lib/photo-upload";
import { useRemoveProfilePhoto } from "@/lib/profile-photo";

import { PhotoCropDialog } from "./photo-crop-dialog";

/** One private profile photo: chosen, cropped to a square, and shown round. */
export function ProfilePhoto({ user }: { user: User }) {
  const errorId = useId();
  const input = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  // The chosen photo, shrunk and upright, as an object URL for the crop dialog.
  const [chosen, setChosen] = useState<string | null>(null);
  const [cropping, setCropping] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Set when a removal succeeds, so focus moves to Add photo as the dialog closes.
  const removed = useRef(false);
  const remove = useRemoveProfilePhoto();

  // Each chosen photo stays in memory until the next one is chosen or Settings closes.
  useEffect(
    () => () => {
      if (chosen) URL.revokeObjectURL(chosen);
    },
    [chosen],
  );

  async function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    setOpening(true);
    try {
      const prepared = await preparePhoto(file);
      setChosen(URL.createObjectURL(prepared));
      setCropping(true);
      setOpening(false);
    } catch (failure) {
      // Focus left the button while it was busy; put it back next to the message.
      flushSync(() => {
        setOpening(false);
        setError(
          failure instanceof PhotoProblem ? failure.message : NOT_A_PHOTO,
        );
      });
      chooseButton.current?.focus();
    }
  }

  function confirmRemove() {
    remove.mutate(undefined, {
      onSuccess: () => {
        removed.current = true;
        setConfirming(false);
        toast.success("Photo removed");
      },
      onError: (failure) => {
        setConfirming(false);
        setError(problemFrom(failure).message);
      },
    });
  }

  return (
    <Card>
      <CardTitle>Profile photo</CardTitle>
      <CardDescription className="mt-1">
        Only you can see this photo. It isn&apos;t analysed or sent to any AI,
        and you can remove it at any time.
      </CardDescription>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar
          name={user.name}
          email={user.email}
          photoUrl={user.photo?.url}
          alt="Your profile photo"
          className="size-24 bg-tile text-2xl text-ink"
        />
        {user.is_demo ? (
          <p className="text-sm">
            <TextLink href="/register">Create an account</TextLink> to add a
            photo.
          </p>
        ) : (
          <div className="flex flex-wrap gap-3">
            <input
              ref={input}
              type="file"
              // Phones offer the camera and the gallery for image/*.
              accept="image/*"
              // The button below opens it.
              tabIndex={-1}
              aria-hidden
              className="sr-only"
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <Button
              ref={chooseButton}
              type="button"
              variant="secondary"
              loading={opening}
              aria-describedby={error ? errorId : undefined}
              onClick={() => input.current?.click()}
            >
              {user.photo ? "Change photo" : "Add photo"}
            </Button>
            {user.photo && (
              <Button
                type="button"
                variant="quiet"
                onClick={() => setConfirming(true)}
              >
                Remove photo
              </Button>
            )}
          </div>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-3 text-sm text-skip">
          {error}
        </p>
      )}

      <PhotoCropDialog
        open={cropping}
        src={chosen}
        onClose={() => setCropping(false)}
        returnFocusTo={chooseButton}
      />

      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          // Once Remove is pressed, the outcome shows before the dialog can close.
          if (!open && remove.isPending) return;
          setConfirming(open);
        }}
      >
        <DialogContent
          closeDisabled={remove.isPending}
          onCloseAutoFocus={(event) => {
            // The Remove button goes with the photo, so Add photo takes the focus.
            if (removed.current) {
              removed.current = false;
              event.preventDefault();
              chooseButton.current?.focus();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Remove your profile photo?</DialogTitle>
            <DialogDescription>
              It&apos;s deleted straight away, and your initials show in its
              place.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button
                type="button"
                variant="secondary"
                disabled={remove.isPending}
              >
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              loading={remove.isPending}
              onClick={confirmRemove}
            >
              Remove photo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
