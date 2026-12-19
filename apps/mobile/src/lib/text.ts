// Wording helpers from the website (apps/web/lib/text.ts and lib/suggestions.ts).

/** A name as it reads mid-sentence: "White shirt" becomes "white shirt", "OCBD" stays. */
export function lowerFirst(name: string): string {
  return /^[A-Z]{2}/.test(name)
    ? name
    : name.charAt(0).toLowerCase() + name.slice(1);
}

/** "Shirt, chinos and loafers". */
export function listed(names: string[]): string {
  const lower = names.map((name, index) =>
    index === 0 ? name : name.charAt(0).toLowerCase() + name.slice(1),
  );
  if (lower.length <= 1) return lower.join("");
  return `${lower.slice(0, -1).join(", ")} and ${lower.at(-1)}`;
}

/** An outfit named by its core pieces, the layer left out: "White shirt, chinos and loafers". */
export function piecesName(
  pieces: { slot: string; core: boolean; item: { display_name: string } }[],
): string {
  // Not through `listed`, which would lowercase an acronym such as "OCBD".
  const names = pieces
    .filter((piece) => piece.core && piece.slot !== "layer")
    .map((piece, index) =>
      index === 0
        ? piece.item.display_name
        : lowerFirst(piece.item.display_name),
    );
  if (names.length === 0) return "Outfit";
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
