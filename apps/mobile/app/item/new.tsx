import { useRouter } from "expo-router";

import { problemFrom } from "../../src/api/errors";
import { AppText, BackLink, toast } from "../../src/components";
import { ItemFormData } from "../../src/wardrobe/ItemFormData";
import { ItemForm } from "../../src/wardrobe/ItemForm";
import { type NewItem, useCreateItem } from "../../src/wardrobe/wardrobe";

/** Add an item, as the website's /wardrobe/new. */
export default function NewItemScreen() {
  const router = useRouter();
  const create = useCreateItem();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/wardrobe");

  return (
    <ItemFormData>
      {({ reference, categories, profile }) => (
        <ItemForm
          reference={reference}
          categories={categories}
          profile={profile}
          saving={create.isPending}
          header={
            <>
              <BackLink
                label="Wardrobe"
                accessibilityLabel="Back to your wardrobe"
                onPress={back}
              />
              <AppText variant="heading" accessibilityRole="header">
                Add an item
              </AppText>
            </>
          }
          onSubmit={async (body, again) => {
            try {
              const item = await create.mutateAsync(body as NewItem);
              toast.success(`${item.display_name} added`);
              if (!again)
                router.replace({
                  pathname: "/item/[id]",
                  params: { id: item.id },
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
