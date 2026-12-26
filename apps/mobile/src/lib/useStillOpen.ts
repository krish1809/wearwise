import { useEffect, useRef } from "react";

/**
 * For a sheet that closes itself after saving: whether it's still on screen. Without asking, a
 * save that ends after Cancel would close whichever sheet was opened next, and one that fails
 * then would say so only on a sheet that's gone.
 */
export function useStillOpen(): () => boolean {
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  return () => open.current;
}
