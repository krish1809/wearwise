import { useState } from "react";

import { problemFrom } from "../api/errors";
import { Alert, AppText, Button, Card, TextField } from "../components";
import { formatRupees } from "../lib/money";
import { useTheme } from "../theme";
import { type LinkPreview, siteOf, usePreviewLink } from "./shopping";

const NOT_A_LINK = "Paste a link that starts with https://.";

/** Paste a product link; the page's own preview data fills the form, to be checked. */
export function LinkReader({
  initialUrl = "",
  onRead,
}: {
  initialUrl?: string;
  onRead: (preview: LinkPreview) => void;
}) {
  const { space } = useTheme();
  const previewLink = usePreviewLink();
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<string | undefined>();
  const [result, setResult] = useState<LinkPreview | null>(null);

  async function readIt() {
    // The keyboard's Go key isn't stopped by the button's spinner.
    if (previewLink.isPending) return;
    if (!/^https?:\/\//i.test(url.trim())) {
      setError(NOT_A_LINK);
      return;
    }
    setError(undefined);
    try {
      const preview = await previewLink.mutateAsync(url.trim());
      if (preview.outcome === "not_a_web_link") {
        setError(NOT_A_LINK);
        return;
      }
      setResult(preview);
      onRead(preview);
    } catch (failure) {
      setError(problemFrom(failure).message);
    }
  }

  return (
    <Card style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        From a link
      </AppText>
      <AppText variant="small" color="ink-soft">
        WearWise reads what the page tells link previews (name, picture, price)
        once, if the shop allows it. You check every detail before saving.
      </AppText>
      <TextField
        label="Product link"
        testID="product-link"
        error={error}
        value={url}
        onChangeText={setUrl}
        onSubmitEditing={() => void readIt()}
        returnKeyType="go"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        maxLength={2000}
        placeholder="https://"
      />
      <Button
        label="Read the page"
        variant="secondary"
        loading={previewLink.isPending}
        onPress={() => void readIt()}
      />
      {result && <Alert>{outcomeText(result)}</Alert>}
    </Card>
  );
}

function outcomeText(result: LinkPreview): string {
  const site = result.site ?? siteOf(result.url) ?? "The shop";
  const rest = "The link is kept: fill in the rest yourself.";
  switch (result.outcome) {
    case "ok":
      return [
        `Read from ${site}. Check each detail below: shops describe things their own way.`,
        result.other_currency &&
          `The price on the page is ${result.other_currency}, so it's left out.`,
        result.price !== null &&
          `Price on the page: ${formatRupees(result.price)}.`,
      ]
        .filter(Boolean)
        .join(" ");
    case "blocked":
      return `${site} doesn't allow apps like WearWise to read its pages, so nothing was read. ${rest}`;
    case "not_product":
      return `That page doesn't describe a product (it may ask you to sign in first). ${rest}`;
    default:
      return `Couldn't read that page: the shop didn't answer, or turned WearWise away. ${rest}`;
  }
}
