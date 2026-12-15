import { code } from '@/lib/strings';
import { CODECS, type FeatureId, type ParsedAgent, type Snapshot } from './logic';
import { isFunction, isNumber, isObject, isString } from '@/lib/guards';

/*
 * Reads what this browser reports about itself. Every probe checks that an API exists before
 * touching it, and asks for no permission: presence is reported, nothing is requested.
 */

const LOSE_CONTEXT = code`WEBGL_lose_context`;

function media(query: string): boolean {
  return (typeof matchMedia !== 'undefined' && isFunction(matchMedia)) && matchMedia(query).matches;
}

function canvasEncodes(type: string): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL(type).startsWith(`data:${type}`);
  } catch {
    return false;
  }
}

interface GlInfo { webgl: boolean; webgl2: boolean; gpu: string | null }

function probeGl(): GlInfo {
  const info: GlInfo = { webgl: false, webgl2: false, gpu: null };
  try {
    const gl2 = document.createElement('canvas').getContext('webgl2');
    if (gl2) {
      info.webgl2 = true;
      gl2.getExtension(LOSE_CONTEXT)?.loseContext();
    }
    const gl = document.createElement('canvas').getContext('webgl');
    if (gl) {
      info.webgl = true;
      const renderer: unknown = gl.getParameter(gl.RENDERER);
      if (isString(renderer) && renderer) info.gpu = renderer;
      gl.getExtension(LOSE_CONTEXT)?.loseContext();
    }
  } catch {
    // A browser with graphics disabled throws here; that is reported as "not available".
  }
  return info;
}

let stable: {
  features: Snapshot['features'];
  codecs: Snapshot['codecs'];
  gpu: string | null;
} | null = null;

/** Features and codecs do not change while the page is open, so they are probed once. */
function probeStable() {
  if (stable) return stable;
  const nav = navigator;
  const gl = probeGl();
  const features: Record<FeatureId, boolean> = {
    serviceWorker: 'serviceWorker' in nav,
    worker: (typeof Worker !== 'undefined' && isFunction(Worker)),
    wasm: typeof WebAssembly !== 'undefined' && (WebAssembly === null || isObject(WebAssembly)),
    sharedMemory:
      (typeof SharedArrayBuffer !== 'undefined' && isFunction(SharedArrayBuffer)) && globalThis.crossOriginIsolated === true,
    webgl: gl.webgl,
    webgl2: gl.webgl2,
    webgpu: 'gpu' in nav,
    offscreen: (typeof OffscreenCanvas !== 'undefined' && isFunction(OffscreenCanvas)),
    indexedDb: typeof indexedDB !== 'undefined' && isObject(indexedDB),
    clipboard: isFunction(nav.clipboard?.writeText),
    share: isFunction(nav.share),
    webrtc: isFunction(globalThis.RTCPeerConnection),
    notifications: isFunction(globalThis.Notification),
    geolocation: 'geolocation' in nav,
    bluetooth: 'bluetooth' in nav,
    usb: 'usb' in nav,
    serial: 'serial' in nav,
    filePicker:
      isFunction(Object.getOwnPropertyDescriptor(globalThis, 'showOpenFilePicker')?.value),
    compression: isFunction(globalThis.CompressionStream),
    wakeLock: 'wakeLock' in nav,
    vibrate: isFunction(nav.vibrate),
    webauthn: isFunction(globalThis.PublicKeyCredential),
    payment: isFunction(globalThis.PaymentRequest),
    segmenter: 'Segmenter' in Intl && isFunction(Intl.Segmenter),
    viewTransitions:
      'startViewTransition' in document && isFunction(document.startViewTransition),
    webpEncode: canvasEncodes('image/webp'),
    avifEncode: canvasEncodes('image/avif'),
  };

  const codecs: Snapshot['codecs'] = {};
  const video = document.createElement('video');
  const recorder = (typeof MediaRecorder !== 'undefined' && isFunction(MediaRecorder)) ? MediaRecorder : null;
  for (const id of Object.keys(CODECS).filter(
    (key): key is keyof typeof CODECS => Object.hasOwn(CODECS, key),
  )) {
    const { mime, record } = CODECS[id];
    let play: '' | 'maybe' | 'probably' = '';
    try {
      const answer = video.canPlayType(mime);
      play = answer === 'probably' || answer === 'maybe' ? answer : '';
    } catch {
      play = '';
    }
    let canRecord: boolean | null = null;
    if (record) {
      try {
        canRecord = recorder ? recorder.isTypeSupported(record) : false;
      } catch {
        canRecord = false;
      }
    }
    codecs[id] = { play, record: canRecord };
  }
  stable = { features, codecs, gpu: gl.gpu };
  return stable;
}

function pointerKind(): Snapshot['pointer'] {
  if ((typeof matchMedia === 'undefined' || !isFunction(matchMedia))) return null;
  if (media('(pointer: fine)')) return 'fine';
  if (media('(pointer: coarse)')) return 'coarse';
  if (media('(pointer: none)')) return 'none';
  return null;
}

export function collect(now = new Date()): Snapshot {
  const nav = navigator;
  const { features, codecs, gpu } = probeStable();
  const resolved = Intl.DateTimeFormat().resolvedOptions();
  const hoverKnown = (typeof matchMedia !== 'undefined' && isFunction(matchMedia));
  return {
    screen: {
      width: screen.width,
      height: screen.height,
      availWidth: screen.availWidth,
      availHeight: screen.availHeight,
    },
    colorDepth: screen.colorDepth,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    pixelRatio: window.devicePixelRatio || 1,
    orientation: screen.orientation?.type ?? null,
    colorScheme: media('(prefers-color-scheme: dark)')
      ? 'dark'
      : media('(prefers-color-scheme: light)')
        ? 'light'
        : null,
    reducedMotion: media('(prefers-reduced-motion: reduce)'),
    pointer: pointerKind(),
    hover: hoverKnown ? media('(hover: hover)') : null,
    language: nav.language ?? '',
    languages: [...(nav.languages ?? [])],
    locale: resolved.locale,
    timeZone: resolved.timeZone ?? '',
    offsetMinutes: -now.getTimezoneOffset(),
    numberExample: new Intl.NumberFormat().format(1234567.89),
    dateExample: new Intl.DateTimeFormat(undefined, {
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(now),
    cores: isNumber(nav.hardwareConcurrency) ? nav.hardwareConcurrency : null,
    memoryGb:
      'deviceMemory' in nav && isNumber(nav.deviceMemory) ? nav.deviceMemory : null,
    touchPoints: nav.maxTouchPoints ?? 0,
    gpu,
    cookies: nav.cookieEnabled,
    online: nav.onLine,
    secure: window.isSecureContext,
    isolated: globalThis.crossOriginIsolated === true,
    userAgent: nav.userAgent,
    features,
    codecs,
  };
}

const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' ') || null;

/** Browser, engine and OS from the user-agent string, loaded only when the page asks. */
export async function parseAgent(userAgent: string): Promise<ParsedAgent> {
  const { parse } = await import('bowser');
  const result = parse(userAgent);
  return {
    browser: join(result.browser.name, result.browser.version),
    engine: join(result.engine.name, result.engine.version),
    os: join(result.os.name, result.os.versionName ?? result.os.version),
    platform: result.platform.type ?? null,
  };
}
