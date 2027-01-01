// Reads a gift lock's link (docs/remote-feed.md, "Gift locks"): `#g1.<code>`, written by the app's
// GiftLock.swift. The code is base64url of a 4-byte checksum and the disguised payload (the lock's
// number, then the note in UTF-8). The part of an address after # is never sent to a server.
// `node --test web/play/test/gift.test.mjs` holds this to the app's encoder.

const TAG = 'g1.';
const NOTE_BYTE_LIMIT = 1200;

/** The page was opened from a gift link, whole or broken. */
export function isGiftLink(hash) {
  return hash.length > 1;
}

/** `{ lock, note, id }` from `location.hash`, or null when any of it is missing or changed.
 *  `note` is untrusted text: show it with textContent, never as HTML. `id` names this gift's saved
 *  play in localStorage without holding the note. */
export function readGift(hash) {
  const fragment = hash.replace(/^#/, '');
  if (!fragment.startsWith(TAG)) return null;
  const code = fragment.slice(TAG.length);
  if (!/^[A-Za-z0-9_-]+$/.test(code)) return null;
  let bytes;
  try {
    bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length <= 6 || bytes.length > 6 + NOTE_BYTE_LIMIT) return null;
  const sum = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const payload = undisguise(bytes.subarray(4), sum);
  if (checksum(payload) !== sum) return null;
  let note;
  try {
    note = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(payload.subarray(2));
  } catch {
    return null;
  }
  // The app sends none of these; a hand-made link could.
  note = note.replace(/[\u202A-\u202E\u2066-\u2069]/g, '').replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ').trim();
  if (!note) return null;
  return { lock: (payload[0] << 8) | payload[1], note, id: sum.toString(16) };
}

/** FNV-1a, 32-bit. */
function checksum(bytes) {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  return h >>> 0;
}

/** XOR with an xorshift stream seeded by the checksum. */
function undisguise(bytes, seed) {
  let x = seed || 0x9e3779b9;
  return bytes.map((b) => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return b ^ ((x >>> 11) & 0xff);
  });
}
