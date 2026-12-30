import * as WebBrowser from "expo-web-browser";

import { WEB_URL } from "../api/config";
import { Button, type ButtonVariant, toast } from "../components";

/** Opens the website's privacy page over the app. The stores ask for a way to it in the app. */
export function PrivacyLink({
  label,
  variant,
}: {
  label: string;
  variant: ButtonVariant;
}) {
  return (
    <Button
      label={label}
      variant={variant}
      onPress={() => {
        WebBrowser.openBrowserAsync(`${WEB_URL}/privacy`).catch(() =>
          toast.error("Couldn't open that page."),
        );
      }}
    />
  );
}
