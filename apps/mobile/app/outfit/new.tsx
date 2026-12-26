import { useNavigation, useRouter } from "expo-router";

import { AppText, BackLink, toast } from "../../src/components";
import { useCreateOutfit } from "../../src/outfits/outfits";
import { OutfitStudio } from "../../src/outfits/OutfitStudio";
import { ReferenceData } from "../../src/outfits/ReferenceData";
import { useSaveSuggestion } from "../../src/outfits/suggestions";

/** Build an outfit, as the website's /outfits/new. */
export default function NewOutfitScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const create = useCreateOutfit();
  const saveSuggestion = useSaveSuggestion();

  return (
    <ReferenceData>
      {(reference) => (
        <OutfitStudio
          reference={reference}
          saving={create.isPending || saveSuggestion.isPending}
          header={
            <>
              <BackLink
                label="Outfits"
                accessibilityLabel="Back to your outfits"
                onPress={() =>
                  router.canGoBack()
                    ? router.back()
                    : router.replace("/outfits")
                }
              />
              <AppText variant="heading" accessibilityRole="header">
                New outfit
              </AppText>
            </>
          }
          onSave={async ({ item_ids, ...details }, suggestionId) => {
            // A suggestion saved as it was keeps its engine version and reasons.
            const outfit = suggestionId
              ? await saveSuggestion.mutateAsync({
                  id: suggestionId,
                  body: details,
                })
              : await create.mutateAsync({ item_ids, ...details });
            toast.success("Outfit saved");
            // They may have gone elsewhere while it saved.
            if (!navigation.isFocused()) return;
            router.replace({
              pathname: "/outfit/[id]",
              params: { id: outfit.id },
            });
          }}
        />
      )}
    </ReferenceData>
  );
}
