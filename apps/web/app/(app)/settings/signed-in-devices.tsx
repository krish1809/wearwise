"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { ApiRequestError, problemFrom, readApiError } from "@/lib/api/errors";
import type { components } from "@wearwise/api-client";
import { dayPhrase, isoDay } from "@/lib/dates";

type Device = components["schemas"]["DeviceOut"];

const devicesQueryKey = ["devices"] as const;

function when(timestamp: string): string {
  return dayPhrase(isoDay(new Date(timestamp)));
}

/** Every browser and phone logged in to the account, each of which can be logged out. */
export function SignedInDevices() {
  const devices = useQuery({
    queryKey: devicesQueryKey,
    queryFn: async (): Promise<Device[]> => {
      const { data, error } = await api.GET("/api/v1/auth/devices");
      if (data !== undefined) return data;
      throw new ApiRequestError(readApiError(error));
    },
  });

  return (
    <Card>
      <CardTitle>Where you&apos;re logged in</CardTitle>
      <CardDescription className="mt-1">
        Each browser or phone logged in to your account. One you log out stops
        working within 15 minutes.
      </CardDescription>
      <div className="mt-4">
        {devices.data === undefined ? (
          devices.isError ? (
            <p className="text-sm">Couldn&apos;t load this. Try again later.</p>
          ) : (
            <Skeleton className="h-16 w-full" />
          )
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-line">
              {devices.data.map((device) => (
                <DeviceRow key={device.id} device={device} />
              ))}
            </ul>
            <div className="mt-4">
              <LogOutEverywhere />
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function DeviceRow({ device }: { device: Device }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const logOut = useMutation({
    mutationFn: async () => {
      const { error, response } = await api.DELETE(
        "/api/v1/auth/devices/{family_id}",
        { params: { path: { family_id: device.id } } },
      );
      if (!response.ok) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: () => {
      if (device.current) {
        // This browser is logged out too, as from the menu.
        queryClient.clear();
        router.replace("/");
        toast("You're logged out.");
        return;
      }
      void queryClient.invalidateQueries({ queryKey: devicesQueryKey });
      toast.success(`${device.label} is logged out.`);
    },
    onError: (error) => toast.error(problemFrom(error).message),
  });

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="font-medium">
          {device.label}
          {device.current && (
            <span className="ml-2 rounded-full bg-tile px-2 py-0.5 text-sm font-normal text-ink-soft">
              This device
            </span>
          )}
        </p>
        <p className="text-sm text-ink-soft">
          Last used {when(device.last_used_at)}, logged in{" "}
          {when(device.signed_in_at)}
        </p>
      </div>
      <Button
        variant="secondary"
        loading={logOut.isPending}
        onClick={() => logOut.mutate()}
        aria-label={
          device.current
            ? "Log out this device"
            : `Log out ${device.label}, last used ${when(device.last_used_at)}`
        }
      >
        Log out
      </Button>
    </li>
  );
}

function LogOutEverywhere() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const logOut = useMutation({
    mutationFn: async () => {
      const { error, response } = await api.POST("/api/v1/auth/logout-all");
      if (!response.ok) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: () => {
      queryClient.clear();
      router.replace("/login");
      toast("You're logged out everywhere.");
    },
    onError: (error) => toast.error(problemFrom(error).message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Once it's pressed, the outcome shows before the dialog can close.
        if (!next && logOut.isPending) return;
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary">Log out everywhere</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log out everywhere?</DialogTitle>
          <DialogDescription>
            Every browser and phone logged in to your account is logged out:
            this one now, the others within 15 minutes. You&apos;ll need to log
            in again on each.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            loading={logOut.isPending}
            onClick={() => logOut.mutate()}
          >
            Log out everywhere
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
