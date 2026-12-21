/** Browser-safe helpers: Web Crypto instead of node:crypto, so the demo backend runs inside the page. */
const randomHex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
const randomInt = (lo, hi) => lo + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * (hi - lo));

/** SHA-256 as a hex string (synchronous, so the seed and sign-in can stay simple). */
function sha256(text) {
  const K = [], H = [];
  for (let n = 2, count = 0; count < 64; n++) {
    let prime = true;
    for (let i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; }
    if (!prime) continue;
    if (count < 8) H[count] = (Math.pow(n, 0.5) % 1) * 4294967296 | 0;
    K[count++] = (Math.pow(n, 1 / 3) % 1) * 4294967296 | 0;
  }
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes); padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 4294967296)); view.setUint32(padded.length - 4, bitLen >>> 0);
  const w = new Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}

export const nowMs = () => Date.now();
export const nowIso = () => new Date().toISOString();
export const isoAt = (ms) => new Date(ms).toISOString();
export const daysAgo = (d) => new Date(Date.now() - d * 864e5).toISOString();
export const daysFromNow = (d) => new Date(Date.now() + d * 864e5).toISOString();
export const hoursFromNow = (h) => new Date(Date.now() + h * 36e5).toISOString();
export const dayKey = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
export const newId = (prefix) => `${prefix}_${randomHex(5)}`;
export const token = () => randomHex(24);
export const otpCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const hash = (pw) => sha256(`imaxx-demo:${pw}`);
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const money = (n) => `₹${n.toLocaleString("en-IN")}`;
export const refCode = (name) => `${name.replace(/[^a-z]/gi, "").slice(0, 5).toUpperCase().padEnd(3, "X")}${randomInt(100, 999)}`;

/** Typed error carried through the route layer into a consistent JSON body. */
export class ApiError extends Error {
  constructor( status,  code, message,  details) {
    super(message);this.status = status;this.code = code;this.details = details;;
  }
}
export const notFound = (what = "Item") => new ApiError(404, "not_found", `${what} not found`);
export const forbidden = (msg = "You do not have access to this") => new ApiError(403, "forbidden", msg);
export const badRequest = (msg, details) => new ApiError(400, "bad_request", msg, details);
export const unauthorized = (msg = "Sign in to continue") => new ApiError(401, "unauthorized", msg);

export { sha256 };
