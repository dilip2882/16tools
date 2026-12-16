import { Eye, EyeOff, X } from "lucide-react";
import { useId, useRef, useState } from "react";

import type { ChatMessage } from "#/agent/chat-client";
import { streamChat } from "#/agent/chat-client";
import { keyStore, saveSettings, type AgentSettings, type KeyMode } from "#/agent/keys";
import {
  normalizeBaseUrl,
  PROVIDERS,
  providerPreset,
  type ProviderId,
  type ProviderPreset,
} from "#/agent/providers";
import { m } from "#/i18n/messages";
import { Button } from "#/ui/Button";
import { Notice } from "#/ui/feedback";

export interface SettingsSheetProps {
  initialSettings: AgentSettings;
  initialKey: string | null;
  onSaved: (settings: AgentSettings, key: string | null) => void;
  onKeyForgotten: () => void;
  onClose: () => void;
}

interface FormNotice {
  tone: "ok" | "neutral";
  text: string;
}

type TestState = "idle" | "testing" | "ok" | "error";

const TEST_MESSAGES: readonly ChatMessage[] = [
  { role: "user", content: "Reply with the single word OK." },
];

const INPUT =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground sm:text-sm max-sm:h-11 pointer-coarse:h-11";
const FIELD_LABEL = "text-[13px] font-medium text-foreground";

function knownPreset(id: ProviderId): ProviderPreset {
  const preset = providerPreset(id);
  if (!preset) throw new Error(`Unknown provider "${id}".`);
  return preset;
}

function showsBaseUrl(preset: ProviderPreset): boolean {
  return preset.id === "custom" || preset.id === "ollama" || preset.id === "lmstudio";
}

function initialBaseUrl(settings: AgentSettings, preset: ProviderPreset): string {
  if (settings.baseUrl.length > 0) return settings.baseUrl;
  return showsBaseUrl(preset) ? preset.baseUrl : "";
}

/**
 * Provider, key and model settings in a native modal dialog. Opened from the composer's model
 * chip and whenever a send needs a key; nothing is stored until Save is pressed.
 */
export default function SettingsSheet(props: SettingsSheetProps) {
  const headingId = useId();
  const providerName = useId();
  const storageName = useId();
  const baseId = useId();
  const keyId = useId();
  const modelId = useId();
  const modelListId = useId();
  const passphraseId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const finishedRef = useRef(false);
  const testAbortRef = useRef<AbortController | null>(null);

  const initialPreset = knownPreset(props.initialSettings.provider);
  const [provider, setProvider] = useState<ProviderId>(props.initialSettings.provider);
  const [model, setModel] = useState(
    props.initialSettings.model.length > 0
      ? props.initialSettings.model
      : initialPreset.defaultModel,
  );
  const [baseUrl, setBaseUrl] = useState(() =>
    initialBaseUrl(props.initialSettings, initialPreset),
  );
  const [mode, setMode] = useState<KeyMode>(props.initialSettings.mode);
  const [apiKey, setApiKey] = useState(props.initialKey ?? "");
  const [showKey, setShowKey] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const [testState, setTestState] = useState<TestState>("idle");
  const [testMessage, setTestMessage] = useState<string | null>(null);

  const preset = knownPreset(provider);
  const showBase = showsBaseUrl(preset);

  function attachDialog(node: HTMLDialogElement | null) {
    dialogRef.current = node;
    if (!node || node.open) return;
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    node.showModal();
  }

  function restoreFocus() {
    const opener = openerRef.current;
    if (opener?.isConnected) {
      opener.focus();
      return;
    }
    const input = document.querySelector("[data-chat-input]");
    if (input instanceof HTMLElement) input.focus();
  }

  function finish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    testAbortRef.current?.abort();
    restoreFocus();
    props.onClose();
  }

  function chooseProvider(next: ProviderPreset) {
    if (!next.available) return;
    setProvider(next.id);
    setModel(next.defaultModel);
    setBaseUrl(showsBaseUrl(next) ? next.baseUrl : "");
    setFormError(null);
    setNotice(null);
    setTestState("idle");
    setTestMessage(null);
  }

  function resolveBase(): { url: string } | { error: string } {
    if (!showBase) return { url: "" };
    const input = baseUrl.trim().length > 0 ? baseUrl.trim() : preset.baseUrl;
    const checked = normalizeBaseUrl(input);
    if (!checked.ok) return { error: m.chat__base_url_invalid() };
    return { url: checked.url };
  }

  function resolveModel(): { model: string } | { error: string } {
    const trimmed = model.trim();
    if (trimmed.length === 0) return { error: m.chat__enter_model() };
    return { model: trimmed };
  }

  async function loadExistingKey(): Promise<string | null> {
    return await keyStore.load(passphrase.length > 0 ? passphrase : undefined);
  }

  async function save() {
    setFormError(null);
    setNotice(null);
    const base = resolveBase();
    if ("error" in base) {
      setFormError(base.error);
      return;
    }
    const checkedModel = resolveModel();
    if ("error" in checkedModel) {
      setFormError(checkedModel.error);
      return;
    }

    const typed = apiKey.trim();
    let keyToStore: string | null = null;
    if (typed.length > 0) {
      keyToStore = typed;
    } else {
      const existing = await loadExistingKey();
      if (existing === null) {
        if (preset.needsKey) {
          if (mode === "device") {
            setFormError(
              passphrase.length === 0 ? m.chat__passphrase_required() : m.chat__passphrase_wrong(),
            );
            return;
          }
          setFormError(m.chat__enter_key());
          return;
        }
      } else {
        keyToStore = existing;
      }
    }

    if (keyToStore !== null && mode === "device" && passphrase.length === 0) {
      setFormError(m.chat__passphrase_required());
      return;
    }

    const nextSettings: AgentSettings = {
      provider,
      model: checkedModel.model,
      baseUrl: base.url,
      mode,
    };
    if (!saveSettings(nextSettings)) {
      setFormError(m.chat__settings_save_failed());
      return;
    }
    if (keyToStore !== null) {
      try {
        await keyStore.save(keyToStore, passphrase.length > 0 ? passphrase : undefined);
      } catch {
        setFormError(m.chat__key_save_failed());
        return;
      }
    }
    props.onSaved(nextSettings, keyToStore);
    dialogRef.current?.close();
  }

  async function testConnection() {
    setFormError(null);
    setNotice(null);
    const base = resolveBase();
    if ("error" in base) {
      setFormError(base.error);
      return;
    }
    const checkedModel = resolveModel();
    if ("error" in checkedModel) {
      setFormError(checkedModel.error);
      return;
    }

    let key = apiKey.trim();
    if (key.length === 0) {
      const existing = await loadExistingKey();
      if (existing !== null) key = existing;
      else if (preset.needsKey) {
        setFormError(
          passphrase.length > 0 && mode === "device"
            ? m.chat__passphrase_wrong()
            : m.chat__enter_key(),
        );
        return;
      }
    }

    const controller = new AbortController();
    testAbortRef.current = controller;
    setTestState("testing");
    setTestMessage(null);
    let ok = false;
    let failure = "";
    try {
      for await (const event of streamChat({
        provider,
        apiKey: key.length > 0 ? key : undefined,
        model: checkedModel.model,
        baseUrl: base.url.length > 0 ? base.url : undefined,
        messages: TEST_MESSAGES,
        signal: controller.signal,
      })) {
        if (event.type === "error") {
          failure = event.message;
          break;
        }
        if (event.type === "text") {
          ok = true;
          controller.abort();
          break;
        }
        if (event.type === "finish") {
          ok = true;
          break;
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        failure =
          error instanceof Error && error.message.length > 0
            ? error.message
            : m.chat__test_failed();
      }
    }
    if (testAbortRef.current === controller) testAbortRef.current = null;
    if (controller.signal.aborted && !ok) return;
    setTestState(ok ? "ok" : "error");
    setTestMessage(ok ? null : failure.length > 0 ? failure : m.chat__test_failed());
  }

  async function forget() {
    setFormError(null);
    try {
      await keyStore.forget();
    } catch {
      setFormError(m.chat__key_save_failed());
      return;
    }
    setApiKey("");
    setPassphrase("");
    setTestState("idle");
    setTestMessage(null);
    setNotice({ tone: "neutral", text: m.chat__key_forgotten() });
    props.onKeyForgotten();
  }

  return (
    <dialog
      ref={attachDialog}
      data-chat-settings=""
      aria-labelledby={headingId}
      onClose={finish}
      className="m-auto max-h-[min(44rem,calc(100dvh-4rem))] w-[min(44rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-background p-0 text-foreground shadow-xl open:flex open:flex-col"
    >
      <header className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
        <h2
          id={headingId}
          className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground sm:text-[16px]"
        >
          {m.chat__settings_title()}
        </h2>
        <button
          type="button"
          aria-label={m.chat__settings_close()}
          onClick={() => dialogRef.current?.close()}
          className="-mr-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
        <fieldset>
          <legend className={FIELD_LABEL}>{m.chat__provider_label()}</legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PROVIDERS.map((item) => (
              <label
                key={item.id}
                className="relative flex cursor-pointer flex-col gap-0.5 rounded-[10px] border border-border bg-background px-3 py-2.5 text-[14px] hover:border-input has-checked:border-foreground has-checked:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-50"
              >
                <input
                  type="radio"
                  name={providerName}
                  value={item.id}
                  checked={provider === item.id}
                  disabled={!item.available}
                  onChange={() => chooseProvider(item)}
                  className="sr-only"
                />
                <span className="font-medium text-foreground">{item.label}</span>
                {item.note ? (
                  <span className="text-[12px] leading-snug text-muted-foreground">
                    {item.note}
                  </span>
                ) : null}
                {!item.available ? (
                  <span className="text-[12px] leading-snug text-danger">
                    {m.chat__provider_unavailable()}
                  </span>
                ) : null}
              </label>
            ))}
          </div>
        </fieldset>

        {showBase ? (
          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor={baseId} className={FIELD_LABEL}>
              {m.chat__base_url_label()}
            </label>
            <input
              id={baseId}
              type="text"
              inputMode="url"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              aria-describedby={`${baseId}-hint`}
              className={`${INPUT} font-mono`}
            />
            <p id={`${baseId}-hint`} className="text-xs text-muted-foreground">
              {m.chat__base_url_hint()}
            </p>
          </div>
        ) : null}

        <div className="mt-4 flex flex-col gap-1.5">
          <label htmlFor={keyId} className={FIELD_LABEL}>
            {m.chat__api_key_label()}
          </label>
          <div className="relative">
            <input
              id={keyId}
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={m.chat__api_key_placeholder()}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              aria-describedby={preset.needsKey ? `${keyId}-hint` : undefined}
              className={`${INPUT} pr-11`}
            />
            <button
              type="button"
              aria-label={showKey ? m.chat__hide_key() : m.chat__show_key()}
              title={showKey ? m.chat__hide_key() : m.chat__show_key()}
              onClick={() => setShowKey((current) => !current)}
              className="absolute inset-y-0 right-1 my-auto inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {showKey ? (
                <EyeOff aria-hidden="true" className="size-4" />
              ) : (
                <Eye aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
          {preset.needsKey ? (
            <p id={`${keyId}-hint`} className="text-xs text-muted-foreground">
              {m.chat__api_key_example({ hint: preset.keyHint })}
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex flex-col gap-1.5">
          <label htmlFor={modelId} className={FIELD_LABEL}>
            {m.chat__model_label()}
          </label>
          <input
            id={modelId}
            type="text"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            list={preset.models.length > 0 ? modelListId : undefined}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            aria-describedby={`${modelId}-hint`}
            className={`${INPUT} font-mono`}
          />
          {preset.models.length > 0 ? (
            <datalist id={modelListId}>
              {preset.models.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </datalist>
          ) : null}
          <p id={`${modelId}-hint`} className="text-xs text-muted-foreground">
            {m.chat__model_hint()}
          </p>
        </div>

        <fieldset className="mt-4">
          <legend className={FIELD_LABEL}>{m.chat__storage_label()}</legend>
          <div className="mt-2 flex flex-col gap-2">
            <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5 gap-y-0.5 rounded-lg border border-border px-3 py-2 hover:border-input has-checked:border-foreground has-checked:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
              <input
                type="radio"
                name={storageName}
                value="memory"
                checked={mode === "memory"}
                onChange={() => setMode("memory")}
                className="mt-1 size-4 accent-foreground"
              />
              <span className="text-[14px] font-medium text-foreground">
                {m.chat__storage_memory()}
              </span>
              <span className="col-start-2 text-[12px] text-muted-foreground">
                {m.chat__storage_memory_hint()}
              </span>
            </label>
            <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5 gap-y-0.5 rounded-lg border border-border px-3 py-2 hover:border-input has-checked:border-foreground has-checked:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
              <input
                type="radio"
                name={storageName}
                value="session"
                checked={mode === "session"}
                onChange={() => setMode("session")}
                className="mt-1 size-4 accent-foreground"
              />
              <span className="text-[14px] font-medium text-foreground">
                {m.chat__storage_session()}
              </span>
              <span className="col-start-2 text-[12px] text-muted-foreground">
                {m.chat__storage_session_hint()}
              </span>
            </label>
            <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5 gap-y-0.5 rounded-lg border border-border px-3 py-2 hover:border-input has-checked:border-foreground has-checked:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
              <input
                type="radio"
                name={storageName}
                value="device"
                checked={mode === "device"}
                onChange={() => setMode("device")}
                className="mt-1 size-4 accent-foreground"
              />
              <span className="text-[14px] font-medium text-foreground">
                {m.chat__storage_device()}
              </span>
              <span className="col-start-2 text-[12px] text-muted-foreground">
                {m.chat__storage_device_hint()}
              </span>
            </label>
          </div>
        </fieldset>

        {mode === "device" ? (
          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor={passphraseId} className={FIELD_LABEL}>
              {m.chat__passphrase_label()}
            </label>
            <input
              id={passphraseId}
              type="password"
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
              placeholder={m.chat__passphrase_placeholder()}
              autoComplete="off"
              aria-describedby={`${passphraseId}-hint`}
              className={INPUT}
            />
            <p id={`${passphraseId}-hint`} className="text-xs text-muted-foreground">
              {m.chat__passphrase_hint()}
            </p>
          </div>
        ) : null}

        {formError ? (
          <Notice tone="danger" role="alert" className="mt-4">
            {formError}
          </Notice>
        ) : null}
        {notice ? (
          <Notice tone={notice.tone} role="status" className="mt-4">
            {notice.text}
          </Notice>
        ) : null}
        {testState === "ok" ? (
          <Notice tone="ok" role="status" className="mt-4">
            {m.chat__test_ok()}
          </Notice>
        ) : null}
        {testState === "error" ? (
          <Notice tone="danger" role="alert" className="mt-4">
            {testMessage ?? m.chat__test_failed()}
          </Notice>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-border bg-muted px-4 py-3 sm:px-5">
        <Button
          variant="danger"
          size="sm"
          disabled={testState === "testing"}
          onClick={() => void forget()}
        >
          {m.chat__forget_key()}
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={testState === "testing"}
            onClick={() => void testConnection()}
          >
            {testState === "testing" ? m.chat__testing() : m.chat__test()}
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={testState === "testing"}
            onClick={() => void save()}
          >
            {m.chat__save()}
          </Button>
        </div>
      </footer>
    </dialog>
  );
}
