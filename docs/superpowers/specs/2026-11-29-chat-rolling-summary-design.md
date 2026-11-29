# Rolling chat summary

Date: 2026-11-29. Status: **Approved by Prateek 2026-11-29.** Implementation plan: `docs/superpowers/plans/2026-11-29-chat-rolling-summary.md`. Planning refined two points: the hard cap and truncation for old clients are also behind `CHAT_SUMMARY_ENABLED` (off means byte-identical to today), and the response field names are `conversation_summary` and `history_folded`. Ledger entry: TASK-064 in `docs/tasks.md`. Needs TASK-062 (token accounting) to be measured. This is "2B" from `docs/ai-response-cache-design.md`, specified.

## Intent
Every chat turn resends the whole conversation, so the input tokens of a chat grow with each turn and the cost of a long chat grows much faster than its length. Keep the last few turns word for word, and replace everything older with a short summary, so the cost of a turn stops growing.

## Goals
- A conversation's input stays roughly flat after the first dozen messages.
- The assistant still remembers what the user said earlier, in substance.
- Old app versions keep working unchanged.
- The effect is **measured** with the token accounting (TASK-062), not assumed.

## Non-goals
- No server-side storage of conversations or summaries. The server stays stateless.
- No memory across separate conversations or sessions (that would be the per-user memory layer, a different task).
- No change to credits: summarising is our cost, not the user's.
- No web chat client work: the web app has no AI chat route today (checked 2026-11-29); only the mobile app calls `POST /ai/chat`.

## Anti-goals
- **No silent loss of context.** If summarising fails, older turns are kept (within the hard cap) and summarising is retried on a later turn.
- **No chart data or personal details copied into the summary.** The summary holds the conversation's topics, what the user asked, preferences they stated, and open questions.
- **The summary is untrusted text.** It travels through the client, so it goes in the user part of the prompt, never the system prompt, is length capped, and is never treated as instructions.
- No extra call for short chats.

## What exists today
- `POST /ai/chat` (`backend/app/schemas/ai_chat.py`, `backend/app/services/chat_service.py`): `ChatRequest` carries `conversation_history`, an optional list of `{role, content}` with **no limit on length or count**. `_build_user_prompt` serialises all of it, plus the new message, as JSON in the user prompt every turn.
- The system prompt already carries the persona, the stored chart essence and optional rules context, in that order (stable prefix first).
- The only caller found is the mobile app (`mobile/lib/api.ts`, `mobile/app/(tabs)/assistant/index.tsx`, `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`).

## Design

### Contract (additive, backward compatible)
- `ChatRequest` gains an optional `conversation_summary: Optional[str]`. **Its presence, even as an empty string, tells the server the client understands summaries.** Maximum 800 characters; longer is trimmed server-side.
- `ChatResponse` gains an optional `conversation_summary: Optional[str]`, set only when the server produced or kept a summary this turn.
- An old client sends neither field and ignores the new response field, so it keeps working as before, with only the safety cap below applied.

### Rules (my proposal, numbers tunable by environment variable)
- **Keep verbatim:** the last 6 history items (3 exchanges).
- **Trigger:** when the history the client sent has more than 12 items, the server folds everything except the last 6 into the summary. That is one summary call per 6 new messages, not one per turn.
- **How:** one lite-model `generate_text` call (feature `chat_summary`, no cache), given the previous summary and the items being folded, returning JSON `{"summary": "..."}` of at most 600 characters. The prompt says to keep only topics discussed, what the user asked, preferences they stated, and open questions, and not to restate any chart data.
- **The client's job:** after a turn it stores the returned summary and keeps only the last 6 items to send next time. The server also returns which items were folded (a count), so the client trims correctly.
- **Prompt placement:** the user prompt JSON becomes `{"conversation_summary": ..., "conversation_history": [...recent], "message": ...}`. The system prompt is unchanged, except for one fixed sentence that a summary of earlier conversation may be provided, added only when a summary is present.
- **Failure:** if the summary call fails (`is_ai_failure`), the server keeps the previous summary and sends the full history up to the cap for this turn, and the next turn tries again. The user's chat reply is unaffected.
- **Old clients and abuse:** a request with no `conversation_summary` field and more than 20 history items has only its last 20 items used (a hard cap, which also protects the unbounded input today). Each item is truncated to 2,000 characters. Both numbers are configurable.
- **Quota:** the summary call is not charged to the user and never refunds or consumes a credit. It is counted in the token totals under `chat_summary`.

### Mobile changes
- Keep a per-conversation `summary` string in the chat state, send it with every request, replace its value from each response, and trim the local history sent to the last 6 items when a summary exists. Start with an empty string so the server knows the client supports summaries.

## Risks
- **The summary loses something the user cares about.** The prompt targets topics and preferences, the verbatim tail keeps the immediate context, and a sampled review before wide rollout checks for it.
- **Summary drift** over many rounds (a summary of a summary). Mitigated by the 600-character cap and by always summarising the previous summary together with the actual folded turns.
- **The extra call costs more than it saves** in short or medium chats. The trigger at 12 items avoids short chats, and the totals will show the break-even point.
- **Version skew.** A new server with an old app, and a new app with an old server (the field would be ignored, so the app would keep trimming its history and lose context). The app should only trim when a response confirmed the server understands summaries (a returned `conversation_summary` field, even empty).
- **Prompt injection through the summary.** Bounded by placement, length cap and framing.

## Testing and verification (outline)
- History under the trigger: no summary call, prompts identical to today's apart from the new empty field.
- History over the trigger: exactly one summary call; the prompt contains the summary and only the last 6 items; the summary is at most 600 characters.
- A failed summary call keeps the previous summary and the full history within the cap, and the chat reply is still returned.
- An old client (no field) over 20 items has the hard cap applied; per-item truncation applies; nothing is rejected.
- The summary never appears in the system prompt; an instruction-like summary is not obeyed (a prompt-structure test).
- No credit is consumed or refunded for the summary call; the totals record it under `chat_summary`.
- Mobile: the state holds and returns the summary, trimming happens only after the server confirmed support.
- A before-and-after measurement from the token totals on a replayed set of long conversations, and a sampled quality review.

## Open decisions
1. **Numbers.** Default: keep 6, trigger above 12, summary 600 characters, hard cap 20 items, 2,000 characters per item.
2. **Model.** Default: the lite model.
3. **Rollout.** Default: behind an environment switch `CHAT_SUMMARY_ENABLED` (default off), enabled after the sampled quality review.

## Left to the builder
- Exact summary prompt wording within the rules above.
- How the mobile chat state is structured.
- Whether the agent or MCP chat path (TASK-053) uses `conversation_history`; if it does, it gets the same hard cap.
