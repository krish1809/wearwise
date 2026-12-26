import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Alert as Confirm, View } from "react-native";

import { problemFrom } from "../api/errors";
import {
  AppText,
  Button,
  Card,
  ErrorState,
  Skeleton,
  toast,
} from "../components";
import { dayLabel, dayPhrase } from "../lib/dates";
import { listed } from "../lib/text";
import { ItemThumb } from "../outfits/ItemThumb";
import {
  useDeleteWearLog,
  useWearLogs,
  type WearLog,
} from "../outfits/outfits";
import type { Reference } from "../profile/profile";
import { useTheme } from "../theme";
import { EditWearSheet } from "./EditWearSheet";

const THUMBS = 5;

type Props = {
  /** Only this outfit's wears; without it, everything. */
  outfitId?: string;
  reference: Reference;
  /** Shown when nothing has been logged. */
  empty: ReactNode;
};

/** What was worn, grouped by day, newest first; each entry can be changed or deleted. */
export function WearLogList({ outfitId, reference, empty }: Props) {
  const { space } = useTheme();
  const logs = useWearLogs(outfitId);

  if (logs.isError && !logs.data) {
    return (
      <ErrorState
        title="Couldn't load the wear log"
        message="Check your connection and try again."
        action={
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void logs.refetch()}
          />
        }
      />
    );
  }
  if (!logs.data) {
    return (
      <View
        accessible
        accessibilityLabel="Loading the wear log"
        style={{ gap: space[2] }}
      >
        <Skeleton height={120} rounded="card" />
        <Skeleton height={120} rounded="card" />
      </View>
    );
  }
  const all = logs.data.pages.flatMap((page) => page.logs);
  if (all.length === 0) return <>{empty}</>;

  const days: [string, WearLog[]][] = [];
  for (const log of all) {
    const last = days.at(-1);
    if (last && last[0] === log.worn_on) last[1].push(log);
    else days.push([log.worn_on, [log]]);
  }

  return (
    <View style={{ gap: space[4] }}>
      {days.map(([day, entries]) => (
        <View key={day} style={{ gap: space[1] }}>
          <AppText variant="label" color="ink-soft" accessibilityRole="header">
            {dayLabel(day)}
          </AppText>
          {entries.map((log) => (
            <Entry
              key={log.id}
              log={log}
              reference={reference}
              onItsPage={outfitId !== undefined}
            />
          ))}
        </View>
      ))}
      {logs.hasNextPage && (
        <Button
          label="Show earlier days"
          variant="secondary"
          loading={logs.isFetchingNextPage}
          onPress={() => {
            void logs.fetchNextPage().then((result) => {
              if (result.isError)
                toast.error(problemFrom(result.error).message);
            });
          }}
        />
      )}
    </View>
  );
}

function Entry({
  log,
  reference,
  onItsPage,
}: {
  log: WearLog;
  reference: Reference;
  /** Listed on the outfit's own page, so there's nowhere to open. */
  onItsPage: boolean;
}) {
  const { colors, radius, space } = useTheme();
  const router = useRouter();
  const remove = useDeleteWearLog(log.id);
  const [editing, setEditing] = useState(false);
  const familyHex = new Map(reference.color_families.map((c) => [c.id, c.hex]));
  const names = listed(log.pieces.map((piece) => piece.name));
  const title = log.outfit_name ?? names;
  const occasion = reference.occasions.find(
    (o) => o.id === log.occasion_id,
  )?.name;
  const count = log.pieces.length;
  const when = dayPhrase(log.worn_on);
  const { outfit_id: outfitId } = log;

  function confirmDelete() {
    // The system's own dialog: screen readers and the back button already work with it.
    Confirm.alert(
      "Delete this wear?",
      `${title}, ${when}. Wear counts go down by one for each piece.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            // Not `mutate`'s own callbacks: they're dropped once this entry has left the list.
            void remove.mutateAsync().then(
              () => toast.success("Wear deleted"),
              (error: unknown) => toast.error(problemFrom(error).message),
            ),
        },
      ],
    );
  }

  return (
    <Card style={{ gap: space[2] }}>
      <View
        accessible
        accessibilityLabel={`Worn: ${listed(
          log.pieces.map((piece) =>
            piece.removed ? `${piece.name} (deleted)` : piece.name,
          ),
        )}`}
        style={{ flexDirection: "row", gap: space[1] }}
      >
        {log.pieces.slice(0, THUMBS).map((piece, index) => (
          <View
            key={index}
            style={
              piece.removed && {
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: colors["line-strong"],
                borderRadius: radius.control,
              }
            }
          >
            <ItemThumb item={piece.item} familyHex={familyHex} size={40} />
          </View>
        ))}
        {count > THUMBS && (
          <AppText
            variant="small"
            color="ink-soft"
            style={{ alignSelf: "center" }}
          >
            {`+${count - THUMBS}`}
          </AppText>
        )}
      </View>
      <View>
        <AppText variant="label">{title}</AppText>
        <AppText variant="small" color="ink-soft">
          {[occasion, log.note].filter(Boolean).join(" · ") ||
            `${count} ${count === 1 ? "piece" : "pieces"}`}
        </AppText>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
        {outfitId && !onItsPage && (
          <Button
            label="Open outfit"
            accessibilityLabel={`Open ${title}`}
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: "/outfit/[id]",
                params: { id: outfitId },
              })
            }
          />
        )}
        <Button
          label="Edit"
          accessibilityLabel={`Edit ${title}, worn ${when}`}
          variant="secondary"
          onPress={() => setEditing(true)}
        />
        <Button
          label="Delete"
          accessibilityLabel={`Delete ${title}, worn ${when}`}
          variant="quiet"
          loading={remove.isPending}
          onPress={confirmDelete}
        />
      </View>
      {editing && (
        <EditWearSheet
          log={log}
          reference={reference}
          onClose={() => setEditing(false)}
        />
      )}
    </Card>
  );
}
