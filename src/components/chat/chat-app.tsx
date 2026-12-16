import { Suspense, lazy, useId, useRef, useState, type DragEvent, type KeyboardEvent } from "react";

import type { ChatMessage } from "#/agent/chat-client";
import type { FileHandle, FileShelf, StoredFile } from "#/agent/files";
import { keyStore, loadSettings, type AgentSettings } from "#/agent/keys";
import type {
  AgentToolFinishedEvent,
  AgentUiEvent,
  RunToolRequest,
  RunToolResult,
} from "#/agent/loop";
import { providerPreset } from "#/agent/providers";
import type { ToolDescriptor } from "#/agent/registry";
import { m } from "#/i18n/messages";
import { Button } from "#/ui/Button";
import type { JsonValue } from "#/lib/json-value";
import type { FieldValue } from "#/lib/fields";

import { ToolStepCard, type ToolEntry, type ToolEntryStatus } from "./tool-card";

const SettingsSheet = lazy(() => import("./settings-sheet"));

export interface ChatAppProps {
  total: number;
  initialText?: string;
  initialFiles?: readonly File[];
  initialSettingsOpen?: boolean;
  initialAutoSend?: boolean;
  onOpenTool: (slug: string) => void;
}

type ChatStatus = "idle" | "needs-key" | "streaming" | "running-tool" | "error" | "stopped";

interface UserFileMeta {
  name: string;
  size: number;
}

interface UserEntry {
  kind: "user";
  id: string;
  text: string;
  files: UserFileMeta[];
}

interface AssistantEntry {
  kind: "assistant";
  id: string;
  text: string;
}

type ChatEntry = UserEntry | AssistantEntry | ToolEntry;

const UP_PATH = "M12 19V5m-7 7 7-7 7 7";
const CHEVRON_PATH = "m6 9 6 6 6-6";
const FILE_PATH =
  "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7ZM14 2v4a2 2 0 0 0 2 2h4";
const PAPERCLIP_PATH =
  "m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48";
const STOP_PATH = "M5 5h14v14H5z";
const CLOSE_PATH = "M18 6 6 18M6 6l12 12";

function Glyph({ className, d }: { className: string; d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={d} />
    </svg>
  );
}

function ChatErrorNotice({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="mx-auto mt-3 max-w-[760px] rounded-lg border border-danger/35 bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-foreground"
    >
      {message}
    </div>
  );
}

const NEVER_ABORT = new AbortController().signal;

let chatEntrySeq = 0;

function nextEntryId(): string {
  chatEntrySeq += 1;
  return `chat-${chatEntrySeq}`;
}

const BYTE_FORMAT = new Intl.NumberFormat(undefined, {
  style: "unit",
  unit: "byte",
  unitDisplay: "short",
  maximumFractionDigits: 0,
});
const KILOBYTE_FORMAT = new Intl.NumberFormat(undefined, {
  style: "unit",
  unit: "kilobyte",
  unitDisplay: "short",
  maximumFractionDigits: 1,
});
const MEGABYTE_FORMAT = new Intl.NumberFormat(undefined, {
  style: "unit",
  unit: "megabyte",
  unitDisplay: "short",
  maximumFractionDigits: 1,
});
const GIGABYTE_FORMAT = new Intl.NumberFormat(undefined, {
  style: "unit",
  unit: "gigabyte",
  unitDisplay: "short",
  maximumFractionDigits: 2,
});

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return BYTE_FORMAT.format(bytes);
  if (bytes < 1024 * 1024) return KILOBYTE_FORMAT.format(bytes / 1024);
  if (bytes < 1024 * 1024 * 1024) return MEGABYTE_FORMAT.format(bytes / (1024 * 1024));
  return GIGABYTE_FORMAT.format(bytes / (1024 * 1024 * 1024));
}

const SUGGESTIONS = [
  "chat__suggestion_merge_pdfs",
  "chat__suggestion_shrink_photo",
  "chat__suggestion_csv_json",
  "chat__suggestion_invoice",
  "chat__suggestion_qr_code",
] as const;

function suggestionText(key: (typeof SUGGESTIONS)[number]): string {
  switch (key) {
    case "chat__suggestion_merge_pdfs":
      return m.chat__suggestion_merge_pdfs();
    case "chat__suggestion_shrink_photo":
      return m.chat__suggestion_shrink_photo();
    case "chat__suggestion_csv_json":
      return m.chat__suggestion_csv_json();
    case "chat__suggestion_invoice":
      return m.chat__suggestion_invoice();
    case "chat__suggestion_qr_code":
      return m.chat__suggestion_qr_code();
  }
}

function filesFromDrop(data: DataTransfer): File[] {
  const files: File[] = [];
  for (const file of data.files) files.push(file);
  return files;
}

function filesFromStored(entries: readonly StoredFile[]): File[] {
  const files: File[] = [];
  for (const entry of entries) {
    files.push(new File([entry.blob], entry.name, { type: entry.type }));
  }
  return files;
}

function isFieldValue(value: JsonValue): value is FieldValue {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function fieldValuesFrom(options: Record<string, JsonValue>) {
  const entries: [string, FieldValue][] = [];
  for (const [key, value] of Object.entries(options)) {
    if (isFieldValue(value)) entries.push([key, value]);
  }
  return Object.fromEntries(entries);
}

function appendAssistantText(
  current: ChatEntry[],
  delta: string,
  assistantId: string,
): ChatEntry[] {
  const last = current.at(-1);
  if (last?.kind === "assistant") {
    return [...current.slice(0, -1), { ...last, text: last.text + delta }];
  }
  return [...current, { kind: "assistant", id: assistantId, text: delta }];
}

function finishTool(
  current: ChatEntry[],
  toolId: string,
  event: AgentToolFinishedEvent,
): ChatEntry[] {
  const next: ChatEntry[] = [];
  for (const entry of current) {
    if (entry.kind !== "tool" || entry.id !== toolId) {
      next.push(entry);
      continue;
    }
    const status: ToolEntryStatus = event.ok
      ? entry.name === "open_tool"
        ? "opened"
        : "done"
      : "error";
    const updated: ToolEntry = {
      ...entry,
      status,
      target: entry.target ?? event.target,
      fileIds: entry.fileIds ?? event.fileIds,
      summary: event.summary ?? entry.summary,
      error: event.ok ? undefined : (event.error ?? event.summary ?? m.chat__tool_failed()),
      outputs: event.outputs ?? entry.outputs,
    };
    next.push(updated);
  }
  return next;
}

function stopTool(current: ChatEntry[], toolId: string): ChatEntry[] {
  const next: ChatEntry[] = [];
  for (const entry of current) {
    if (entry.kind === "tool" && entry.id === toolId && entry.status === "running") {
      next.push({ ...entry, status: "stopped" });
      continue;
    }
    next.push(entry);
  }
  return next;
}

function progressTool(
  current: ChatEntry[],
  toolId: string,
  fraction: number,
  label?: string,
): ChatEntry[] {
  const next: ChatEntry[] = [];
  for (const entry of current) {
    if (entry.kind === "tool" && entry.id === toolId) {
      next.push({ ...entry, progress: fraction, progressLabel: label ?? entry.progressLabel });
      continue;
    }
    next.push(entry);
  }
  return next;
}

function runningToolTitle(entries: readonly ChatEntry[]): string {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry?.kind === "tool" && entry.status === "running") return entry.title;
  }
  return "";
}

function statusAnnouncement(status: ChatStatus, entries: readonly ChatEntry[]): string {
  switch (status) {
    case "streaming":
      return m.chat__status_thinking();
    case "running-tool": {
      const title = runningToolTitle(entries);
      return title.length > 0 ? m.chat__status_running_tool({ title }) : m.chat__status_thinking();
    }
    case "stopped":
      return m.chat__status_stopped();
    case "error":
      return m.chat__status_error();
    case "needs-key":
      return m.chat__status_needs_key();
    case "idle":
      return "";
  }
}

/** Asks for the passphrase of a key saved on this device; the key never leaves the browser. */
function UnlockForm(props: { onUnlocked: (key: string) => void; onUseAnother: () => void }) {
  const [passphrase, setPassphrase] = useState("");
  const [failed, setFailed] = useState(false);
  const [working, setWorking] = useState(false);
  async function unlock() {
    if (passphrase.length === 0 || working) return;
    setWorking(true);
    setFailed(false);
    let key: string | null = null;
    try {
      key = await keyStore.load(passphrase);
    } catch {
      key = null;
    }
    setWorking(false);
    if (key) props.onUnlocked(key);
    else setFailed(true);
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void unlock();
      }}
      className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-muted/50 p-3"
    >
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-[13px] font-medium text-foreground">
        {m.chat__unlock_label()}
        <input
          type="password"
          autoComplete="current-password"
          autoFocus
          value={passphrase}
          onChange={(event) => setPassphrase(event.target.value)}
          aria-invalid={failed}
          aria-describedby={failed ? "chat-unlock-error" : undefined}
          className="min-h-10 rounded-md border border-input bg-background px-3 text-[14px] font-normal"
        />
      </label>
      <Button type="submit" variant="primary" size="md" disabled={working}>
        {m.chat__unlock()}
      </Button>
      <Button variant="ghost" size="md" onClick={props.onUseAnother}>
        {m.chat__unlock_use_another()}
      </Button>
      {failed ? (
        <p id="chat-unlock-error" role="alert" className="w-full text-[13px] text-destructive">
          {m.chat__unlock_failed()}
        </p>
      ) : null}
    </form>
  );
}

function UserBubble({ entry }: { entry: UserEntry }) {
  return (
    <div className="max-w-[85%] self-end rounded-xl bg-muted px-3.5 py-2.5 text-[14.5px] leading-relaxed text-foreground">
      <p className="whitespace-pre-wrap break-words">{entry.text}</p>
      {entry.files.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {entry.files.map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${index}`}
              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1 text-[12.5px] text-foreground"
            >
              <Glyph className="size-3.5 shrink-0 text-muted-foreground" d={FILE_PATH} />
              <span className="truncate">
                {m.chat__file_size({ name: file.name, size: formatFileSize(file.size) })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * The lazy home chat: one conversation with streaming assistant text, tool step cards, the
 * composer, and the model/key settings sheet. Created only after the visitor interacts with
 * the prerendered composer shell.
 */
export default function ChatApp(props: ChatAppProps) {
  const headingId = useId();
  const textareaId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const historyRef = useRef<ChatMessage[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const currentToolIdRef = useRef<string | null>(null);
  const shelfRef = useRef<FileShelf | null>(null);
  const autoSendRef = useRef(props.initialAutoSend === true);

  const [shelf, setShelf] = useState<FileShelf | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [text, setText] = useState(props.initialText ?? "");
  const [pendingFiles, setPendingFiles] = useState<File[]>(() => [...(props.initialFiles ?? [])]);
  const [dragging, setDragging] = useState(false);
  const [settings, setSettings] = useState<AgentSettings>(() => loadSettings());
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(props.initialSettingsOpen === true);
  const [unlockOpen, setUnlockOpen] = useState(false);

  const busy = status === "streaming" || status === "running-tool";
  const hasContent = text.trim().length > 0 || pendingFiles.length > 0;
  const hasMessages = entries.length > 0;
  const preset = providerPreset(settings.provider);
  const providerLabel = preset?.label ?? settings.provider;
  const modelLabel = settings.model.length > 0 ? settings.model : m.chat__choose_model();

  async function openToolPage(
    found: ToolDescriptor,
    fileIds: readonly string[],
  ): Promise<string | null> {
    const activeShelf = shelfRef.current;
    if (!activeShelf) return m.chat__generic_error();
    const resolved = activeShelf.resolve(fileIds);
    if (resolved.problems.length > 0) return resolved.problems.join(" ");
    const files = filesFromStored(resolved.files);
    if (files.length > 0) {
      const { offerFiles } = await import("#/lib/file-entry");
      const { give } = await import("#/lib/file-inbox");
      offerFiles({ files, source: "chain" });
      give({ files, text: "" });
    }
    props.onOpenTool(found.slug);
    return null;
  }

  async function reopenTool(item: ToolEntry) {
    if (!item.target) return;
    const { findHostTool } = await import("#/agent/registry");
    const found = findHostTool(item.target.slug);
    if (!found) return;
    const problem = await openToolPage(found, item.fileIds ?? []);
    if (problem) {
      setErrorMessage(problem);
      setStatus("error");
    }
  }

  function handleOpenTool(item: ToolEntry) {
    void reopenTool(item);
  }

  function reportProgress(fraction: number, label?: string) {
    const toolId = currentToolIdRef.current;
    if (!toolId) return;
    setEntries((current) => progressTool(current, toolId, fraction, label));
  }

  async function runTool(request: RunToolRequest): Promise<RunToolResult> {
    const activeShelf = shelfRef.current;
    if (!activeShelf) return { ok: false, error: m.chat__generic_error() };
    const { findHostTool } = await import("#/agent/registry");
    const found = findHostTool(request.name);
    if (!found) return { ok: false, error: m.chat__unknown_tool({ name: request.name }) };
    if (request.action === "open") {
      const problem = await openToolPage(found, request.files);
      if (problem) return { ok: false, error: problem };
      return { opened: true };
    }
    const resolved = activeShelf.resolve(request.files);
    if (resolved.problems.length > 0) return { ok: false, error: resolved.problems.join(" ") };
    const { hasRunner, loadRunner } = await import("#/agent/runners");
    if (!hasRunner(found.slug)) return { ok: false, error: m.chat__no_runner() };
    let runner;
    try {
      runner = await loadRunner(found.slug);
    } catch {
      return { ok: false, error: m.chat__tool_failed() };
    }
    if (!runner) return { ok: false, error: m.chat__no_runner() };
    try {
      const result = await runner.run({
        values: fieldValuesFrom(request.options),
        files: resolved.files,
        signal: request.signal ?? NEVER_ABORT,
        onProgress: reportProgress,
      });
      const outputs: FileHandle[] = [];
      for (const output of result.outputs) {
        const file = new File([output.blob], output.name, {
          type: output.type.length > 0 ? output.type : output.blob.type,
        });
        outputs.push(activeShelf.add(file, "tool", found.slug));
      }
      return { ok: true, outputs, summary: result.summary };
    } catch (error) {
      const { isToolError } = await import("#/lib/errors");
      if (isToolError(error)) return { ok: false, error: error.message };
      throw error;
    }
  }

  function onAgentEvent(event: AgentUiEvent) {
    switch (event.type) {
      case "text_delta": {
        if (event.delta.length === 0) return;
        const assistantId = nextEntryId();
        setEntries((current) => appendAssistantText(current, event.delta, assistantId));
        setStatus("streaming");
        return;
      }
      case "tool_started": {
        const toolId = nextEntryId();
        currentToolIdRef.current = toolId;
        const entry: ToolEntry = {
          kind: "tool",
          id: toolId,
          name: event.name,
          title: event.title,
          argsSummary: event.argsSummary,
          status: "running",
          target: event.target,
          fileIds: event.fileIds,
        };
        setEntries((current) => [...current, entry]);
        setStatus("running-tool");
        return;
      }
      case "tool_finished": {
        const toolId = currentToolIdRef.current;
        currentToolIdRef.current = null;
        if (toolId) setEntries((current) => finishTool(current, toolId, event));
        setStatus((current) =>
          current === "stopped" || current === "error" ? current : "streaming",
        );
        return;
      }
      case "error":
        setErrorMessage(event.message);
        setStatus("error");
        return;
      case "done":
        if (event.reason === "aborted") {
          const toolId = currentToolIdRef.current;
          currentToolIdRef.current = null;
          if (toolId) setEntries((current) => stopTool(current, toolId));
          setStatus("stopped");
          return;
        }
        setStatus(event.reason === "complete" ? "idle" : "error");
        return;
    }
  }

  async function submitMessage() {
    if (busyRef.current) return;
    const trimmed = text.trim();
    const filesAtSend = pendingFiles;
    if (trimmed.length === 0 && filesAtSend.length === 0) return;
    busyRef.current = true;
    const currentPreset = providerPreset(settings.provider);
    if (!currentPreset) {
      busyRef.current = false;
      setErrorMessage(m.chat__provider_missing());
      setStatus("error");
      return;
    }

    let key = apiKey;
    if (currentPreset.needsKey && !key) {
      try {
        const stored = await keyStore.load();
        if (stored) {
          key = stored;
          setApiKey(stored);
        }
      } catch {
        key = null;
      }
    }
    if (currentPreset.needsKey && !key) {
      busyRef.current = false;
      setStatus("needs-key");
      if (await keyStore.hasDeviceKey()) setUnlockOpen(true);
      else setSettingsOpen(true);
      return;
    }

    let activeShelf = shelfRef.current;
    if (!activeShelf) {
      const filesModule = await import("#/agent/files");
      activeShelf = new filesModule.FileShelf();
      shelfRef.current = activeShelf;
      setShelf(activeShelf);
    }
    const userText = trimmed.length > 0 ? trimmed : m.chat__files_only_prompt();
    const filesForMessage: UserFileMeta[] = [];
    for (const file of filesAtSend) {
      filesForMessage.push({ name: file.name, size: file.size });
      activeShelf.add(file, "user");
    }
    const userEntry: UserEntry = {
      kind: "user",
      id: nextEntryId(),
      text: userText,
      files: filesForMessage,
    };
    setEntries((current) => [...current, userEntry]);
    setText("");
    setPendingFiles([]);
    setErrorMessage(null);
    setStatus("streaming");

    const controller = new AbortController();
    abortRef.current = controller;
    const historyBefore = historyRef.current;
    try {
      const { runAgent } = await import("#/agent/loop");
      const newMessages = await runAgent({
        client: {
          provider: settings.provider,
          apiKey: key ?? undefined,
          model: settings.model,
          baseUrl: settings.baseUrl.length > 0 ? settings.baseUrl : undefined,
        },
        userText,
        shelf: activeShelf,
        runTool,
        history: historyBefore,
        signal: controller.signal,
        onEvent: onAgentEvent,
      });
      historyRef.current = [...historyBefore, ...newMessages];
    } catch (error) {
      setErrorMessage(
        error instanceof Error && error.message.length > 0
          ? error.message
          : m.chat__generic_error(),
      );
      setStatus("error");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      busyRef.current = false;
    }
  }

  function stopRun() {
    abortRef.current?.abort();
    const toolId = currentToolIdRef.current;
    currentToolIdRef.current = null;
    if (toolId) setEntries((current) => stopTool(current, toolId));
    setStatus("stopped");
  }

  function addFiles(next: File[]) {
    if (next.length === 0) return;
    setPendingFiles((current) => [...current, ...next]);
  }

  function removePendingFile(index: number) {
    setPendingFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function requestAttach() {
    fileInputRef.current?.click();
  }

  function onFileInputChange() {
    const input = fileInputRef.current;
    if (!input) return;
    addFiles(Array.from(input.files ?? []));
    input.value = "";
  }

  function onTextKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    if (busy) return;
    event.preventDefault();
    void submitMessage();
  }

  function onDragOver(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
    setDragging(true);
  }

  function onDragLeave() {
    setDragging(false);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    const dropped = filesFromDrop(event.dataTransfer);
    setDragging(false);
    if (dropped.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    addFiles(dropped);
    textareaRef.current?.focus();
  }

  function chooseSuggestion(prompt: string) {
    setText(prompt);
    textareaRef.current?.focus();
  }

  function onSettingsSaved(nextSettings: AgentSettings, key: string | null) {
    setSettings(nextSettings);
    setApiKey(key);
    setStatus((current) => (current === "needs-key" ? "idle" : current));
  }

  function onSettingsClose() {
    setSettingsOpen(false);
    setStatus((current) => (current === "needs-key" ? "idle" : current));
  }

  function autoSendAttach(node: HTMLDivElement | null) {
    if (!node || !autoSendRef.current) return;
    autoSendRef.current = false;
    void submitMessage();
  }

  return (
    <div ref={autoSendAttach}>
      <div className="text-center">
        <h2 id={headingId} className="chat-heading">
          {m.chat__heading()}
        </h2>
        <p className="chat-lede">{m.chat__lede({ count: props.total })}</p>
      </div>

      {hasMessages ? (
        <div
          role="group"
          aria-label={m.chat__conversation()}
          className="mx-auto mt-5 flex w-full max-w-[760px] flex-col gap-3"
        >
          {entries.map((entry) => {
            if (entry.kind === "user") return <UserBubble key={entry.id} entry={entry} />;
            if (entry.kind === "assistant") {
              return (
                <p
                  key={entry.id}
                  className="max-w-full text-[14.5px] leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]"
                >
                  {entry.text}
                </p>
              );
            }
            if (!shelf) return null;
            return (
              <ToolStepCard key={entry.id} item={entry} shelf={shelf} onOpenTool={handleOpenTool} />
            );
          })}
        </div>
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {statusAnnouncement(status, entries)}
      </p>

      {errorMessage ? <ChatErrorNotice message={errorMessage} /> : null}
      {unlockOpen ? (
        <UnlockForm
          onUnlocked={(key) => {
            setApiKey(key);
            setUnlockOpen(false);
            setStatus("idle");
          }}
          onUseAnother={() => {
            setUnlockOpen(false);
            setSettingsOpen(true);
          }}
        />
      ) : null}

      <div className="mt-4">
        <div
          className={`chat-composer ${dragging ? "border-foreground" : ""}`}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          <label htmlFor={textareaId} className="sr-only">
            {m.chat__input_label()}
          </label>
          <textarea
            id={textareaId}
            ref={textareaRef}
            data-chat-input=""
            value={text}
            rows={hasMessages ? 1 : 2}
            autoFocus
            autoComplete="off"
            placeholder={hasMessages ? m.chat__placeholder_followup() : m.chat__placeholder()}
            className={
              hasMessages
                ? "chat-composer-input chat-composer-input-followup"
                : "chat-composer-input"
            }
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onTextKeyDown}
          />

          {pendingFiles.length > 0 ? (
            <ul aria-label={m.chat__attached_files()} className="flex flex-wrap gap-1.5 px-4 pt-2">
              {pendingFiles.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${index}`}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-muted px-2.5 py-1 text-[12.5px] text-foreground"
                >
                  <Glyph className="size-3.5 shrink-0 text-muted-foreground" d={FILE_PATH} />
                  <span className="truncate">
                    {m.chat__file_size({ name: file.name, size: formatFileSize(file.size) })}
                  </span>
                  <button
                    type="button"
                    aria-label={m.chat__remove_file({ name: file.name })}
                    onClick={() => removePendingFile(index)}
                    className="-mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    <Glyph className="size-3.5" d={CLOSE_PATH} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="chat-composer-bar">
            <button
              type="button"
              aria-label={m.chat__attach()}
              onClick={requestAttach}
              className="chat-icon-button"
            >
              <Glyph className="size-[18px]" d={PAPERCLIP_PATH} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={onFileInputChange}
            />

            <button
              type="button"
              aria-label={m.chat__model_settings_named({
                provider: providerLabel,
                model: modelLabel,
              })}
              onClick={() => setSettingsOpen(true)}
              className="chat-model-chip"
            >
              <span className="truncate">
                {m.chat__model_chip({ provider: providerLabel, model: modelLabel })}
              </span>
              <Glyph className="size-3.5 shrink-0" d={CHEVRON_PATH} />
            </button>

            {busy ? (
              <button
                type="button"
                aria-label={m.chat__stop()}
                title={m.chat__stop()}
                onClick={stopRun}
                className="chat-send-button"
              >
                <Glyph className="size-3.5" d={STOP_PATH} />
              </button>
            ) : (
              <button
                type="button"
                aria-label={m.chat__send()}
                title={m.chat__send()}
                disabled={!hasContent}
                onClick={() => void submitMessage()}
                className="chat-send-button"
              >
                <Glyph className="size-[18px]" d={UP_PATH} />
              </button>
            )}
          </div>
        </div>
      </div>

      {!hasMessages ? (
        <ul className="chat-suggestions">
          {SUGGESTIONS.map((key) => (
            <li key={key}>
              <button
                type="button"
                onClick={() => chooseSuggestion(suggestionText(key))}
                className="chat-chip"
              >
                {suggestionText(key)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="chat-privacy">{m.chat__privacy()}</p>

      {settingsOpen ? (
        <Suspense fallback={null}>
          <SettingsSheet
            initialSettings={settings}
            initialKey={apiKey}
            onSaved={onSettingsSaved}
            onKeyForgotten={() => setApiKey(null)}
            onClose={onSettingsClose}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
