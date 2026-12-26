import { useRouter } from "expo-router";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import Plus from "lucide-react-native/icons/plus";
import Sparkles from "lucide-react-native/icons/sparkles";
import { type ComponentRef, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert as Confirm,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { problemFrom } from "../src/api/errors";
import {
  Alert,
  AppText,
  BackLink,
  Button,
  Card,
  EmptyState,
  ErrorState,
  SheetContent,
  Skeleton,
  TextField,
  toast,
} from "../src/components";
import { ReferenceData } from "../src/outfits/ReferenceData";
import type { Reference } from "../src/profile/profile";
import { useStillOpen } from "../src/lib/useStillOpen";
import { Screen, Waiting } from "../src/startup/StartGate";
import { ChatCardView } from "../src/stylist/ChatCardView";
import {
  type ChatMessage,
  useDeleteThread,
  useSend,
  useThread,
  useThreads,
} from "../src/stylist/stylist";
import { useTheme } from "../src/theme";
import { useAIStatus } from "../src/wardrobe/photos";

const EXAMPLES = [
  "What should I wear to college tomorrow?",
  "Give me five outfits with my jeans.",
  "What am I missing for summer?",
  "Which of my clothes do I never wear?",
  "Is linen good for the monsoon?",
];

const OFF: Record<string, string> = {
  off: "The stylist isn't switched on in this copy of WearWise. Everything else works as usual.",
  spend_cap:
    "The stylist has used today's allowance and is back tomorrow. Everything else works as usual.",
};

/** The stylist, as the website's /stylist: a question, then the whole answer. */
export default function Stylist() {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const status = useAIStatus();

  if (status.isError && !status.data) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't reach the stylist"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void status.refetch()}
            />
          }
        />
      </Screen>
    );
  }
  if (!status.data) return <Waiting />;
  const { available, reason } = status.data;
  return (
    <ReferenceData>
      {(reference) => (
        <KeyboardAvoidingView
          style={{ flex: 1, paddingTop: insets.top }}
          behavior="padding"
        >
          <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
            <BackLink
              label="More"
              accessibilityLabel="Back to More"
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/settings")
              }
            />
            <AppText variant="heading" accessibilityRole="header">
              Stylist
            </AppText>
          </View>
          {available ? (
            <Chat reference={reference} />
          ) : (
            <View style={{ padding: space[4] }}>
              <EmptyState
                icon={<Sparkles size={32} color={colors["ink-soft"]} />}
                title="The stylist is resting"
                message={OFF[reason ?? "off"] ?? OFF.off}
              />
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </ReferenceData>
  );
}

function Chat({ reference }: { reference: Reference }) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  // null: a new conversation, which the first question starts.
  const [threadId, setThreadId] = useState<string | null>(null);
  const [listing, setListing] = useState(false);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const thread = useThread(threadId);
  const send = useSend();
  const messages = thread.data?.messages ?? [];

  function open(id: string | null) {
    setProblem(null);
    setThreadId(id);
  }

  async function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed || send.isPending) return;
    setProblem(null);
    setText("");
    try {
      const sent = await send.mutateAsync({
        thread_id: threadId,
        text: trimmed,
      });
      setThreadId(sent.thread.id);
      // Said out loud, since live regions only work on Android.
      AccessibilityInfo.announceForAccessibility(
        `The stylist said: ${sent.messages.at(-1)?.text ?? ""}`,
      );
    } catch (error) {
      // The question goes back in the box to send again, unless the next one is started.
      setText((typed) => (typed.trim() ? typed : trimmed));
      setProblem(problemFrom(error).message);
    }
  }

  return (
    <>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: space[1],
          paddingHorizontal: space[4],
          paddingVertical: space[2],
        }}
      >
        <Button
          label="Conversations"
          variant="secondary"
          icon={<MessagesSquare size={20} color={colors.ink} />}
          disabled={send.isPending}
          onPress={() => setListing(true)}
        />
        {threadId && (
          <Button
            label="New"
            accessibilityLabel="New conversation"
            variant="quiet"
            icon={<Plus size={20} color={colors.ink} />}
            disabled={send.isPending}
            onPress={() => open(null)}
          />
        )}
      </View>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          (messages.length > 0 || send.isPending) &&
          scroll.current?.scrollToEnd({ animated: true })
        }
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingBottom: space[3],
          gap: space[3],
          width: "100%",
          maxWidth: 720,
          alignSelf: "center",
        }}
      >
        {threadId && thread.isError && !thread.data ? (
          <ErrorState
            title="Couldn't load this conversation"
            message={problemFrom(thread.error).message}
            action={
              <Button
                label="Try again"
                variant="secondary"
                onPress={() => void thread.refetch()}
              />
            }
          />
        ) : threadId && !thread.data ? (
          <View accessible accessibilityLabel="Loading the conversation">
            <Skeleton height={160} rounded="card" />
          </View>
        ) : messages.length === 0 && !send.isPending ? (
          <>
            <AppText color="ink-soft">
              Ask about your own wardrobe. Answers come from your items, wear
              log, and plans; anything it suggests changing waits for you to
              confirm.
            </AppText>
            <Card style={{ gap: space[2] }}>
              <AppText variant="label" accessibilityRole="header">
                Try asking
              </AppText>
              {EXAMPLES.map((example) => (
                <Button
                  key={example}
                  label={example}
                  variant="secondary"
                  onPress={() => void ask(example)}
                />
              ))}
            </Card>
          </>
        ) : (
          messages.map((message) => (
            <Message
              key={message.id}
              message={message}
              reference={reference}
              threadId={threadId}
            />
          ))
        )}
        {send.isPending && (
          <>
            <Bubble mine text={send.variables.text} />
            <View
              accessible
              accessibilityLiveRegion="polite"
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space[1],
              }}
            >
              <ActivityIndicator color={colors.denim} />
              <AppText variant="small" color="ink-soft">
                Looking through your wardrobe…
              </AppText>
            </View>
          </>
        )}
      </ScrollView>
      <View
        style={{
          gap: space[1],
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: Math.max(insets.bottom, space[2]),
          borderTopWidth: 1,
          borderTopColor: colors.line,
        }}
      >
        {problem && <Alert tone="error">{problem}</Alert>}
        <TextField
          label="Message"
          testID="stylist-message"
          value={text}
          onChangeText={setText}
          placeholder="Ask about your wardrobe"
          maxLength={1000}
          multiline
        />
        <Button
          label="Send"
          loading={send.isPending}
          disabled={!text.trim()}
          onPress={() => void ask(text)}
        />
      </View>
      {listing && (
        <Conversations
          current={threadId}
          onOpen={(id) => {
            setListing(false);
            open(id);
          }}
          onDeleted={(id) =>
            setThreadId((opened) => (opened === id ? null : opened))
          }
          onClose={() => setListing(false)}
        />
      )}
    </>
  );
}

function Bubble({ mine, text }: { mine: boolean; text: string }) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${mine ? "You said" : "The stylist said"}: ${text}`}
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: "88%",
        paddingHorizontal: space[3],
        paddingVertical: space[2],
        borderRadius: radius.card,
        backgroundColor: mine ? colors["clay-tint"] : colors.surface,
      }}
    >
      <AppText>{text}</AppText>
    </View>
  );
}

function Message({
  message,
  reference,
  threadId,
}: {
  message: ChatMessage;
  reference: Reference;
  threadId: string | null;
}) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space[2] }}>
      <Bubble mine={message.role === "user"} text={message.text} />
      {message.cards.map((card, index) => (
        <ChatCardView
          key={index}
          card={card}
          reference={reference}
          threadId={threadId}
        />
      ))}
    </View>
  );
}

/** Earlier conversations, to open again or delete. Mounted only while open. */
function Conversations({
  current,
  onOpen,
  onDeleted,
  onClose,
}: {
  current: string | null;
  onOpen: (id: string | null) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}) {
  const { space } = useTheme();
  const threads = useThreads();
  const remove = useDeleteThread();
  const stillOpen = useStillOpen();
  const [problem, setProblem] = useState<string | null>(null);

  function confirmDelete(id: string, title: string) {
    Confirm.alert(
      "Delete this conversation?",
      `“${title}” can't be brought back. Anything you confirmed in it stays.`,
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            setProblem(null);
            // Not `mutate`'s own callbacks: those are dropped if the sheet closes meanwhile.
            remove.mutateAsync(id).then(
              () => {
                onDeleted(id);
                toast.success("Conversation deleted");
              },
              (error: unknown) => {
                const { message } = problemFrom(error);
                if (stillOpen()) setProblem(message);
                else toast.error(message);
              },
            );
          },
        },
      ],
    );
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title="Conversations"
        actions={<Button label="Close" variant="secondary" onPress={onClose} />}
      >
        {problem && <Alert tone="error">{problem}</Alert>}
        <Button label="New conversation" onPress={() => onOpen(null)} />
        {threads.isError && !threads.data ? (
          <>
            <Alert tone="error">{problemFrom(threads.error).message}</Alert>
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void threads.refetch()}
            />
          </>
        ) : !threads.data ? (
          <View accessible accessibilityLabel="Loading your conversations">
            <Skeleton height={96} />
          </View>
        ) : threads.data.length === 0 ? (
          <AppText color="ink-soft">No conversations yet.</AppText>
        ) : (
          threads.data.map((thread) => (
            <Card key={thread.id} style={{ gap: space[2] }}>
              <AppText variant="label">
                {`${thread.title}${thread.id === current ? " (open now)" : ""}`}
              </AppText>
              <View style={{ flexDirection: "row", gap: space[1] }}>
                <Button
                  label="Open"
                  accessibilityLabel={`Open ${thread.title}`}
                  variant="secondary"
                  onPress={() => onOpen(thread.id)}
                />
                <Button
                  label="Delete"
                  accessibilityLabel={`Delete ${thread.title}`}
                  variant="quiet"
                  disabled={remove.isPending}
                  onPress={() => confirmDelete(thread.id, thread.title)}
                />
              </View>
            </Card>
          ))
        )}
      </SheetContent>
    </Modal>
  );
}
