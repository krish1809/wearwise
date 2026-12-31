import Camera from "lucide-react-native/icons/camera";
import ImagePlus from "lucide-react-native/icons/image-plus";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { View } from "react-native";

import { usePhotoSource } from "../api/photos";
import { AppText, Button, ItemPhoto, type PhotoSource } from "../components";
import { useTheme } from "../theme";
import {
  type Photo,
  PhotoProblem,
  type PhotoRef,
  UPLOAD_FAILED,
  useUploadPhoto,
} from "./photos";

type Props = {
  photo: PhotoRef | null;
  alt: string;
  onUploaded: (photo: Photo) => void;
  onRemove: () => void;
};

export const NO_CAMERA =
  "WearWise can't use the camera. Allow it in your phone's settings, or choose a photo instead.";

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  // The photo is drawn again before upload; full quality here so it's only compressed once.
  quality: 1,
  exif: false,
};

/**
 * Take a photo or choose one, as the website's photo-picker.tsx. It uploads straight away, so
 * its colour can be suggested. Choosing uses the system's photo picker, which needs no
 * permission; the camera asks the first time.
 */
export function PhotoPicker({ photo, alt, onUploaded, onRemove }: Props) {
  const { colors, radius, space } = useTheme();
  const upload = useUploadPhoto();
  const [error, setError] = useState<string | null>(null);

  async function pick(from: "camera" | "library") {
    setError(null);
    if (from === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError(NO_CAMERA);
        return;
      }
    }
    let result: ImagePicker.ImagePickerResult;
    try {
      result =
        from === "camera"
          ? await ImagePicker.launchCameraAsync(OPTIONS)
          : await ImagePicker.launchImageLibraryAsync(OPTIONS);
    } catch (error) {
      console.warn("Photo picker failed", error);
      setError(from === "camera" ? NO_CAMERA : UPLOAD_FAILED);
      return;
    }
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    upload.mutate(asset, {
      onSuccess: onUploaded,
      onError: (failure) =>
        setError(
          failure instanceof PhotoProblem ? failure.message : UPLOAD_FAILED,
        ),
    });
  }

  const busy = upload.isPending;
  const buttons = (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
      <Button
        label={photo ? "Take a new photo" : "Take a photo"}
        variant="secondary"
        icon={<Camera size={20} color={colors.ink} aria-hidden />}
        disabled={busy}
        onPress={() => void pick("camera")}
      />
      <Button
        label={photo ? "Choose another" : "Choose a photo"}
        variant="secondary"
        icon={<ImagePlus size={20} color={colors.ink} aria-hidden />}
        disabled={busy}
        onPress={() => void pick("library")}
      />
      {photo && !busy && (
        <Button label="Remove photo" variant="quiet" onPress={onRemove} />
      )}
    </View>
  );

  return (
    <View style={{ gap: space[2] }}>
      {photo ? (
        <View
          style={{
            width: 160,
            aspectRatio: 3 / 4,
            borderRadius: radius.card,
            backgroundColor: colors.tile,
            padding: space[2],
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ChosenPhoto id={photo.id} alt={alt} />
        </View>
      ) : (
        <AppText color="ink-soft">
          Take one or choose from your photos. Lay the item flat on a plain
          background.
        </AppText>
      )}
      {buttons}
      {busy && (
        <AppText accessibilityRole="text" accessibilityLiveRegion="polite">
          Uploading and checking the colour…
        </AppText>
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
    </View>
  );
}

function ChosenPhoto({ id, alt }: { id: string; alt: string }) {
  const source = usePhotoSource(id, "thumb");
  return (
    <ItemPhoto photo={source as PhotoSource} alt={alt} kind={null} hex={null} />
  );
}
