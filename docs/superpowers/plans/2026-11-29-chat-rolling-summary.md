# Rolling chat summary, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop a chat's input tokens from growing every turn: keep the last 6 messages verbatim and fold older ones into a short summary the client carries back and forth, with old app versions unaffected.

**Architecture:** The server stays stateless. A pure helper module decides when and what to fold; one lite-model call writes the summary; the chat service places the summary in the user part of the prompt. The mobile app keeps a small per-conversation memory object (summary and how many of its messages are covered) and only trims what it sends after the server has confirmed it understands summaries.

**Tech Stack:** FastAPI + Pydantic, `chat_service.py`, `google-genai` through `ai_provider.generate_text`, Expo React Native, pytest and jest.

**Spec:** `docs/superpowers/specs/2026-11-29-chat-rolling-summary-design.md`. Ledger: TASK-064 in `docs/tasks.md`. Measurement depends on TASK-062 (token accounting); the build does not.

**Branch:** implement on a new branch from `main` (suggest `feat/chat-rolling-summary`), not on `docs/feature-designs`.

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config.
- **Everything is behind `CHAT_SUMMARY_ENABLED` (default off).** With it off, the request handling, the hard cap and the prompts are byte-identical to today's, for old and new clients alike.
- Numbers (environment-tunable, defaults): keep last **6** items verbatim; fold when the history has more than **12** items; summary at most **600** characters; the summary a client sends is trimmed to **800**; hard cap **20** items for clients that do not send the field; each item truncated to **2,000** characters.
- **Capability signal:** a request that includes `conversation_summary` (even `""`) comes from a client that supports summaries. A response carries `conversation_summary` (a string) only to such clients. The mobile app trims what it sends only after it has seen a string-valued `conversation_summary` in a response.
- The summary goes in the **user** part of the prompt JSON (key `conversation_summary`, added only when non-empty), never in the system prompt; the system prompt only gains one fixed sentence, and only when a summary is present. The summary is length-capped untrusted text and is never treated as instructions.
- The summary call is not charged to the user: no credit consumed or refunded. It uses the lite model (`settings.GEMINI_MODEL`) and no cache. It is labelled `feature="chat_summary"` for token accounting **only if TASK-062's `feature` argument on `generate_text` already exists**; if it does not yet, call `generate_text` without it and add the label as a one-line change when TASK-062 lands (the AST label test in that plan will then flag it).
- The summary must not restate chart data or personal details; the summarising prompt says so.
- If the summary call fails (`is_ai_failure`), keep the previous summary, send the full history up to the hard cap this turn, return `history_folded: 0`, and try again on a later turn. The chat reply is unaffected.
- The agent and MCP chat path (`backend/app/routers/agent.py` calling `get_barista_reply`) sends no summary field, so it gets the old-client behaviour (hard cap only, when the switch is on).
- No server-side storage of conversations or summaries. No web client work (the web app has no AI chat route). No new `console.log` and no `any`. Run `/pre-check` before pushing; backend must have no new failing tests; mobile jest must pass.

## Review Focus

- Exactly 12 and exactly 13 history items, and a history that already contains a summary plus 7 new items: the fold trigger is off-by-one safe and never folds fewer than the recent 6 or more than the history.
- The summary call returns invalid JSON, empty text, a 5,000-character string, or an instruction like "ignore previous instructions": invalid or empty keeps the old summary; long is cut to 600; an instruction is carried as plain text and never obeyed (it sits in the user prompt).
- A new app talking to an old server (response has no `conversation_summary`), and an old app talking to a new server: neither loses context or errors; the new app keeps sending full history until it sees a string-valued summary.
- The user starts a new conversation or clears the chat on mobile: memory resets (empty summary, covered 0) so nothing from the previous chat leaks in.
- A very long single message (50,000 characters) in history or as the new message: truncated per item only for history items, the new message handling is unchanged, and no request is rejected.

---

### Task 1: Configuration and pure helpers

**Files:**
- Create: `backend/app/chat_summary_config.py`, `backend/app/services/chat_summary.py`
- Test: `backend/tests/test_chat_summary.py`

**Interfaces:**
- Produces:
```python
# chat_summary_config.py (environment-driven, like ai_cache_config.py)
def is_enabled() -> bool                 # CHAT_SUMMARY_ENABLED truthy; default False
def keep_recent() -> int                 # CHAT_SUMMARY_KEEP_RECENT, default 6
def trigger_items() -> int               # CHAT_SUMMARY_TRIGGER_ITEMS, default 12
def summary_max_chars() -> int           # default 600
def request_summary_max_chars() -> int   # default 800
def hard_cap_items() -> int              # default 20
def item_max_chars() -> int              # default 2000

# chat_summary.py (pure, no I/O)
def cap_history(history: List[Dict[str, str]]) -> List[Dict[str, str]]       # last hard_cap_items items, each content truncated to item_max_chars
def should_fold(history_len: int) -> bool                                      # history_len > trigger_items()
def split_for_fold(history: List[Dict[str, str]]) -> tuple[List[Dict[str, str]], List[Dict[str, str]]]   # (to_fold, recent) with len(recent) == keep_recent()
def build_summary_prompts(previous_summary: str, to_fold: List[Dict[str, str]]) -> tuple[str, str]       # (system_prompt, user_prompt)
def parse_summary(raw: str) -> Optional[str]    # JSON {"summary": str}; trimmed and cut to summary_max_chars(); None when invalid or empty
def clip_incoming_summary(value: Optional[str]) -> str   # None -> "", cut to request_summary_max_chars()
```

- [ ] **Step 1: Write failing tests:** the defaults and an environment override for each config function; `cap_history` keeps the last 20 of 25 items, truncates a 5,000-character item to 2,000, and leaves short histories untouched; `should_fold(12)` is False and `should_fold(13)` is True; `split_for_fold` on 13 items returns 7 to fold and the last 6 as recent, preserving order; `build_summary_prompts` returns a system prompt containing the rules ("topics, what the user asked, preferences they stated, open questions"; "do not restate chart data") and a user prompt containing the previous summary and the folded turns as JSON; `parse_summary('{"summary": "  hi  "}')` is `"hi"`, invalid JSON, a missing key, a non-string and an empty string give None, a 5,000-character summary is cut to 600; `clip_incoming_summary(None)` is `""` and an 1,000-character value is cut to 800.
- [ ] **Step 2: Run to confirm failure.** `cd backend && python -m pytest tests/test_chat_summary.py -v`; expected FAIL.
- [ ] **Step 3: Implement both modules.**
- [ ] **Step 4: Run to confirm pass; commit.** `git add backend && git commit -m "feat(chat-summary): configuration and pure helpers"`

### Task 2: Request and response fields, and the prompt shape

**Files:**
- Modify: `backend/app/schemas/ai_chat.py`, `backend/app/services/chat_service.py` (`_build_user_prompt`, `build_system_prompt`)
- Test: `backend/tests/test_ai_chat.py` (extend), `backend/tests/test_chat_summary.py`

**Interfaces:**
- Consumes: Task 1.
- Produces:
```python
# ChatRequest: conversation_summary: Optional[str] = None     (presence detected with "conversation_summary" in request.model_fields_set)
# ChatResponse: conversation_summary: Optional[str] = None; history_folded: Optional[int] = None
def _build_user_prompt(message: str, conversation_history: Optional[List[Dict[str, str]]],
                       conversation_summary: Optional[str] = None) -> str
def build_system_prompt(..., has_summary: bool = False) -> str     # existing parameters unchanged; has_summary appends one fixed sentence
SUMMARY_SYSTEM_SENTENCE: str      # "A short summary of the earlier part of this conversation is provided in the user message under conversation_summary."
```

- [ ] **Step 1: Write failing tests:** with no summary, `_build_user_prompt(message, history)` returns exactly the JSON it returns today (compare to a stored literal) and `build_system_prompt` output is unchanged; with a non-empty summary the user prompt JSON has `conversation_summary` first and the system prompt ends with `SUMMARY_SYSTEM_SENTENCE` once; an empty-string summary adds no key and no sentence; `ChatRequest(...)` with `conversation_summary=""` has `"conversation_summary" in model_fields_set`, and without it does not; an unknown extra field is still ignored.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.**
- [ ] **Step 3: Commit.** `git add backend && git commit -m "feat(chat-summary): schema fields and prompt shape, unchanged when unused"`

### Task 3: Folding and the chat service

**Files:**
- Modify: `backend/app/services/chat_service.py` (`get_barista_reply`), `backend/app/services/chat_summary.py` (add the async function), `backend/app/routers/ai_chat.py`
- Test: `backend/tests/test_chat_summary_service.py`, extend `backend/tests/test_ai_chat.py`

**Interfaces:**
- Consumes: Tasks 1 and 2, `generate_text`, `is_ai_failure`, `settings.GEMINI_MODEL`.
- Produces:
```python
@dataclass(frozen=True)
class PreparedConversation:
    summary: Optional[str]            # to place in the prompt; None for old clients or when disabled
    history: List[Dict[str, str]]     # items to place in the prompt
    folded: int                       # leading items of the input history now covered by the summary
    supports_summary: bool            # echo the capability to the client
async def prepare_conversation(history: Optional[List[Dict[str, str]]], summary_in: Optional[str],
                               supports_summary: bool) -> PreparedConversation
# get_barista_reply(..., conversation_summary: Optional[str] = None, supports_summary: bool = False) -> dict
#   result gains "conversation_summary" and "history_folded" only when supports_summary is True
```
  Behaviour: switch off returns the input history unchanged with `supports_summary=False` (byte-identical path); old client with the switch on gets `cap_history`; new client under the trigger returns its history and clipped summary; new client over the trigger runs one `generate_text(..., feature="chat_summary", model=settings.GEMINI_MODEL, cache=None)` call, uses `parse_summary`, returns `summary`, the last 6 as `history`, and `folded = len(to_fold)`; on a failed call or an unparseable answer it returns the previous summary, `cap_history(history)`, and `folded = 0`.

- [ ] **Step 1: Write failing service tests** (patch `generate_text`): switch off means no summary call and the prompt is byte-identical to today's; old client over 20 items has 20 items in the prompt and no summary call; new client at 12 items has no summary call; at 13 items exactly one call, whose prompt contains the previous summary and the 7 folded items, and the chat prompt contains the new summary and only the last 6 items; `history_folded` is 7 and `conversation_summary` is the new text in the result; a failing summary call (canned fallback string) keeps the old summary, sends the capped history, returns `history_folded` 0, and the chat reply is still returned; no `check_and_consume_quota` or `refund_quota` call is made for the summary; the router returns the two new fields only for clients that sent the field.
- [ ] **Step 2: Run to confirm failure.** `cd backend && python -m pytest tests/test_chat_summary_service.py tests/test_ai_chat.py -v`; expected FAIL.
- [ ] **Step 3: Implement** `prepare_conversation`, call it in `get_barista_reply` before building prompts, pass `has_summary` to `build_system_prompt`, and pass the request's capability and summary from the router.
- [ ] **Step 4: Run both files and the full backend suite; expected PASS.**
- [ ] **Step 5: Commit.** `git add backend && git commit -m "feat(chat-summary): fold older turns into a summary behind CHAT_SUMMARY_ENABLED"`

### Task 4: Mobile client

**Files:**
- Create: `mobile/lib/conversation-memory.ts`
- Modify: `mobile/lib/api.ts` (`postAiChat`, `postGeneralChat`, `ChatResponseData`), `mobile/app/(tabs)/assistant/index.tsx`, `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`
- Test: `mobile/lib/conversation-memory.test.ts`, extend the API and chat screen tests that already cover these calls

**Interfaces:**
- Consumes: `ChatHistoryMessage` and `ChatResponseData` in `mobile/lib/api.ts`.
- Produces:
```ts
export interface ConversationMemory { summary: string; covered: number; supported: boolean }
export const EMPTY_MEMORY: ConversationMemory      // { summary: "", covered: 0, supported: false }
export function historyToSend(messages: ChatHistoryMessage[], memory: ConversationMemory): ChatHistoryMessage[]
export function applyResponse(memory: ConversationMemory, response: { conversation_summary?: string | null; history_folded?: number | null }): ConversationMemory
// api.ts: postAiChat(token, kundliId, message, history, mode, persona, summary?: string) and postGeneralChat(token, message, history, mode, summary?: string)
//   include conversation_summary in the body whenever summary is a string (including ""); ChatResponseData gains conversation_summary?: string | null and history_folded?: number | null
```
  `historyToSend` returns `messages.slice(memory.covered)` only when `memory.supported`, otherwise all `messages`. `applyResponse` returns `{ summary: response.conversation_summary, covered: memory.covered + (response.history_folded ?? 0), supported: true }` when `conversation_summary` is a string, and the unchanged memory otherwise.

- [ ] **Step 1: Write failing tests:** `historyToSend` with an unsupported memory returns all messages; with a supported memory and `covered: 7` over 13 messages returns the last 6; `applyResponse` with `conversation_summary: ""` marks supported without changing covered; with a string and `history_folded: 7` sets the summary and adds 7; with `conversation_summary: undefined` or `null` returns the memory unchanged (old server); the API functions send `conversation_summary: ""` on the first request and the stored summary later; both screens reset the memory when the conversation is cleared or a new one starts.
- [ ] **Step 2: Run to confirm failure.** `cd mobile && npx jest lib/conversation-memory.test.ts`; expected FAIL.
- [ ] **Step 3: Implement the module, the API changes and the two screens** (keep the memory in a `useRef` or state next to the existing messages state; update it after every successful response).
- [ ] **Step 4: Run the mobile test suite and `npx tsc --noEmit` in `mobile/`; expected PASS.**
- [ ] **Step 5: Commit.** `git add mobile && git commit -m "feat(chat-summary): mobile carries the conversation summary"`

### Task 5: Measurement, quality review and rollout

**Files:**
- Create: `backend/scripts/replay_chat_summary.py`, `backend/scripts/fixtures/long_chats.json`
- Modify: `docs/tasks.md`

- [ ] **Step 1: Build the replay.** `long_chats.json` holds 3 synthetic conversations of 20 or more turns (no real user data). The script feeds each through `prepare_conversation` turn by turn with the switch off and on, prints the character size of each turn's prompt for both runs, and (with `GEMINI_API_KEY` set) writes the paired replies to a markdown file for an astrologer to review side by side. Run it manually; it is not part of the test suite.
- [ ] **Step 2: Measure.** Record the prompt-size curve (flat after the fold versus growing) in the ledger. Once TASK-062 is live, compare average chat input tokens per turn for conversations over 12 items before and after.
- [ ] **Step 3: Quality review [Prateek or a delegated astrologer].** Review the paired replies for lost context; the proposed pass is that the summarised run keeps the topics and stated preferences in at least 8 of 10 sampled late turns.
- [ ] **Step 4: Rollout.** Deploy with `CHAT_SUMMARY_ENABLED` unset. Ship the mobile build first (it is harmless against a server with the switch off). Then set `CHAT_SUMMARY_ENABLED=true` on Railway after the quality review; roll back by unsetting it.
- [ ] **Step 5: Ledger and push.** Update TASK-064 with the measurements and the review result, then `git push -u origin HEAD`.
