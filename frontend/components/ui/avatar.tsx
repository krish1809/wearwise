"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

/** Up to two letters for the avatar: from the name if there is one, otherwise the email. */
export function initials(name: string | null, email: string): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return email.slice(0, 1).toUpperCase();
}

type AvatarProps = {
  name: string | null;
  email: string;
  /** The profile photo's address. Without one, or when it fails to load, the initials show. */
  photoUrl?: string | null;
  /** Describes the photo where it stands on its own; leave it out inside a labelled control. */
  alt?: string;
  /** Size, background, and text size come from where the avatar is used. */
  className?: string;
};

/** A round profile photo, or the person's initials. */
export function Avatar({ name, email, photoUrl, alt, className }: AvatarProps) {
  // The address that failed, so a new photo gets its own try.
  const [failed, setFailed] = useState<string | null>(null);
  const showPhoto = photoUrl && photoUrl !== failed;
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-content-center overflow-hidden rounded-full font-medium",
        // A faint edge, so a photo with a pale background still reads as a circle.
        showPhoto && "ring-1 ring-line",
        className,
      )}
    >
      {showPhoto ? (
        // A private photo behind the login, so it can't go through Next's image optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt={alt ?? ""}
          decoding="async"
          className="absolute inset-0 size-full object-cover"
          onError={() => setFailed(photoUrl)}
        />
      ) : (
        <span aria-hidden>{initials(name, email)}</span>
      )}
    </span>
  );
}
