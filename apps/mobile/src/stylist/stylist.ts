/** The stylist's conversations, as the website's apps/web/lib/stylist.ts. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { components } from "@wearwise/api-client";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";

export type Thread = components["schemas"]["ThreadOut"];
export type ThreadDetail = components["schemas"]["ThreadDetailOut"];
export type ChatMessage = components["schemas"]["MessageOut"];
export type ChatCard = components["schemas"]["CardOut"];
export type ChatAction = components["schemas"]["ActionOut"];

/** The same key as the item form's `useAIStatus`, which the pages share. */
const statusKey = ["ai-status"] as const;
const threadsKey = ["chat", "threads"] as const;
const threadKey = (id: string) => ["chat", "thread", id] as const;

async function ok<T>(
  request: Promise<{ data?: T; error?: unknown }>,
): Promise<T> {
  const { data, error } = await request;
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

export function useThreads() {
  return useQuery({
    queryKey: threadsKey,
    queryFn: () => ok(api.GET("/api/v1/chat/threads")),
  });
}

export function useThread(id: string | null) {
  return useQuery({
    queryKey: threadKey(id ?? ""),
    enabled: id !== null,
    queryFn: () =>
      ok(
        api.GET("/api/v1/chat/threads/{thread_id}", {
          params: { path: { thread_id: id ?? "" } },
        }),
      ),
  });
}

/** Whether a proposal in the conversation still waits for a yes or a no. */
function waits(thread: ThreadDetail | undefined): boolean {
  return (thread?.messages ?? []).some((message) =>
    message.cards.some((card) => card.action?.status === "pending"),
  );
}

export function useSend() {
  const queryClient = useQueryClient();
  // A new message answers proposals still waiting with "not now", so a conversation that had
  // any is fetched again to show it.
  const waitingIn = (id: string | null) =>
    id !== null && waits(queryClient.getQueryData<ThreadDetail>(threadKey(id)));
  const refresh = (id: string) =>
    queryClient.invalidateQueries({ queryKey: threadKey(id) });
  return useMutation({
    mutationFn: (body: { thread_id: string | null; text: string }) =>
      ok(api.POST("/api/v1/chat/messages", { body })),
    onSuccess: async (sent) => {
      const answered = waitingIn(sent.thread.id);
      queryClient.setQueryData<ThreadDetail>(
        threadKey(sent.thread.id),
        (current) => ({
          ...sent.thread,
          messages: [...(current?.messages ?? []), ...sent.messages],
        }),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: threadsKey }),
        answered && refresh(sent.thread.id),
      ]);
    },
    onError: async (_, body) => {
      // A failure may have been the day's cap: check again.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: statusKey }),
        body.thread_id && waitingIn(body.thread_id) && refresh(body.thread_id),
      ]);
    },
  });
}

export function useDeleteThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error, response } = await api.DELETE(
        "/api/v1/chat/threads/{thread_id}",
        { params: { path: { thread_id: id } } },
      );
      if (!response.ok) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: async (_, id) => {
      queryClient.removeQueries({ queryKey: threadKey(id) });
      await queryClient.invalidateQueries({ queryKey: threadsKey });
    },
  });
}

/** Confirm or cancel a proposal; the conversation then shows its new state. */
export function useDecide(threadId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, confirm }: { id: string; confirm: boolean }) => {
      const options = { params: { path: { action_id: id } } };
      return ok(
        confirm
          ? api.POST("/api/v1/chat/actions/{action_id}/confirm", options)
          : api.POST("/api/v1/chat/actions/{action_id}/cancel", options),
      );
    },
    // It may have been decided although the answer was lost: ask what it is now.
    onError: () =>
      threadId &&
      queryClient.invalidateQueries({ queryKey: threadKey(threadId) }),
    onSuccess: async (action) => {
      if (threadId) {
        queryClient.setQueryData<ThreadDetail>(
          threadKey(threadId),
          (current) =>
            current && {
              ...current,
              messages: current.messages.map((message) => ({
                ...message,
                cards: message.cards.map((card) =>
                  card.action?.id === action.id ? { ...card, action } : card,
                ),
              })),
            },
        );
      }
      // Whatever it changed shows up everywhere else too.
      await Promise.all(
        [
          "outfits",
          "outfit",
          "items",
          "item",
          "plan",
          "laundry",
          "candidates",
          "shopping",
          "wear-logs",
          "insights",
        ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      );
    },
  });
}
