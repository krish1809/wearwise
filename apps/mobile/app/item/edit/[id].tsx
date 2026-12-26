import { useLocalSearchParams, useRouter } from "expo-router";

import { problemFrom } from "../../../src/api/errors";
import {
  AppText,
  BackLink,
  Button,
  ErrorState,
  toast,
} from "../../../src/components";
import { isSavedCopy } from "../../../src/offline/saved";
import { Screen, Waiting } from "../../../src/startup/StartGate";
import { ItemFormData } from "../../../src/wardrobe/ItemFormData";
import { ItemForm } from "../../../src/wardrobe/ItemForm";
import {
  type ItemChanges,
  useItem,
  useUpdateItem,
} from "../../../src/wardrobe/wardrobe";

/** Edit an item, as the website's /wardrobe/[id]/edit. */
export default function EditItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const item = useItem(id);
  const update = useUpdateItem(id);
  const back = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: "/item/[id]", params: { id } });

  if (item.isError && (!item.data || isSavedCopy(item))) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this item"
          message="It may have been deleted, or the connection dropped."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void item.refetch()}
            />
          }
        />
      </Screen>
    );
  }
  if (!item.data || isSavedCopy(item)) return <Waiting />;
  const name = item.data.display_name;

  return (
    <ItemFormData>
      {({ reference, categories, profile }) => (
        <ItemForm
          reference={reference}
          categories={categories}
          profile={profile}
          item={item.data}
          saving={update.isPending}
          header={
            <>
              <BackLink
                label={name}
                accessibilityLabel={`Back to ${name}`}
                onPress={back}
              />
              <AppText variant="heading" accessibilityRole="header">
                Edit {name}
              </AppText>
            </>
          }
          onSubmit={async (body) => {
            try {
              await update.mutateAsync(body as ItemChanges);
              toast.success("Changes saved");
              back();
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
