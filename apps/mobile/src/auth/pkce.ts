import * as Crypto from "expo-crypto";

// RFC 7636: the verifier is 43 to 128 of these characters.
const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

/** A random verifier, 64 characters, made from the phone's secure random source. */
export function makeVerifier(): string {
  const bytes = Crypto.getRandomBytes(64);
  // 256 is a multiple of 64, so each byte modulo 64 picks one of the first 64 characters
  // with equal chance.
  return Array.from(bytes, (byte) => ALPHABET[byte % 64]).join("");
}

/** The challenge sent to the API at the start: base64url(SHA-256(verifier)), no padding. */
export async function challengeFor(verifier: string): Promise<string> {
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    verifier,
    { encoding: Crypto.CryptoEncoding.BASE64 },
  );
  return digest.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
