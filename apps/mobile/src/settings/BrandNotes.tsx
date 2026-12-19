import NotebookPen from "lucide-react-native/icons/notebook-pen";
import Plus from "lucide-react-native/icons/plus";
import { useRef, useState } from "react";
import { Alert as Confirm, View } from "react-native";

import { type ApiProblem, problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  TextField,
  toast,
} from "../components";
import { useTheme } from "../theme";
import {
  type BrandNote,
  useBrandNotes,
  useDeleteBrandNote,
  useSaveBrandNote,
} from "./brandNotes";

const NOTE_FIELDS = [
  {
    key: "size_notes",
    label: "Size",
    hint: "For example: L in shirts, 32 in jeans.",
  },
  { key: "quality_notes", label: "Quality", hint: undefined },
  { key: "price_notes", label: "Price", hint: undefined },
] as const;

type Draft = {
  brand: string;
  size_notes: string;
  quality_notes: string;
  price_notes: string;
};

const EMPTY: Draft = {
  brand: "",
  size_notes: "",
  quality_notes: "",
  price_notes: "",
};

/** The brand notebook, as the website's brand-notes.tsx: one note per brand. */
export function BrandNotes() {
  const { colors, space } = useTheme();
  const { data: notes, isError, refetch } = useBrandNotes();
  // null: no form open. "new": adding. Otherwise the id of the note being edited.
  const [editing, setEditing] = useState<string | null>(null);

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load your brand notes"
        message="Check your connection and try again."
        action={
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void refetch()}
          />
        }
      />
    );
  }
  if (!notes) {
    return (
      <View style={{ gap: space[2] }} accessibilityLabel="Loading">
        <Skeleton height={96} rounded="card" />
        <Skeleton height={96} rounded="card" />
      </View>
    );
  }

  return (
    <View style={{ gap: space[3] }}>
      {editing === "new" ? (
        <Card>
          <NoteForm
            title="New brand note"
            initial={EMPTY}
            onDone={() => setEditing(null)}
          />
        </Card>
      ) : (
        <View style={{ alignItems: "flex-start" }}>
          <Button
            label="Add a brand note"
            variant="secondary"
            icon={<Plus size={20} color={colors.ink} aria-hidden />}
            onPress={() => setEditing("new")}
          />
        </View>
      )}

      {notes.length === 0 && editing !== "new" && (
        <EmptyState
          icon={<NotebookPen size={32} color={colors["ink-soft"]} />}
          title="No brand notes yet"
          message="Note the sizes that fit you at the brands you buy, such as M at one brand and L at another."
        />
      )}

      {notes.map((note) => (
        <Card key={note.id}>
          {editing === note.id ? (
            <NoteForm
              title={`Edit ${note.brand}`}
              noteId={note.id}
              initial={draftFrom(note)}
              onDone={() => setEditing(null)}
            />
          ) : (
            <NoteView note={note} onEdit={() => setEditing(note.id)} />
          )}
        </Card>
      ))}
    </View>
  );
}

function draftFrom(note: BrandNote): Draft {
  return {
    brand: note.brand,
    size_notes: note.size_notes ?? "",
    quality_notes: note.quality_notes ?? "",
    price_notes: note.price_notes ?? "",
  };
}

function NoteView({ note, onEdit }: { note: BrandNote; onEdit: () => void }) {
  const { space } = useTheme();
  const remove = useDeleteBrandNote();
  const written = NOTE_FIELDS.filter(({ key }) => note[key]);

  function askToDelete() {
    Confirm.alert(
      `Delete the note for ${note.brand}?`,
      "Its size, quality, and price notes will be removed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete note",
          style: "destructive",
          onPress: () =>
            remove.mutate(note.id, {
              onSuccess: () => toast.success("Brand note deleted"),
              onError: (error) => toast.error(problemFrom(error).message),
            }),
        },
      ],
    );
  }

  return (
    <View style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        {note.brand}
      </AppText>
      {written.length > 0 ? (
        written.map(({ key, label }) => (
          <View key={key}>
            <AppText variant="small" color="ink-soft">
              {label}
            </AppText>
            <AppText>{note[key]}</AppText>
          </View>
        ))
      ) : (
        <AppText color="ink-soft">No notes written yet.</AppText>
      )}
      <View style={{ flexDirection: "row", gap: space[2] }}>
        <Button
          label="Edit"
          variant="secondary"
          onPress={onEdit}
          accessibilityLabel={`Edit ${note.brand}`}
        />
        <Button
          label="Delete"
          variant="quiet"
          loading={remove.isPending}
          onPress={askToDelete}
          accessibilityLabel={`Delete ${note.brand}`}
        />
      </View>
    </View>
  );
}

function NoteForm({
  title,
  noteId,
  initial,
  onDone,
}: {
  title: string;
  noteId?: string;
  initial: Draft;
  onDone: () => void;
}) {
  const { space } = useTheme();
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [brandError, setBrandError] = useState<string | null>(null);
  const save = useSaveBrandNote();
  const sending = useRef(false);

  async function submit() {
    if (sending.current) return;
    setProblem(null);
    const brand = draft.brand.trim();
    if (!brand) {
      setBrandError("Enter the brand's name.");
      return;
    }
    setBrandError(null);
    sending.current = true;
    try {
      await save.mutateAsync({
        id: noteId,
        fields: {
          brand,
          size_notes: draft.size_notes.trim() || null,
          quality_notes: draft.quality_notes.trim() || null,
          price_notes: draft.price_notes.trim() || null,
        },
      });
      toast.success(noteId ? "Brand note saved" : "Brand note added");
      onDone();
    } catch (error) {
      setProblem(problemFrom(error));
    } finally {
      sending.current = false;
    }
  }

  const fieldError = (key: keyof Draft) => problem?.fields[key];
  const otherProblem =
    problem && Object.keys(problem.fields).length === 0 ? problem : null;

  return (
    <View style={{ gap: space[3] }}>
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      {otherProblem && <Alert tone="error">{otherProblem.message}</Alert>}
      <TextField
        label="Brand"
        error={brandError ?? fieldError("brand")}
        value={draft.brand}
        onChangeText={(brand) => setDraft({ ...draft, brand })}
        maxLength={80}
        autoComplete="off"
      />
      {NOTE_FIELDS.map(({ key, label, hint }) => (
        <TextField
          key={key}
          label={`${label} (optional)`}
          hint={hint}
          error={fieldError(key)}
          value={draft[key]}
          onChangeText={(text) => setDraft({ ...draft, [key]: text })}
          maxLength={500}
          autoComplete="off"
        />
      ))}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        <Button
          label={noteId ? "Save note" : "Add note"}
          loading={save.isPending}
          onPress={() => void submit()}
        />
        <Button label="Cancel" variant="quiet" onPress={onDone} />
      </View>
    </View>
  );
}
