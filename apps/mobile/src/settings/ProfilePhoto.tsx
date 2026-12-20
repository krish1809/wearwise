import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert as Confirm, View } from "react-native";

import { useApiImage } from "../api/photos";
import { problemFrom } from "../api/errors";
import { type User, useAuth } from "../auth/AuthProvider";
import { AppText, Button, Card, toast } from "../components";
import { useTheme } from "../theme";
import { PhotoProblem, UPLOAD_FAILED } from "../wardrobe/photos";
import { useRemoveProfilePhoto, useUploadProfilePhoto } from "./account";

const SIZE = 96;

function initials(user: User): string {
  const source = user.name?.trim() || user.email;
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/** The round photo, or the person's initials, as the website's Avatar. */
export function Avatar({ user }: { user: User }) {
  const { colors } = useTheme();
  const source = useApiImage(user.photo?.url);
  return (
    <View
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        overflow: "hidden",
        backgroundColor: colors.tile,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {source ? (
        <Image
          source={source}
          accessible
          accessibilityLabel="Your profile photo"
          style={{ width: SIZE, height: SIZE }}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      ) : (
        <AppText
          variant="title"
          accessibilityLabel="No profile photo yet"
          style={{ fontSize: 28, lineHeight: 34 }}
        >
          {initials(user)}
        </AppText>
      )}
    </View>
  );
}

/**
 * One private profile photo, as the website's profile-photo.tsx. The phone's own picker crops
 * it to a square; it's then drawn again at 512 px, so its metadata stays on the phone.
 */
export function ProfilePhoto({ user }: { user: User }) {
  const { space } = useTheme();
  const { accountChanged } = useAuth();
  const upload = useUploadProfilePhoto();
  const remove = useRemoveProfilePhoto();
  const [error, setError] = useState<string | null>(null);

  async function choose() {
    setError(null);
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
        exif: false,
      });
    } catch {
      setError(UPLOAD_FAILED);
      return;
    }
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    upload.mutate(asset, {
      onSuccess: (photo) => {
        accountChanged({ ...user, photo });
        toast.success("Photo saved");
      },
      onError: (failure) =>
        setError(
          failure instanceof PhotoProblem ? failure.message : UPLOAD_FAILED,
        ),
    });
  }

  function askToRemove() {
    Confirm.alert(
      "Remove your profile photo?",
      "It's deleted straight away, and your initials show in its place.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove photo",
          style: "destructive",
          onPress: () =>
            remove.mutate(undefined, {
              onSuccess: () => {
                accountChanged({ ...user, photo: null });
                toast.success("Photo removed");
              },
              onError: (failure) => setError(problemFrom(failure).message),
            }),
        },
      ],
    );
  }

  return (
    <Card style={{ gap: space[3] }}>
      <View style={{ gap: space[0] }}>
        <AppText variant="title" accessibilityRole="header">
          Profile photo
        </AppText>
        <AppText color="ink-soft">
          Only you can see this photo. It isn&apos;t analysed or sent to any AI,
          and you can remove it at any time.
        </AppText>
      </View>
      <Avatar user={user} />
      {user.is_demo ? (
        <AppText>Make your own account to add a photo.</AppText>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          <Button
            label={user.photo ? "Change photo" : "Add photo"}
            variant="secondary"
            loading={upload.isPending}
            disabled={remove.isPending}
            onPress={() => void choose()}
          />
          {user.photo && (
            <Button
              label="Remove photo"
              variant="quiet"
              loading={remove.isPending}
              disabled={upload.isPending}
              onPress={askToRemove}
            />
          )}
        </View>
      )}
      {error && (
        <AppText
          color="skip"
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
        >
          {error}
        </AppText>
      )}
    </Card>
  );
}
