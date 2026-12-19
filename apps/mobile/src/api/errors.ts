import type { components } from "@wearwise/api-client";

type ErrorResponse = components["schemas"]["ErrorResponse"];

export type ApiProblem = {
  code: string;
  message: string;
  fields: Record<string, string>;
};

export const NETWORK_ERROR =
  "Can't reach WearWise. Check your connection and try again.";

/** The message and per-field messages from an API error, whatever came back. */
export function readApiError(error: unknown): ApiProblem {
  if (error && typeof error === "object" && "error" in error) {
    const detail = (error as ErrorResponse).error;
    return {
      code: detail.code,
      message: detail.message,
      fields: detail.fields ?? {},
    };
  }
  return {
    code: "unknown",
    message: "Something went wrong. Try again.",
    fields: {},
  };
}
