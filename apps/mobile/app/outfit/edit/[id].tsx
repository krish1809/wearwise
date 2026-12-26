import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";

import {
  AppText,
  BackLink,
  Button,
  ErrorState,
  toast,
} from "../../../src/components";
import { isSavedCopy } from "../../../src/offline/saved";
import { useOutfit, useUpdateOutfit } from "../../../src/outfits/outfits";
import { OutfitStudio } from "../../../src/outfits/OutfitStudio";
import { ReferenceData } from "../../../src/outfits/ReferenceData";
import { Screen, Waiting } from "../../../src/startup/StartGate";

/** Change a saved outfit, as the website's /outfits/[id]/edit. */
export default function EditOutfitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const outfit = useOutfit(id);
  const update = useUpdateOutfit(id);
  const back = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: "/outfit/[id]", params: { id } });

  if (!outfit.data || isSavedCopy(outfit)) {
    if (!outfit.isError) return <Waiting />;
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this outfit"
          message="It may have been deleted, or the connection dropped."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void outfit.refetch()}
            />
          }
        />
      </Screen>
    );
  }
  const found = outfit.data;
  return (
    <ReferenceData>
      {(reference) => (
        <OutfitStudio
          reference={reference}
          outfit={found}
          saving={update.isPending}
          header={
            <>
              <BackLink
                label={found.display_name}
                accessibilityLabel="Back to the outfit"
                onPress={back}
              />
              <AppText variant="heading" accessibilityRole="header">
                Edit outfit
              </AppText>
            </>
          }
          onSave={async (body) => {
            await update.mutateAsync(body);
            toast.success("Changes saved");
            // They may have gone elsewhere while it saved.
            if (navigation.isFocused()) back();
          }}
        />
      )}
    </ReferenceData>
  );
}
