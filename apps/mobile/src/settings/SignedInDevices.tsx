import { useQueryClient } from "@tanstack/react-query";
import { Alert as Confirm, View } from "react-native";

import { ApiRequestError, problemFrom } from "../api/errors";
import { endSession } from "../auth/session";
import { AppText, Button, Card, Skeleton, toast } from "../components";
import { dayPhrase, todayIso } from "../lib/dates";
import { useTheme } from "../theme";
import {
  type Device,
  devicesQueryKey,
  useDevices,
  useLogOutDevice,
  useLogOutEverywhere,
} from "./account";

function when(timestamp: string): string {
  return dayPhrase(todayIso(new Date(timestamp)));
}

/** Every browser and phone logged in to the account, each of which can be logged out. */
export function SignedInDevices() {
  const { space } = useTheme();
  const devices = useDevices();
  return (
    <Card style={{ gap: space[3] }}>
      <View style={{ gap: space[0] }}>
        <AppText variant="title" accessibilityRole="header">
          Where you&apos;re logged in
        </AppText>
        <AppText color="ink-soft">
          Each browser or phone logged in to your account. One you log out stops
          working within 15 minutes.
        </AppText>
      </View>
      {devices.data === undefined ? (
        devices.isError ? (
          <AppText>Couldn&apos;t load this. Try again later.</AppText>
        ) : (
          <Skeleton height={64} />
        )
      ) : (
        <View style={{ gap: space[4] }}>
          {devices.data.map((device) => (
            <DeviceRow key={device.id} device={device} />
          ))}
          <LogOutEverywhere />
        </View>
      )}
    </Card>
  );
}

function DeviceRow({ device }: { device: Device }) {
  const { space } = useTheme();
  const queryClient = useQueryClient();
  const logOut = useLogOutDevice();

  function press() {
    logOut.mutate(device.id, {
      onSuccess: () => {
        if (device.current) {
          // This phone is logged out too, as with Log out; the gate moves to Welcome.
          void endSession().catch(() => undefined);
          toast("You're logged out.");
          return;
        }
        void queryClient.invalidateQueries({ queryKey: devicesQueryKey });
        toast.success(`${device.label} is logged out.`);
      },
      onError: (error) => {
        // This phone was already logged out elsewhere: what was asked for.
        if (
          device.current &&
          error instanceof ApiRequestError &&
          error.problem.code === "not_found"
        ) {
          void endSession().catch(() => undefined);
          toast("You're logged out.");
          return;
        }
        toast.error(problemFrom(error).message);
      },
    });
  }

  return (
    <View style={{ gap: space[1] }}>
      <AppText variant="label">
        {device.label}
        {device.current ? " · This device" : ""}
      </AppText>
      <AppText variant="small" color="ink-soft">
        Last used {when(device.last_used_at)}, logged in{" "}
        {when(device.signed_in_at)}
      </AppText>
      <View style={{ alignItems: "flex-start" }}>
        <Button
          label="Log out"
          variant="secondary"
          loading={logOut.isPending}
          onPress={press}
          accessibilityLabel={
            device.current
              ? "Log out this device"
              : `Log out ${device.label}, last used ${when(device.last_used_at)}`
          }
        />
      </View>
    </View>
  );
}

function LogOutEverywhere() {
  const logOut = useLogOutEverywhere();

  function ask() {
    Confirm.alert(
      "Log out everywhere?",
      "Every browser and phone logged in to your account is logged out: this one now, the others within 15 minutes. You'll need to log in again on each.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Log out everywhere",
          style: "destructive",
          onPress: () =>
            logOut.mutate(undefined, {
              onSuccess: () => {
                void endSession().catch(() => undefined);
                toast("You're logged out everywhere.");
              },
              onError: (error) => toast.error(problemFrom(error).message),
            }),
        },
      ],
    );
  }

  return (
    <View style={{ alignItems: "flex-start" }}>
      <Button
        label="Log out everywhere"
        variant="secondary"
        loading={logOut.isPending}
        onPress={ask}
      />
    </View>
  );
}
