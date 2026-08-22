import { useRef } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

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
 */
export function ChatInterface({
  messages,
  inputValue,
  onChangeInput,
  onSend,
  sendDisabled,
}: ChatInterfaceProps) {
  const listRef = useRef<FlatList<ChatMessage>>(null);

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
          <Text style={styles.emptyText}>
            Ask about your chart — the Barista Astro AI will respond here.
          </Text>
        }
        renderItem={({ item }) => (
          <View
            style={[styles.bubble, item.role === "user" ? styles.bubbleUser : styles.bubbleAssistant]}
            testID={`chat-message-${item.id}`}
          >
            <Text style={item.role === "user" ? styles.bubbleTextUser : styles.bubbleTextAssistant}>
              {item.text}
            </Text>
          </View>
        )}
      />

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={inputValue}
          onChangeText={onChangeInput}
          placeholder="Ask a question…"
          multiline
          testID="ai-chat-input"
        />
        <TouchableOpacity
          style={[
            styles.sendButton,
            (sendDisabled || inputValue.trim().length === 0) && styles.sendButtonDisabled,
          ]}
          onPress={onSend}
          disabled={sendDisabled || inputValue.trim().length === 0}
          testID="ai-chat-send-button"
        >
          <Text style={styles.sendButtonText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: 16, gap: 8, flexGrow: 1 },
  emptyText: { fontSize: 13, opacity: 0.6, textAlign: "center", marginTop: 24 },
  bubble: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, maxWidth: "85%" },
  bubbleUser: { backgroundColor: "#208AEF", alignSelf: "flex-end" },
  bubbleAssistant: { backgroundColor: "#f3f4f6", alignSelf: "flex-start" },
  bubbleTextUser: { color: "#fff", fontSize: 14 },
  bubbleTextAssistant: { color: "#111", fontSize: 14 },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.2)",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    maxHeight: 100,
  },
  sendButton: {
    backgroundColor: "#208AEF",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sendButtonDisabled: { opacity: 0.5 },
  sendButtonText: { color: "#fff", fontWeight: "600", fontSize: 14 },
});
