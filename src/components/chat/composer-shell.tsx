import { useRouter } from "@tanstack/react-router";
import { useRef, useState, type ComponentType, type DragEvent, type KeyboardEvent } from "react";

import { m } from "#/i18n/messages";

import type { ChatAppProps } from "./chat-app";

export interface ComposerShellProps {
  total: number;
}

interface ShellHandoff {
  Component: ComponentType<ChatAppProps>;
  text: string;
  files: File[];
  action: "none" | "send" | "settings";
}

function onDragOver(event: DragEvent<HTMLDivElement>) {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = "copy";
}

/**
 * The prerendered home composer. Its markup works before any chat code loads; the first
 * focus, input, click or drop imports `chat-app`, then hands over the text and files.
 */
export function ComposerShell({ total }: ComposerShellProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadingRef = useRef(false);
  const loadedRef = useRef<ComponentType<ChatAppProps> | null>(null);
  const pickingRef = useRef(false);
  const textRef = useRef("");
  const filesRef = useRef<File[]>([]);
  const actionRef = useRef<"none" | "send" | "settings">("none");
  const [handoff, setHandoff] = useState<ShellHandoff | null>(null);

  const suggestions = [
    m.chat__suggestion_merge_pdfs(),
    m.chat__suggestion_shrink_photo(),
    m.chat__suggestion_csv_json(),
    m.chat__suggestion_invoice(),
    m.chat__suggestion_qr_code(),
  ];

  function swapIfReady() {
    const Component = loadedRef.current;
    if (!Component || pickingRef.current) return;
    setHandoff({
      Component,
      text: textRef.current,
      files: filesRef.current,
      action: actionRef.current,
    });
  }

  function beginLoad() {
    if (loadingRef.current) return;
    loadingRef.current = true;
    void import("./chat-app").then(
      (module) => {
        loadedRef.current = module.default;
        swapIfReady();
      },
      () => {
        loadingRef.current = false;
      },
    );
  }

  function activate() {
    pickingRef.current = false;
    if (loadedRef.current) {
      swapIfReady();
      return;
    }
    beginLoad();
  }

  function openTool(slug: string) {
    void router.navigate({
      to: "/{-$locale}/tools/$slug/",
      params: (previous: Record<string, string | undefined>) => ({ ...previous, slug }),
    });
  }

  function addFiles(next: File[]) {
    if (next.length > 0) filesRef.current = [...filesRef.current, ...next];
  }

  function send() {
    const hasContent = textRef.current.trim().length > 0 || filesRef.current.length > 0;
    if (hasContent) actionRef.current = "send";
    activate();
  }

  function attach() {
    pickingRef.current = true;
    beginLoad();
    fileInputRef.current?.click();
  }

  function chooseSuggestion(prompt: string) {
    textRef.current = prompt;
    activate();
  }

  function onFileInputChange() {
    const input = fileInputRef.current;
    if (!input) return;
    addFiles(Array.from(input.files ?? []));
    input.value = "";
    activate();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    const dropped = Array.from(event.dataTransfer.files);
    if (dropped.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    addFiles(dropped);
    activate();
  }

  if (handoff !== null) {
    const ActiveChatApp = handoff.Component;
    return (
      <ActiveChatApp
        total={total}
        initialText={handoff.text}
        initialFiles={handoff.files}
        initialSettingsOpen={handoff.action === "settings"}
        initialAutoSend={handoff.action === "send"}
        onOpenTool={openTool}
      />
    );
  }

  return (
    <div>
      <h2 className="chat-heading">{m.chat__heading()}</h2>
      <p className="chat-lede">{m.chat__lede({ count: total })}</p>

      <div className="mt-5">
        <div className="chat-composer" onDragOver={onDragOver} onDrop={onDrop}>
          <textarea
            data-chat-input=""
            aria-label={m.chat__input_label()}
            rows={2}
            autoComplete="off"
            placeholder={m.chat__placeholder()}
            className="chat-composer-input"
            onChange={(event) => {
              textRef.current = event.target.value;
              activate();
            }}
            onFocus={activate}
            onKeyDown={onKeyDown}
          />

          <div className="chat-composer-bar">
            <button
              type="button"
              aria-label={m.chat__attach()}
              onClick={attach}
              className="chat-icon-button"
            >
              <span className="chat-glyph chat-glyph-attach" />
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
              onClick={() => {
                actionRef.current = "settings";
                activate();
              }}
              className="chat-model-chip"
            >
              <span>{m.chat__model_chip_default()}</span>
              <span className="chat-glyph chat-glyph-chevron" />
            </button>

            <button
              type="button"
              aria-label={m.chat__send()}
              onClick={send}
              className="chat-send-button"
            >
              <span className="chat-glyph chat-glyph-up" />
            </button>
          </div>
        </div>
      </div>

      <ul className="chat-suggestions">
        {suggestions.map((suggestion) => (
          <li key={suggestion}>
            <button
              type="button"
              onClick={() => chooseSuggestion(suggestion)}
              className="chat-chip"
            >
              {suggestion}
            </button>
          </li>
        ))}
      </ul>

      <p className="chat-privacy">{m.chat__privacy()}</p>
    </div>
  );
}
