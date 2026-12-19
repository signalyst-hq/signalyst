/**
 * AES-256-GCM with Web Crypto, so the same code runs on Node and Cloudflare Workers.
 * Format: "v1.<iv base64>.<ciphertext base64>".
 */

const VERSION = "v1";

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const s = atob(value);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function generateKeyBase64(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(32)));
}

export async function importKey(keyBase64: string): Promise<CryptoKey> {
  const raw = fromBase64(keyBase64);
  if (raw.length !== 32) throw new Error("Encryption key must be 32 bytes (base64).");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encrypt(key: CryptoKey, plaintext: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(plaintext);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data));
  return `${VERSION}.${toBase64(iv)}.${toBase64(cipher)}`;
}

export async function decrypt(key: CryptoKey, payload: string): Promise<string> {
  const [version, iv, cipher] = payload.split(".");
  if (version !== VERSION || !iv || !cipher) throw new Error("Unknown encrypted payload format.");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(iv) },
    key,
    fromBase64(cipher),
  );
  return new TextDecoder().decode(plain);
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<string> {
  return encrypt(key, JSON.stringify(value));
}

export async function decryptJson<T>(key: CryptoKey, payload: string): Promise<T> {
  return JSON.parse(await decrypt(key, payload)) as T;
}
