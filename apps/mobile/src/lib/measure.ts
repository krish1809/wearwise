import type { ComponentRef, RefObject } from "react";
import type { View } from "react-native";

/** What a ref to a View holds. */
export type ViewHandle = ComponentRef<typeof View>;

export type Box = { x: number; y: number; width: number; height: number };

/** Where a view is on the screen now, or null when it isn't drawn. */
export function screenBox(
  ref: RefObject<ViewHandle | null>,
): Promise<Box | null> {
  return new Promise((resolve) => {
    if (!ref.current) return resolve(null);
    ref.current.measureInWindow((x, y, width, height) =>
      resolve({ x, y, width, height }),
    );
  });
}

export function inside(box: Box | null, x: number, y: number): boolean {
  return (
    box !== null &&
    x >= box.x &&
    x <= box.x + box.width &&
    y >= box.y &&
    y <= box.y + box.height
  );
}
