import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../../src/api/errors";
import { AppText, BackLink, toast } from "../../src/components";
import { CandidateForm } from "../../src/shopping/CandidateForm";
import { LinkReader } from "../../src/shopping/LinkReader";
import {
  type LinkPreview,
  useCreateCandidate,
} from "../../src/shopping/shopping";
import { ItemFormData } from "../../src/wardrobe/ItemFormData";

/** Something the person is thinking of buying, as the website's /shopping/new. */
export default function NewCandidateScreen() {
  const router = useRouter();
  // Shared from another app.
  const { link } = useLocalSearchParams<{ link?: string }>();
  const navigation = useNavigation();
  const create = useCreateCandidate();
  const [preview, setPreview] = useState<LinkPreview>();

  return (
    <ItemFormData>
      {(lists) => (
        <CandidateForm
          {...lists}
          preview={preview}
          saving={create.isPending}
          header={
            <>
              <BackLink
                label="Shopping"
                accessibilityLabel="Back to Shopping"
                onPress={() =>
                  router.canGoBack()
                    ? router.back()
                    : router.replace("/shopping")
                }
              />
              <View>
                <AppText variant="heading" accessibilityRole="header">
                  Something you&apos;re thinking of buying
                </AppText>
                <AppText color="ink-soft">
                  Paste its link, or describe it like an item in your wardrobe.
                  A colour and a category are enough to see what it would add.
                </AppText>
              </View>
              <LinkReader initialUrl={link} onRead={setPreview} />
            </>
          }
          onSubmit={async (body) => {
            try {
              const made = await create.mutateAsync(body);
              toast.success(`${made.display_name} added to your list`);
              // They may have gone back while it saved.
              if (navigation.isFocused())
                router.replace({
                  pathname: "/shopping/[id]",
                  params: { id: made.id },
                });
              return null;
            } catch (error) {
              return problemFrom(error);
            }
          }}
        />
      )}
    </ItemFormData>
  );
}
