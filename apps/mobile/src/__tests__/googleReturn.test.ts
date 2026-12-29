import Constants, { ExecutionEnvironment } from "expo-constants";

import { googleReturn } from "../auth/googleReturn";

jest.mock("expo-constants", () => ({
  __esModule: true,
  ExecutionEnvironment: {
    StoreClient: "storeClient",
    Standalone: "standalone",
  },
  default: {},
}));

function runningIn(environment: ExecutionEnvironment, developer?: object) {
  Object.assign(Constants, {
    executionEnvironment: environment,
    expoGoConfig: developer ? { developer } : null,
    expoConfig: { extra: { eas: { projectId: "project-1" } } },
  });
}

test("a build of the app gets its code at its own address", () => {
  runningIn(ExecutionEnvironment.Standalone);
  expect(googleReturn()).toBe("wearwise://auth/google");
});

test("an update published for Expo Go gets it at its project's address", () => {
  runningIn(ExecutionEnvironment.StoreClient);
  expect(googleReturn()).toBe("exp://u.expo.dev/project-1/--/auth/google");
});

test("Expo Go while developing keeps the computer's address", () => {
  // Jest's expo-linking always answers with the app's own scheme.
  runningIn(ExecutionEnvironment.StoreClient, { tool: "expo-cli" });
  expect(googleReturn()).toBe("wearwise://auth/google");
});
