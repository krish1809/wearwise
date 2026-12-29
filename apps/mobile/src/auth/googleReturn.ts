import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Linking from "expo-linking";

/**
 * Where Google hands the app its one-time code (D71): `wearwise://auth/google` in a build of the
 * app, and Expo Go's address for this computer while developing. An update published for Expo Go
 * (D79) gets no dependable address from expo-linking, so it uses its project's own, which is on
 * the API's list word for word.
 */
export function googleReturn(): string {
  const published =
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient &&
    !Constants.expoGoConfig?.developer;
  return published
    ? `exp://u.expo.dev/${Constants.expoConfig?.extra?.eas?.projectId}/--/auth/google`
    : Linking.createURL("auth/google");
}
