import { isString } from "@/lib/guards";
import type { JsonValue } from "@/lib/json-value";

import { isJsonRecord, parseJson } from "./json";
import { DEFAULT_PROVIDER, isProviderId, providerPreset, type ProviderId } from "./providers";

export type KeyMode = "memory" | "session" | "device";

export interface AgentSettings {
  provider: ProviderId;
  model: string;
  baseUrl: string;
  mode: KeyMode;
}

export interface EncryptedKeyRecord {
  version: 1;
  salt: string;
  iv: string;
  ciphertext: string;
}

export const LOCAL_SETTINGS_KEY = "toolbox.agent.settings";
export const SESSION_KEY_STORAGE_KEY = "toolbox.agent.key";
export const PBKDF2_ITERATIONS = 600_000;

const DB_NAME = "toolbox-agent";
const STORE_NAME = "keys";
const RECORD_KEY = "api-key";
const FALLBACK_SETTINGS: AgentSettings = {
  provider: DEFAULT_PROVIDER,
  model: providerPreset(DEFAULT_PROVIDER)?.defaultModel ?? "",
  baseUrl: "",
  mode: "memory",
};

let memorySettings: AgentSettings = FALLBACK_SETTINGS;
let memoryKey: string | null = null;

export function isKeyMode(value: string): value is KeyMode {
  return value === "memory" || value === "session" || value === "device";
}

function localStore(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function parseSettings(raw: string): AgentSettings {
  const parsed = parseJson(raw);
  if (!isJsonRecord(parsed)) return FALLBACK_SETTINGS;
  const rawProvider = parsed.provider;
  const provider =
    isString(rawProvider) && isProviderId(rawProvider) ? rawProvider : DEFAULT_PROVIDER;
  const fallbackModel = providerPreset(provider)?.defaultModel ?? "";
  const rawModel = parsed.model;
  const model = isString(rawModel) ? rawModel : fallbackModel;
  const rawBase = parsed.baseUrl;
  const baseUrl = isString(rawBase) ? rawBase : "";
  const rawMode = parsed.mode;
  const mode = isString(rawMode) && isKeyMode(rawMode) ? rawMode : "memory";
  return { provider, model, baseUrl, mode };
}

export function loadSettings(): AgentSettings {
  const store = localStore();
  if (!store) return memorySettings;
  try {
    const raw = store.getItem(LOCAL_SETTINGS_KEY);
    return raw === null ? FALLBACK_SETTINGS : parseSettings(raw);
  } catch {
    return memorySettings;
  }
}

/** Saves non-secret settings (provider, model, base URL, key mode) under one localStorage key. */
export function saveSettings(settings: AgentSettings): boolean {
  memorySettings = settings;
  const store = localStore();
  if (!store) return false;
  try {
    store.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings) ?? "null");
    return true;
  } catch {
    return false;
  }
}

export function keyMode(): KeyMode {
  return loadSettings().mode;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function webCrypto(): Crypto {
  const api = globalThis.crypto;
  if (!api || !api.subtle) throw new Error("This browser does not support WebCrypto.");
  return api;
}

async function deriveEncryptionKey(
  api: Crypto,
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const material = await api.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return api.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Encrypts a key with AES-GCM using a PBKDF2-SHA256 key derived from the passphrase. */
export async function encryptKey(apiKey: string, passphrase: string): Promise<EncryptedKeyRecord> {
  if (passphrase.length === 0) throw new Error("Enter a passphrase.");
  const api = webCrypto();
  const salt = api.getRandomValues(new Uint8Array(16));
  const iv = api.getRandomValues(new Uint8Array(12));
  const key = await deriveEncryptionKey(api, passphrase, salt);
  const encrypted = await api.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(apiKey),
  );
  return {
    version: 1,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };
}

/** Decrypts a stored key; null for a wrong passphrase or damaged record. */
export async function decryptKey(
  record: EncryptedKeyRecord,
  passphrase: string,
): Promise<string | null> {
  if (passphrase.length === 0) return null;
  try {
    const api = webCrypto();
    const salt = base64ToBytes(record.salt);
    const iv = base64ToBytes(record.iv);
    const ciphertext = base64ToBytes(record.ciphertext);
    const key = await deriveEncryptionKey(api, passphrase, salt);
    const decrypted = await api.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}

function readStoredRecord(value: JsonValue | null): EncryptedKeyRecord | null {
  if (!isJsonRecord(value)) return null;
  const version = value.version;
  const salt = value.salt;
  const iv = value.iv;
  const ciphertext = value.ciphertext;
  if (version !== 1 || !isString(salt) || !isString(iv) || !isString(ciphertext)) return null;
  return { version: 1, salt, iv, ciphertext };
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open device storage."));
  });
}

async function readDeviceRecord(): Promise<EncryptedKeyRecord | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    return await new Promise<EncryptedKeyRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).get(RECORD_KEY);
      request.onsuccess = () => resolve(readStoredRecord(request.result));
      request.onerror = () => reject(request.error ?? new Error("Could not read device storage."));
    });
  } finally {
    db.close();
  }
}

async function writeDeviceRecord(record: EncryptedKeyRecord): Promise<void> {
  const db = await openDb();
  if (!db) throw new Error("This browser does not allow storing a key on this device.");
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not save the key on this device."));
      tx.onabort = () => reject(tx.error ?? new Error("Could not save the key on this device."));
    });
  } finally {
    db.close();
  }
}

async function clearDeviceRecord(): Promise<void> {
  try {
    const db = await openDb();
    if (!db) return;
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(RECORD_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Could not clear device storage."));
      });
    } finally {
      db.close();
    }
  } catch {
    // Device storage is optional; forgetting still clears the memory and session copies.
  }
}

function clearSessionKey(): void {
  try {
    sessionStore()?.removeItem(SESSION_KEY_STORAGE_KEY);
  } catch {
    // Session storage is optional.
  }
}

export async function saveKey(apiKey: string, passphrase?: string): Promise<void> {
  const trimmed = apiKey.trim();
  if (trimmed.length === 0) throw new Error("Enter an API key first.");
  const current = keyMode();
  if (current === "memory") {
    memoryKey = trimmed;
    clearSessionKey();
    await clearDeviceRecord();
    return;
  }
  if (current === "session") {
    const store = sessionStore();
    if (!store) throw new Error("This browser does not allow session storage.");
    store.setItem(SESSION_KEY_STORAGE_KEY, trimmed);
    memoryKey = null;
    await clearDeviceRecord();
    return;
  }
  if (!passphrase || passphrase.length === 0) {
    throw new Error("Enter a passphrase to remember the key on this device.");
  }
  const record = await encryptKey(trimmed, passphrase);
  await writeDeviceRecord(record);
  memoryKey = null;
  clearSessionKey();
}

export async function loadKey(passphrase?: string): Promise<string | null> {
  const current = keyMode();
  if (current === "memory") return memoryKey;
  if (current === "session") {
    try {
      const store = sessionStore();
      if (!store) return null;
      const value = store.getItem(SESSION_KEY_STORAGE_KEY);
      return isString(value) ? value : null;
    } catch {
      return null;
    }
  }
  if (!passphrase || passphrase.length === 0) return null;
  let record: EncryptedKeyRecord | null = null;
  try {
    record = await readDeviceRecord();
  } catch {
    return null;
  }
  if (!record) return null;
  return decryptKey(record, passphrase);
}

/** True when an encrypted key is saved on this device and waits for its passphrase. */
export async function hasDeviceKey(): Promise<boolean> {
  if (keyMode() !== "device") return false;
  try {
    return (await readDeviceRecord()) !== null;
  } catch {
    return false;
  }
}

export async function forgetKey(): Promise<void> {
  memoryKey = null;
  clearSessionKey();
  await clearDeviceRecord();
}

export const keyStore = {
  save: saveKey,
  load: loadKey,
  forget: forgetKey,
  mode: keyMode,
  hasDeviceKey,
};
