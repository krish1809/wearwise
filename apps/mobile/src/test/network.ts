/** A JSON answer from the API. */
export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-request-id": "test" },
  });
}

type Answer = (body: unknown, url: string) => Response | Promise<Response>;

/**
 * The network: answers by method and path ("PATCH /api/v1/profile"), and remembers what was
 * sent.
 */
export function network(answers: Record<string, Answer>) {
  const sent: { route: string; body: unknown }[] = [];
  const fetch = jest.fn(async (request: Request) => {
    const path = request.url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
    const route = `${request.method} ${path}`;
    const text = await request.text();
    const body: unknown = !text
      ? null
      : request.headers.get("content-type")?.startsWith("application/json")
        ? JSON.parse(text)
        : text;
    sent.push({ route, body });
    const answer = answers[route];
    if (!answer) throw new Error(`No answer for ${route}`);
    return answer(body, request.url);
  });
  globalThis.fetch = fetch as unknown as typeof globalThis.fetch;
  return {
    fetch,
    sent,
    /** The bodies sent to one route, in order. */
    bodies: (route: string) =>
      sent.filter((s) => s.route === route).map((s) => s.body),
  };
}
