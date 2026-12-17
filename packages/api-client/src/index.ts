/**
 * The WearWise API's types, made from the backend's OpenAPI schema (run `make api-types` after
 * changing a route), and a typed client. The website uses it now and the phone apps will.
 *
 * It knows nothing about cookies, tokens, or frameworks. Each app passes its own fetch, which adds
 * what that app needs: the website's waits for a sleeping server and refreshes the sign-in.
 */
import createOpenApiClient, { type ClientOptions } from "openapi-fetch";

import type { paths } from "../schema";

export type { components, paths } from "../schema";
export type { Middleware } from "openapi-fetch";

export type ApiClientOptions = Pick<ClientOptions, "fetch" | "headers">;

/** A client for the API at `baseUrl`: "" for the same site, as the website uses it. */
export function createClient(baseUrl: string, options: ApiClientOptions = {}) {
  return createOpenApiClient<paths>({ baseUrl, ...options });
}
