/**
 * A browser that is sent notifications, for the tests: it has the keys it gives
 * a site, and reads what comes as RFC 8291 has it, from the receiving end.
 */
import { toBase64Url } from "../../notifications/api/push";

export const text = (words: string) => new TextEncoder().encode(words);
const P256 = { name: "ECDH", namedCurve: "P-256" };

export async function browser() {
  const pair = await crypto.subtle.generateKey(P256, true, ["deriveBits"]);
  const own = new Uint8Array(
    await crypto.subtle.exportKey("raw", pair.publicKey),
  );
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const hkdf = async (
    secret: BufferSource,
    salt: BufferSource,
    info: BufferSource,
    bytes: number,
  ) =>
    crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      await crypto.subtle.importKey("raw", secret, "HKDF", false, [
        "deriveBits",
      ]),
      bytes * 8,
    );
  return {
    keys: { p256dh: toBase64Url(own), auth: toBase64Url(auth) },
    /** RFC 8291, from the receiving end. */
    async open(body: Uint8Array<ArrayBuffer>) {
      const salt = body.slice(0, 16);
      const theirs = body.slice(21, 21 + body[20]);
      const shared = await crypto.subtle.deriveBits(
        {
          name: "ECDH",
          public: await crypto.subtle.importKey("raw", theirs, P256, false, []),
        },
        pair.privateKey,
        256,
      );
      const info = new Uint8Array([
        ...text("WebPush: info\0"),
        ...own,
        ...theirs,
      ]);
      const secret = await hkdf(shared, auth, info, 32);
      const key = await hkdf(
        secret,
        salt,
        text("Content-Encoding: aes128gcm\0"),
        16,
      );
      const iv = await hkdf(
        secret,
        salt,
        text("Content-Encoding: nonce\0"),
        12,
      );
      const plain = new Uint8Array(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv },
          await crypto.subtle.importKey("raw", key, "AES-GCM", false, [
            "decrypt",
          ]),
          body.slice(21 + body[20]),
        ),
      );
      if (plain.at(-1) !== 2) throw new Error("Not the last record");
      return new TextDecoder().decode(plain.slice(0, -1));
    },
  };
}
