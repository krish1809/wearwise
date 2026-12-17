import { expect, it } from "vitest";

import { createClient } from "./index";

it("sends each request to the base URL, with the default headers, through the given fetch", async () => {
  const sent: Request[] = [];
  const api = createClient("https://api.example.test", {
    headers: { "X-Requested-With": "fetch" },
    fetch: async (request) => {
      sent.push(request);
      return Response.json({ status: "ok" });
    },
  });

  const { response } = await api.GET("/api/v1/health");

  expect(response.status).toBe(200);
  expect(sent).toHaveLength(1);
  expect(sent[0].url).toBe("https://api.example.test/api/v1/health");
  expect(sent[0].headers.get("X-Requested-With")).toBe("fetch");
});
