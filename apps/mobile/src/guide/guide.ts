import { useQuery } from "@tanstack/react-query";

import type { components } from "@wearwise/api-client";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";

export type Guide = components["schemas"]["GuideOut"];

/** The Style Guide: fabrics, styles with the staples you have, and colour basics. */
export function useGuide() {
  return useQuery({
    queryKey: ["guide"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/guide");
      if (data !== undefined) return data;
      throw new ApiRequestError(readApiError(error));
    },
  });
}
