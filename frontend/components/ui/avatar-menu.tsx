"use client";

import { LogOut, Monitor, Moon, Settings, Sun } from "lucide-react";
import Link from "next/link";

import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type ThemeChoice, useTheme } from "@/lib/theme";
import { cn, focusRing } from "@/lib/utils";

type AvatarMenuProps = {
  name: string | null;
  email: string;
  /** The small profile photo; the initials show without one. */
  photoUrl?: string | null;
  settingsHref: string;
  onLogOut: () => void;
  /** Start open; the style guide uses this to show the menu. */
  defaultOpen?: boolean;
};

function AvatarMenu({
  name,
  email,
  photoUrl,
  settingsHref,
  onLogOut,
  defaultOpen,
}: AvatarMenuProps) {
  const [theme, setTheme] = useTheme();
  return (
    <DropdownMenu defaultOpen={defaultOpen} modal={false}>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className={cn(
          "grid size-11 rounded-full bg-tile font-medium text-ink transition-colors hover:bg-line data-open:bg-line",
          // With a photo, the photo dims instead, so hover and open still show.
          "[&_img]:transition-opacity hover:[&_img]:opacity-80 data-open:[&_img]:opacity-80",
          focusRing,
        )}
      >
        <Avatar
          name={name}
          email={email}
          photoUrl={photoUrl}
          className="size-full"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          {name && <p className="truncate font-medium">{name}</p>}
          <p className="truncate text-sm text-ink-soft">{email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={settingsHref}>
            <Settings aria-hidden />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-sm text-ink-soft">
          Theme
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => setTheme(value as ThemeChoice)}
        >
          <DropdownMenuRadioItem value="system">
            <Monitor aria-hidden />
            Like this device
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light">
            <Sun aria-hidden />
            Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon aria-hidden />
            Dark
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onLogOut}>
          <LogOut aria-hidden />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { AvatarMenu };
