import { Redirect } from "expo-router";

import { StyleGuide } from "../src/features/styleguide/StyleGuide";

// Development builds only (M15 slice 2): every primitive in both themes, for the design review.
export default function StyleGuideRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <StyleGuide />;
}
