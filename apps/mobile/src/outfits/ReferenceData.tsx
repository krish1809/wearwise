import type { ReactNode } from "react";

import { Button, ErrorState } from "../components";
import { type Reference, useReference } from "../profile/profile";
import { Screen, Waiting } from "../startup/StartGate";

/** Shows a page once the reference lists are in; offers another try when they can't load. */
export function ReferenceData({
  children,
}: {
  children: (reference: Reference) => ReactNode;
}) {
  const reference = useReference();
  if (reference.data) return children(reference.data);
  if (!reference.isError) return <Waiting />;
  return (
    <Screen>
      <ErrorState
        title="Couldn't load this page"
        message="Check your connection and try again."
        action={
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void reference.refetch()}
          />
        }
      />
    </Screen>
  );
}
