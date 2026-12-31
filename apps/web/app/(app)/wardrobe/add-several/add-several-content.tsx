"use client";

import { Eraser, ImagePlus, RotateCw, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { PageLoading } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Swatch } from "@/components/ui/swatch";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { ItemPhoto } from "@/components/wardrobe/item-photo";
import { BackLink, WardrobeData } from "@/components/wardrobe/wardrobe-data";
import { useCurrentUser } from "@/lib/auth";
import type { Profile, Reference } from "@/lib/profile";
import { isReady, MAX_PIECES, type Piece, usePieces } from "@/lib/several";
import { type Category, categoriesFor } from "@/lib/wardrobe";

const items = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;

export function AddSeveralContent() {
  const user = useCurrentUser();
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/wardrobe">Wardrobe</BackLink>
      <h1 className="font-display text-2xl font-semibold tracking-tight">
        Add several items
      </h1>
      {/* Next keeps a page that was left. After logging out, the next person starts a new list. */}
      {user.data ? (
        <WardrobeData>
          {(data) => <AddSeveral key={user.data?.id} {...data} />}
        </WardrobeData>
      ) : (
        <PageLoading />
      )}
    </div>
  );
}

type Lists = {
  reference: Reference;
  categories: Category[];
  profile: Profile;
};

/** Choose many photos at once, give each a category, check its colour, and save them together. */
export function AddSeveral({ reference, categories, profile }: Lists) {
  const router = useRouter();
  const { pieces, saving, add, change, retry, clean, restore, remove, save } =
    usePieces();
  const [showAll, setShowAll] = useState(false);
  const [leftOut, setLeftOut] = useState(0);
  // After a press on "Add", what's still missing is pointed out.
  const [checked, setChecked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const progress = useRef<HTMLParagraphElement>(null);
  const inputId = useId();
  const showAllId = useId();

  const waiting = pieces.filter((piece) => piece.work).length;
  const ready = pieces.filter(isReady).length;
  const cleanable = pieces.filter(
    (p) => p.photo && !p.work && !p.before && !p.unsure,
  );
  const offered = categoriesFor(categories, profile.sections, showAll);

  const unsaved = pieces.length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  async function submit() {
    setChecked(true);
    if (ready === 0) return;
    const { added, done } = await save();
    if (added > 0) toast.success(`${items(added)} added`);
    if (added === pieces.length) {
      setChecked(false);
      setLeftOut(0);
    }
    if (done) router.push("/wardrobe");
    else keepFocus();
  }

  /** A pressed button that's gone or working can't hold the keyboard's focus: keep it here. */
  function keepFocus() {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) progress.current?.focus();
    });
  }

  const chooser = (
    <input
      ref={input}
      id={inputId}
      type="file"
      multiple
      accept="image/*"
      className="sr-only"
      onChange={(event) => {
        setLeftOut(add(Array.from(event.target.files ?? [])));
        setChecked(false);
        event.target.value = "";
        keepFocus();
      }}
    />
  );

  if (!unsaved) {
    return (
      <label
        htmlFor={inputId}
        className="flex aspect-[4/3] max-w-sm cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line-strong bg-tile p-6 text-center transition-colors hover:bg-line has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-denim"
      >
        {chooser}
        <ImagePlus aria-hidden className="size-7 text-ink-soft" />
        <span className="font-medium">Choose photos</span>
        <span className="text-sm text-ink-soft">
          Up to {MAX_PIECES} at once, one piece in each. Lay each one flat on a
          plain background.
        </span>
      </label>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-5"
    >
      <p className="max-w-2xl text-ink-soft">
        Choose a category for each piece and check its colour. You can add the
        rest, like the brand or the price, later.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {chooser}
        <Button
          type="button"
          variant="secondary"
          disabled={saving || pieces.length >= MAX_PIECES}
          onClick={() => input.current?.click()}
        >
          <ImagePlus aria-hidden />
          Choose more photos
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={saving || waiting > 0 || cleanable.length === 0}
          onClick={() => {
            cleanable.forEach(clean);
            keepFocus();
          }}
        >
          <Eraser aria-hidden />
          Remove all backgrounds
        </Button>
        {profile.sections.length > 0 && (
          <div className="flex min-h-11 items-center gap-3">
            <Switch
              id={showAllId}
              checked={showAll}
              onCheckedChange={setShowAll}
            />
            <Label htmlFor={showAllId} className="text-base font-normal">
              Show all categories
            </Label>
          </div>
        )}
      </div>
      <p
        ref={progress}
        tabIndex={-1}
        role="status"
        className="text-sm text-ink-soft tabular-nums outline-none"
      >
        {waiting > 0
          ? `Working on the photos: ${waiting} to go. You can fill in the rest meanwhile.`
          : `${items(pieces.length)} on the list, ${ready} ready to add.`}
      </p>
      {leftOut > 0 && (
        <Alert>
          {MAX_PIECES} pieces fit at once, so{" "}
          {leftOut === 1 ? "1 photo was" : `${leftOut} photos were`} left out.
          Add these first.
        </Alert>
      )}

      <ul className="grid gap-4 xl:grid-cols-2">
        {pieces.map((piece, index) => (
          <PieceCard
            key={piece.key}
            title={`Piece ${index + 1}`}
            piece={piece}
            reference={reference}
            offered={
              // The one already chosen stays on offer when the switch is turned off.
              offered.some((c) => c.id === piece.category_id)
                ? offered
                : categories.filter(
                    (c) => c.id === piece.category_id || offered.includes(c),
                  )
            }
            checked={checked}
            disabled={saving}
            onChange={(update) =>
              change(piece.key, (p) => ({ ...p, ...update }))
            }
            onRetry={() => retry(piece)}
            onClean={() => clean(piece)}
            onRestore={() => restore(piece.key)}
            onRemove={() => {
              remove(piece.key);
              // The pressed button is gone; keep the keyboard on the list.
              progress.current?.focus();
            }}
          />
        ))}
      </ul>

      {checked && !saving && ready < pieces.length && (
        <Alert tone="error">
          {ready === 0
            ? "Nothing is ready to add yet. Check the pieces above."
            : "Some pieces aren't ready to add. Check them above."}
        </Alert>
      )}
      <Button type="submit" loading={saving} className="self-start">
        {ready > 0 ? `Add ${items(ready)}` : "Add items"}
      </Button>
    </form>
  );
}

type PieceCardProps = {
  title: string;
  piece: Piece;
  reference: Reference;
  offered: Category[];
  checked: boolean;
  disabled: boolean;
  onChange: (
    update: Partial<Pick<Piece, "category_id" | "color_primary">>,
  ) => void;
  onRetry: () => void;
  onClean: () => void;
  onRestore: () => void;
  onRemove: () => void;
};

function PieceCard({
  title,
  piece,
  reference,
  offered,
  checked,
  disabled,
  onChange,
  onRetry,
  onClean,
  onRestore,
  onRemove,
}: PieceCardProps) {
  const titleId = useId();
  const action = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  // A button that's working can't hold the keyboard's focus; give it back afterwards.
  useEffect(() => {
    if (piece.work || !pressed.current) return;
    pressed.current = false;
    if (document.activeElement === document.body) action.current?.focus();
  }, [piece.work]);
  const press = (act: () => void) => () => {
    pressed.current = true;
    act();
  };
  const colour = reference.color_families.find(
    (c) => c.id === piece.color_primary,
  );
  return (
    <li>
      <div
        role="group"
        aria-labelledby={titleId}
        className="flex h-full gap-4 rounded-xl bg-surface p-4"
      >
        <div className="flex aspect-3/4 w-24 shrink-0 items-center justify-center self-start rounded-lg bg-tile p-2 *:max-h-full *:max-w-full sm:w-36">
          {piece.photo ? (
            <ItemPhoto photo={piece.photo} alt={title} kind={null} hex={null} />
          ) : (
            // The person's own file, still on their device.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={piece.preview}
              alt={title}
              loading="lazy"
              decoding="async"
              className="object-contain"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <h2 id={titleId} className="font-medium">
            {title}
          </h2>
          <Field
            label="Category"
            error={
              checked && !piece.category_id
                ? "Choose what kind of item it is."
                : undefined
            }
          >
            {(control) => (
              <Select
                value={piece.category_id}
                disabled={disabled}
                onChange={(e) => onChange({ category_id: e.target.value })}
                {...control}
              >
                <option value="">Choose a category</option>
                {reference.category_groups.map((group) => {
                  const inGroup = offered.filter(
                    (c) => c.group_id === group.id,
                  );
                  if (inGroup.length === 0) return null;
                  return (
                    <optgroup key={group.id} label={group.name}>
                      {inGroup.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </Select>
            )}
          </Field>
          <Field
            label="Main colour"
            hint={
              piece.suggested && piece.suggested === piece.color_primary
                ? "Suggested from the photo. Change it if it's wrong."
                : undefined
            }
            error={
              checked && !piece.color_primary && !piece.work
                ? "Choose its main colour."
                : undefined
            }
          >
            {(control) => (
              <div className="flex items-center gap-3">
                <Select
                  className="min-w-0 flex-1"
                  value={piece.color_primary}
                  disabled={disabled}
                  onChange={(e) => onChange({ color_primary: e.target.value })}
                  {...control}
                >
                  <option value="">Choose a colour</option>
                  {reference.color_families.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                {colour && <Swatch hex={colour.hex} className="size-6" />}
              </div>
            )}
          </Field>
          {piece.problem && (
            <p role="alert" className="text-sm text-skip">
              {piece.problem}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {piece.work === "upload" ? (
              <Button ref={action} type="button" variant="secondary" loading>
                Uploading
              </Button>
            ) : !piece.photo ? (
              <Button
                ref={action}
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={press(onRetry)}
              >
                <RotateCw aria-hidden />
                Try again
              </Button>
            ) : piece.before ? (
              <Button
                ref={action}
                type="button"
                variant="secondary"
                disabled={disabled || piece.unsure}
                onClick={onRestore}
              >
                <Undo2 aria-hidden />
                Use the original
              </Button>
            ) : (
              <Button
                ref={action}
                type="button"
                variant="secondary"
                disabled={disabled || piece.unsure}
                loading={piece.work === "clean"}
                onClick={press(onClean)}
              >
                <Eraser aria-hidden />
                Remove background
              </Button>
            )}
            <Button
              type="button"
              variant="quiet"
              disabled={disabled}
              aria-label={`Take ${title.toLowerCase()} off the list`}
              onClick={onRemove}
            >
              Remove
            </Button>
          </div>
        </div>
      </div>
    </li>
  );
}
