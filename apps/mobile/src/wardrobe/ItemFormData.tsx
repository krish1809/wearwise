import type { ReactNode } from "react";

import { Button, ErrorState } from "../components";
import {
  type Profile,
  type Reference,
  useProfile,
  useReference,
} from "../profile/profile";
import { Screen, Waiting } from "../startup/StartGate";
import { type Category, useCategories } from "./wardrobe";

type Loaded = {
  reference: Reference;
  categories: Category[];
  profile: Profile;
};

/** The lists the item form needs, as the website's WardrobeData; waits, or offers Try again. */
export function ItemFormData({
  children,
}: {
  children: (loaded: Loaded) => ReactNode;
}) {
  const reference = useReference();
  const categories = useCategories();
  const profile = useProfile();
  if (
    (reference.isError && !reference.data) ||
    (categories.isError && !categories.data) ||
    (profile.isError && !profile.data)
  ) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load the form"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void reference.refetch();
                void categories.refetch();
                void profile.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!reference.data || !categories.data || !profile.data) return <Waiting />;
  return children({
    reference: reference.data,
    categories: categories.data,
    profile: profile.data,
  });
}
