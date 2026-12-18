import { X } from "lucide-react";
import { Suspense, lazy, useRef, useState } from "react";
import { DEFAULT_IMAGE_MODEL, requestImageEdit } from "#/agent/image-edit";
import type { AgentSettings } from "#/agent/keys";
import { decodeBitmap } from "#/engines/image-canvas";
import { dataUrlToBlob } from "#/lib/files";
import {
  Button,
  IconButton,
  Notice,
  Segmented,
  Spinner,
  TextArea,
  TextInput,
  useUnmount,
} from "#/ui";
import type { AiEditOutcome } from "./commands";
import { blobToDataUrl, exportAiPreview, registerLayerImage } from "./draw";
import type { ImageLayer, PhotoDoc } from "./logic";
import { s } from "./strings";

const SettingsSheet = lazy(() => import("#/components/chat/settings-sheet"));

type KeyState = "checking" | "ready" | "locked" | "missing" | "wrong-provider";
type SourceChoice = "flattened" | "selected";
type RunPhase = "idle" | "preparing" | "sending";

export interface AiEditDialogProps {
  photo: { id: number; bitmap: ImageBitmap; name: string };
  doc: PhotoDoc;
  selectedImageLayer: ImageLayer | null;
  onApply: (result: AiEditOutcome) => void;
  onClose: () => void;
}

export default function AiEditDialog(props: AiEditDialogProps) {
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState(DEFAULT_IMAGE_MODEL);
  const [source, setSource] = useState<SourceChoice>("flattened");
  const [keyState, setKeyState] = useState<KeyState>("checking");
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<RunPhase>("idle");
  const [error, setError] = useState<string | null>(null);

  const keyRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const startedRef = useRef(false);

  useUnmount(() => {
    abortRef.current?.abort();
  });

  async function refreshKey(): Promise<void> {
    setKeyState("checking");
    setUnlockError(null);
    try {
      const { keyStore, loadSettings } = await import("#/agent/keys");
      const current = loadSettings();
      setSettings(current);
      if (current.provider !== "openrouter") {
        keyRef.current = null;
        setKeyState("wrong-provider");
        return;
      }
      const stored = await keyStore.load();
      if (stored) {
        keyRef.current = stored;
        setKeyState("ready");
        return;
      }
      if (await keyStore.hasDeviceKey()) {
        keyRef.current = null;
        setKeyState("locked");
        return;
      }
    } catch {
      // Device storage can be unavailable; fall through to the missing-key prompt.
    }
    keyRef.current = null;
    setKeyState("missing");
  }

  const [attachDialog] = useState(() => {
    return (node: HTMLDivElement | null) => {
      if (!node) {
        abortRef.current?.abort();
        return;
      }
      if (startedRef.current) return;
      startedRef.current = true;
      void refreshKey();
    };
  });

  async function unlock(): Promise<void> {
    if (passphrase.length === 0 || unlocking) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      const { keyStore } = await import("#/agent/keys");
      const stored = await keyStore.load(passphrase);
      if (stored) {
        keyRef.current = stored;
        setPassphrase("");
        setKeyState("ready");
      } else {
        setUnlockError(s.aiUnlockFailed);
      }
    } catch {
      setUnlockError(s.aiUnlockFailed);
    } finally {
      setUnlocking(false);
    }
  }

  function close(): void {
    abortRef.current?.abort();
    props.onClose();
  }

  function cancel(): void {
    if (!busy) {
      close();
      return;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setPhase("idle");
    setError(null);
  }

  async function run(): Promise<void> {
    const apiKey = keyRef.current;
    if (!apiKey || busy) return;
    const trimmedPrompt = prompt.trim();
    if (trimmedPrompt.length === 0) {
      setError(s.aiErrorEmptyPrompt);
      return;
    }
    const chosenModel = model.trim().length > 0 ? model.trim() : DEFAULT_IMAGE_MODEL;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    setPhase("preparing");
    try {
      let imageDataUrl: string;
      if (source === "selected" && props.selectedImageLayer) {
        imageDataUrl = props.selectedImageLayer.src;
      } else {
        const preview = await exportAiPreview(props.photo.bitmap, props.doc);
        imageDataUrl = await blobToDataUrl(preview.blob);
      }
      if (controller.signal.aborted) return;
      setPhase("sending");
      const result = await requestImageEdit({
        apiKey,
        prompt: trimmedPrompt,
        model: chosenModel,
        imageDataUrl,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const bitmap = await decodeBitmap(dataUrlToBlob(result.imageDataUrl), {
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      registerLayerImage(result.imageDataUrl, bitmap);
      props.onApply({
        dataUrl: result.imageDataUrl,
        width: bitmap.width,
        height: bitmap.height,
        prompt: trimmedPrompt,
        model: chosenModel,
      });
    } catch (error_) {
      if (controller.signal.aborted) return;
      setError(
        error_ instanceof Error && error_.message.length > 0 ? error_.message : s.aiEditFailed,
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (!controller.signal.aborted) {
        setBusy(false);
        setPhase("idle");
      }
    }
  }

  function onSettingsSaved(next: AgentSettings, key: string | null): void {
    setSettings(next);
    setSettingsOpen(false);
    if (next.provider === "openrouter" && key) {
      keyRef.current = key;
      setKeyState("ready");
    } else {
      void refreshKey();
    }
  }

  function onKeyForgotten(): void {
    keyRef.current = null;
    void refreshKey();
  }

  function openSettings(): void {
    setSettingsOpen(true);
  }

  const sourceHint =
    source === "flattened"
      ? s.aiSourceFlattenedHint
      : props.selectedImageLayer
        ? s.aiSourceSelectedHint
        : s.aiSelectLayerHint;
  const statusText = phase === "preparing" ? s.aiPreparing : s.aiRunning;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/40 p-3">
      <div
        ref={attachDialog}
        role="dialog"
        aria-modal="true"
        aria-label={s.aiEditTitle}
        className="flex max-h-[calc(100%-1.5rem)] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-lg border border-line bg-surface p-4 shadow-lift"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">{s.aiEditTitle}</h2>
          <IconButton
            label={s.close}
            icon={<X aria-hidden="true" />}
            onClick={close}
          />
        </div>

        {keyState === "checking" ? (
          <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
            <Spinner />
            {s.aiCheckingKey}
          </p>
        ) : null}

        {keyState === "missing" ? (
          <Notice tone="warn" title={s.aiKeyMissingTitle} role="status">
            <p>{s.aiKeyMissing}</p>
            <div className="mt-2">
              <Button size="sm" onClick={openSettings}>
                {s.aiOpenSettings}
              </Button>
            </div>
          </Notice>
        ) : null}

        {keyState === "wrong-provider" ? (
          <Notice tone="warn" title={s.aiEditTitle} role="status">
            <p>{s.aiWrongProvider}</p>
            <div className="mt-2">
              <Button size="sm" onClick={openSettings}>
                {s.aiOpenSettings}
              </Button>
            </div>
          </Notice>
        ) : null}

        {keyState === "locked" ? (
          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void unlock();
            }}
          >
            <p className="text-sm font-medium text-ink">{s.aiLockedTitle}</p>
            <p className="text-xs text-ink-faint">{s.aiLockedHint}</p>
            <TextInput
              label={s.aiPassphraseLabel}
              type="password"
              value={passphrase}
              onChange={setPassphrase}
              autoComplete="current-password"
            />
            <Button type="submit" variant="primary" size="sm" disabled={unlocking}>
              {s.aiUnlock}
            </Button>
            {unlockError ? (
              <Notice tone="danger" role="alert">
                {unlockError}
              </Notice>
            ) : null}
          </form>
        ) : null}

        {keyState === "ready" ? (
          <>
            <Notice tone="info">{s.aiPrivacyNotice}</Notice>
            {error ? (
              <Notice tone="danger" role="alert">
                {error}
              </Notice>
            ) : null}
            <TextArea
              label={s.aiPromptLabel}
              value={prompt}
              onChange={setPrompt}
              placeholder={s.aiPromptPlaceholder}
              rows={3}
              mono={false}
              disabled={busy}
            />
            <TextInput
              label={s.aiModelLabel}
              value={model}
              onChange={setModel}
              hint={s.aiModelHint}
              mono
              disabled={busy}
            />
            <Segmented
              label={s.aiSourceLabel}
              value={source}
              onChange={setSource}
              options={[
                { value: "flattened", label: s.aiSourceFlattened },
                {
                  value: "selected",
                  label: s.aiSourceSelected,
                  disabled: props.selectedImageLayer === null,
                },
              ]}
              hint={sourceHint}
            />
            {busy ? (
              <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
                <Spinner />
                {statusText}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={cancel}>
                {s.aiCancel}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={busy || prompt.trim().length === 0}
                onClick={() => void run()}
              >
                {busy ? statusText : s.aiRun}
              </Button>
            </div>
          </>
        ) : null}

        {keyState !== "ready" && keyState !== "checking" ? (
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={close}>
              {s.aiCancel}
            </Button>
          </div>
        ) : null}

        {settingsOpen && settings ? (
          <Suspense fallback={null}>
            <SettingsSheet
              initialSettings={settings}
              initialKey={null}
              onSaved={onSettingsSaved}
              onKeyForgotten={onKeyForgotten}
              onClose={() => setSettingsOpen(false)}
            />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
