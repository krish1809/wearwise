import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";

import { problemFrom } from "../../../src/api/errors";
import {
  AppText,
  BackLink,
  Button,
  ErrorState,
  toast,
} from "../../../src/components";
import { CandidateForm } from "../../../src/shopping/CandidateForm";
import {
  type CandidateChanges,
  useCandidate,
  useUpdateCandidate,
} from "../../../src/shopping/shopping";
import { Screen, Waiting } from "../../../src/startup/StartGate";
import { ItemFormData } from "../../../src/wardrobe/ItemFormData";

/** Edit something on the shopping list, as the website's /shopping/[id]/edit. */
export default function EditCandidateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const candidate = useCandidate(id);
  const update = useUpdateCandidate(id);
  const back = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: "/shopping/[id]", params: { id } });

  if (candidate.isError && !candidate.data) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this"
          message="It may have been deleted, or the connection dropped."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void candidate.refetch()}
            />
          }
        />
      </Screen>
    );
  }
  if (!candidate.data) return <Waiting />;
  const loaded = candidate.data;

  return (
    <ItemFormData>
      {(lists) => (
        <CandidateForm
          {...lists}
          candidate={loaded}
          saving={update.isPending}
          header={
            <>
              <BackLink
                label={loaded.display_name}
                accessibilityLabel={`Back to ${loaded.display_name}`}
                onPress={back}
              />
              <AppText variant="heading" accessibilityRole="header">
                Edit {loaded.display_name}
              </AppText>
            </>
          }
          onSubmit={async (body) => {
            try {
              // Where it came from doesn't change.
              const { source: _source, ...changes } = body;
              await update.mutateAsync(changes as CandidateChanges);
              toast.success("Changes saved");
              if (navigation.isFocused()) back();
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
