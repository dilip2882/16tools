import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import {
  decryptKey,
  encryptKey,
  forgetKey,
  keyMode,
  keyStore,
  loadKey,
  loadSettings,
  LOCAL_SETTINGS_KEY,
  PBKDF2_ITERATIONS,
  saveKey,
  saveSettings,
  SESSION_KEY_STORAGE_KEY,
  type AgentSettings,
} from "./keys";

interface FakeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface FakeStorageBundle {
  storage: FakeStorage;
  data: Map<string, string>;
}

function fakeStorage(): FakeStorageBundle {
  const data = new Map<string, string>();
  const storage: FakeStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
  return { storage, data };
}

function settings(overrides: Partial<AgentSettings> = {}): AgentSettings {
  return {
    provider: "openai",
    model: "gpt-4.1-mini",
    baseUrl: "",
    mode: "memory",
    ...overrides,
  };
}

describe("key settings", () => {
  let local: FakeStorageBundle;
  let session: FakeStorageBundle;

  beforeEach(async () => {
    local = fakeStorage();
    session = fakeStorage();
    vi.stubGlobal("localStorage", local.storage);
    vi.stubGlobal("sessionStorage", session.storage);
    await forgetKey();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("saves non-secret settings under one localStorage key and restores them", () => {
    const saved = settings({ provider: "openrouter", model: "openrouter/free", mode: "session" });
    expect(saveSettings(saved)).toBe(true);
    expect(local.data.has(LOCAL_SETTINGS_KEY)).toBe(true);
    expect(loadSettings()).toEqual(saved);
    expect(keyMode()).toBe("session");
  });

  test("falls back to defaults for corrupt or invalid settings", () => {
    local.data.set(LOCAL_SETTINGS_KEY, "{not json");
    expect(loadSettings().provider).toBe("openrouter");
    expect(loadSettings().mode).toBe("memory");
    local.data.set(
      LOCAL_SETTINGS_KEY,
      JSON.stringify({ provider: "nope", model: 5, baseUrl: null, mode: "disk" }),
    );
    const loaded = loadSettings();
    expect(loaded.provider).toBe("openrouter");
    expect(loaded.model).toBe("openrouter/free");
    expect(loaded.baseUrl).toBe("");
    expect(loaded.mode).toBe("memory");
  });

  test("memory mode keeps the key in a module variable and forget clears it", async () => {
    saveSettings(settings({ mode: "memory" }));
    await keyStore.save("sk-memory-123");
    expect(await keyStore.load()).toBe("sk-memory-123");
    expect(local.data.get(LOCAL_SETTINGS_KEY)).not.toContain("sk-memory-123");
    expect(session.data.size).toBe(0);
    await keyStore.forget();
    expect(await loadKey()).toBeNull();
  });

  test("session mode stores the key in sessionStorage and forget removes it", async () => {
    saveSettings(settings({ mode: "session" }));
    await saveKey("sk-session-456");
    expect(session.data.get(SESSION_KEY_STORAGE_KEY)).toBe("sk-session-456");
    expect(await loadKey()).toBe("sk-session-456");
    local.data.delete(LOCAL_SETTINGS_KEY);
    expect(await loadKey()).toBeNull();
    local.data.set(LOCAL_SETTINGS_KEY, JSON.stringify(settings({ mode: "session" })));
    await forgetKey();
    expect(session.data.has(SESSION_KEY_STORAGE_KEY)).toBe(false);
    expect(await loadKey()).toBeNull();
  });

  test("switching to memory clears the session copy", async () => {
    saveSettings(settings({ mode: "session" }));
    await saveKey("sk-session-789");
    saveSettings(settings({ mode: "memory" }));
    await saveKey("sk-memory-000");
    expect(session.data.has(SESSION_KEY_STORAGE_KEY)).toBe(false);
    expect(await loadKey()).toBe("sk-memory-000");
  });

  test("device mode requires a passphrase before touching storage", async () => {
    saveSettings(settings({ mode: "device" }));
    await expect(saveKey("sk-device-1")).rejects.toThrow("passphrase");
  });

  test("rejects an empty key and clears all copies on forget", async () => {
    await expect(saveKey("   ")).rejects.toThrow("API key");
    saveSettings(settings({ mode: "session" }));
    await saveKey("sk-clear-1");
    await forgetKey();
    expect(await loadKey()).toBeNull();
    expect(session.data.size).toBe(0);
  });

  test("loadKey returns null without a passphrase in device mode", async () => {
    saveSettings(settings({ mode: "device" }));
    expect(await loadKey()).toBeNull();
  });
});

describe("encrypted device key record", () => {
  test("PBKDF2 uses 600,000 iterations", () => {
    expect(PBKDF2_ITERATIONS).toBe(600_000);
  });

  test("round-trips through AES-GCM and rejects a wrong passphrase", async () => {
    const record = await encryptKey("sk-secret-key", "correct horse battery staple");
    expect(record.version).toBe(1);
    expect(record.salt.length).toBeGreaterThan(0);
    expect(record.iv.length).toBeGreaterThan(0);
    expect(record.ciphertext).not.toContain("sk-secret-key");
    expect(await decryptKey(record, "correct horse battery staple")).toBe("sk-secret-key");
    expect(await decryptKey(record, "wrong passphrase")).toBeNull();
    expect(await decryptKey(record, "")).toBeNull();
  }, 30_000);
});
