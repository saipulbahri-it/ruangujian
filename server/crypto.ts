export function randomHex(bytes = 32) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export async function passwordHash(
  password: string,
  pepper: string,
  salt = randomHex(16),
) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`${password}:${pepper}`),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: new TextEncoder().encode(salt),
      iterations: 100000,
    },
    key,
    256,
  );
  const hash = [...new Uint8Array(bits)]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
  return `pbkdf2:100000:${salt}:${hash}`;
}
export async function verifyPassword(
  password: string,
  pepper: string,
  stored: string,
) {
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== "pbkdf2" || parts[1] !== "100000")
    return false;
  const actual = await passwordHash(password, pepper, parts[2]);
  if (actual.length !== stored.length) return false;
  let mismatch = 0;
  for (let i = 0; i < actual.length; i++)
    mismatch |= actual.charCodeAt(i) ^ stored.charCodeAt(i);
  return mismatch === 0;
}
export const dummyHash =
  "pbkdf2:100000:00000000000000000000000000000000:" + "0".repeat(64);
