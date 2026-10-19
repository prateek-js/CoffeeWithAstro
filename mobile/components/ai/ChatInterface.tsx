import { useCallback, useRef, useState } from "react";
import * as Speech from "expo-speech";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";

import { useTheme } from "@/lib/theme";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

export interface ChatInterfaceProps {
  messages: ChatMessage[];
  inputValue: string;
  onChangeInput: (text: string) => void;
  onSend: () => void;
  sendDisabled?: boolean;
}

/**
 * Chat message list + input row (Task 23). Purely presentational — the
 * screen (`app/(tabs)/kundlis/[id]/ai-chat.tsx`) owns all state (messages,
 * free-question count, token balance) and the placeholder-response logic;
 * this component only renders whatever message list it's given and reports
 * send taps upward via `onSend`.
 *
 * TASK-007: assistant messages gain copy + voice-narration (expo-speech)
 * actions. Narration plays/stops per message — starting one message stops
 * any other, and the speaking message shows a stop control.
 */
export function ChatInterface({
  messages,
  inputValue,
  onChangeInput,
  onSend,
  sendDisabled,
}: ChatInterfaceProps) {
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const { theme } = useTheme();
  const c = theme.colors;

  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const stopSpeech = useCallback(() => {
    Speech.stop();
    setSpeakingId(null);
  }, []);

  const toggleSpeech = useCallback(
    (message: ChatMessage) => {
      if (speakingId === message.id) {
        stopSpeech();
        return;
      }
      Speech.stop();
      setSpeakingId(message.id);
      Speech.speak(message.text, {
        language: "en-IN",
        onDone: () => setSpeakingId((current) => (current === message.id ? null : current)),
        onError: () => setSpeakingId((current) => (current === message.id ? null : current)),
        // Stopped manually also fires onDone/onError in some SDK versions;
        // the setter above only clears when the id still matches.
      });
    },
    [speakingId, stopSpeech]
  );

  const copyMessage = useCallback(async (message: ChatMessage) => {
    await Clipboard.setStringAsync(message.text);
    if (Platform.OS === "android") {
      ToastAndroid.show("Copied", ToastAndroid.SHORT);
    }
  }, []);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <Text style={[styles.emptyText, { color: c.foreground }]}>
            Ask about your chart — the Barista Astro AI will respond here.
          </Text>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubbleRow,
              item.role === "user" ? styles.rowUser : styles.rowAssistant,
            ]}
          >
            <View
              style={[
                styles.bubble,
                item.role === "user"
                  ? [styles.bubbleUser, { backgroundColor: c.primary }]
                  : [styles.bubbleAssistant, { backgroundColor: c.surface, borderColor: c.border }],
                speakingId === item.id && [styles.bubbleSpeaking, { borderColor: c.accent }],
              ]}
              testID={`chat-message-${item.id}`}
            >
              <Text
                style={[
                  styles.bubbleText,
                  item.role === "user"
                    ? [styles.bubbleTextUser, { color: c.primaryForeground }]
                    : [styles.bubbleTextAssistant, { color: c.foreground }],
                ]}
              >
                {item.text}
              </Text>

              {item.role === "assistant" && (
                <View style={styles.actions}>
                  <TouchableOpacity
                    onPress={() => {
                      void copyMessage(item);
                    }}
                    style={styles.actionButton}
                    testID={`chat-copy-${item.id}`}
                    accessibilityLabel="Copy message"
                  >
                    <Text style={[styles.actionText, { color: c.foreground }]}>Copy</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => toggleSpeech(item)}
                    style={styles.actionButton}
                    testID={`chat-speak-${item.id}`}
                    accessibilityLabel={speakingId === item.id ? "Stop narration" : "Play narration"}
                  >
                    <Text
                      style={[
                        styles.actionText,
                        { color: speakingId === item.id ? c.primary : c.foreground },
                      ]}
                    >
                      {speakingId === item.id ? "Stop" : "Play"}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}
      />

      <View style={[styles.inputRow, { borderTopColor: c.border }]}>
        <TextInput
          style={[
            styles.input,
            { borderColor: c.border, color: c.foreground, backgroundColor: c.surface },
          ]}
          value={inputValue}
          onChangeText={onChangeInput}
          placeholder="Ask a question…"
          placeholderTextColor={`${c.foreground}66`}
          multiline
          testID="ai-chat-input"
        />
        <TouchableOpacity
          style={[
            styles.sendButton,
            { backgroundColor: c.primary },
            (sendDisabled || inputValue.trim().length === 0) && styles.sendButtonDisabled,
          ]}
          onPress={onSend}
          disabled={sendDisabled || inputValue.trim().length === 0}
          testID="ai-chat-send-button"
        >
          <Text style={[styles.sendButtonText, { color: c.primaryForeground }]}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: 16, gap: 8, flexGrow: 1 },
  emptyText: { fontSize: 13, opacity: 0.6, textAlign: "center", marginTop: 24 },
  bubbleRow: { maxWidth: "85%" },
  rowUser: { alignSelf: "flex-end" },
  rowAssistant: { alignSelf: "flex-start" },
  bubble: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth },
  bubbleUser: {},
  bubbleAssistant: {},
  bubbleSpeaking: { borderWidth: 1 },
  bubbleText: { fontSize: 14 },
  bubbleTextUser: {},
  bubbleTextAssistant: {},
  actions: { flexDirection: "row", gap: 12, marginTop: 6 },
  actionButton: { paddingVertical: 2 },
  actionText: { fontSize: 12, fontWeight: "600", opacity: 0.7 },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    maxHeight: 100,
  },
  sendButton: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sendButtonDisabled: { opacity: 0.5 },
  sendButtonText: { fontWeight: "600", fontSize: 14 },
});
