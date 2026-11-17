/**
 * Profile PINs gate switching between siblings on a shared phone. They are NOT an
 * account credential and never leave the device. Hashed with PBKDF2-SHA256 so the
 * PIN is not readable from IndexedDB, with a short lockout after repeated mistakes.
 */
const ITERATIONS = 100_000;

export const PIN_RE = /^\d{4}$/;
export const MAX_TRIES = 5;
export const LOCKOUT_MS = 30_000;

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export interface PinHash {
  hash: string;
  salt: string;
}

export async function hashPin(pin: string): Promise<PinHash> {
  if (!PIN_RE.test(pin)) throw new Error("PIN must be 4 digits");
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return { hash: toB64(await derive(pin, salt)), salt: toB64(salt) };
}

/** Constant-time comparison of the derived hash. */
export async function verifyPin(pin: string, stored: PinHash): Promise<boolean> {
  if (!PIN_RE.test(pin)) return false;
  const actual = await derive(pin, fromB64(stored.salt));
  const expected = fromB64(stored.hash);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

/** Remaining lockout in ms given failure count and time of last failure (0 = not locked). */
export function lockoutRemaining(
  failures: number,
  lastFailureAt: number,
  now = Date.now(),
): number {
  if (failures < MAX_TRIES) return 0;
  return Math.max(0, lastFailureAt + LOCKOUT_MS - now);
}
