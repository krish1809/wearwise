import { useRouter } from "expo-router";
import { useEffect } from "react";

/**
 * Where Google sends the browser back to (D71). The sign-in screen already has the address and
 * finishes signing in; on Android the app is opened at this address too, so this screen just
 * steps back to where the person was.
 */
export default function GoogleReturn() {
  const router = useRouter();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);
  return null;
}
