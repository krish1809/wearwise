import type { components } from "@wearwise/api-client";
import CloudSun from "lucide-react-native/icons/cloud-sun";
import { View } from "react-native";

import { AppText, OutfitBoard, SwatchStrip } from "../components";
import { piecesName } from "../lib/text";
import { weatherLine, weatherSource } from "../lib/weather";
import { boardReference, useBoardPieces } from "../outfits/board";
import { ReasonList } from "../outfits/ReasonList";
import type { Reference } from "../profile/profile";
import { useTheme } from "../theme";
import type { PlanDay } from "./week";

/** A day's weather, with where it came from read out. */
export function DayWeather({
  weather,
}: {
  weather: components["schemas"]["WeatherOut"];
}) {
  const { colors, space } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${weatherLine(weather)} (${weatherSource(weather)})`}
      style={{ flexDirection: "row", alignItems: "center", gap: space[0] }}
    >
      <CloudSun size={16} color={colors["ink-soft"]} />
      <AppText variant="small" color="ink-soft" style={{ flex: 1 }}>
        {weatherLine(weather)}
      </AppText>
    </View>
  );
}

/** The outfit planned for a day, in My Week and on a trip: its board, its name, and why. */
export function PlannedOutfit({
  pieces,
  reasons,
  reference,
}: {
  pieces: PlanDay["pieces"];
  reasons: PlanDay["reasons"];
  reference: Reference;
}) {
  const { space } = useTheme();
  const drawn = useBoardPieces(pieces);
  const board = boardReference(reference);
  return (
    <View style={{ gap: space[2] }}>
      <OutfitBoard pieces={drawn} {...board} size="small" />
      <SwatchStrip pieces={drawn} familyHex={board.familyHex} />
      <AppText variant="label">{piecesName(pieces)}</AppText>
      <ReasonList reasons={reasons} />
    </View>
  );
}
