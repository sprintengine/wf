import { createSign, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { clerkVerifier } from "./auth";

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const part = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const NOW = Math.floor(Date.now() / 1000);

/** A session token as Clerk signs one. */
function token(over: object = {}, key = privateKey) {
  const text = `${part({ alg: "RS256", typ: "JWT", kid: "ins_1" })}.${part({
    sub: "user_1",
    iss: "https://example.clerk.accounts.dev",
    azp: "https://site.test",
    iat: NOW,
    nbf: NOW - 5,
    exp: NOW + 60,
    ...over,
  })}`;
  return `${text}.${createSign("RSA-SHA256").update(text).sign(key).toString("base64url")}`;
}

describe("who a Clerk token is", () => {
  const verify = clerkVerifier({
    mode: "clerk",
    clerkSecretKey: null,
    clerkJwtKey: publicKey.export({ type: "spki", format: "pem" }).toString(),
    authorizedParties: ["https://site.test"],
  });

  it("is the member it was signed for", async () => {
    expect(await verify(token())).toBe("user_1");
  });

  it("is nobody when it is old, another site's, another key's or not a token", async () => {
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
    for (const bad of [
      token({ iat: NOW - 900, exp: NOW - 600 }),
      token({ azp: "https://elsewhere.test" }),
      token({}, other.privateKey),
      "dev:aoife",
    ])
      expect(await verify(bad)).toBeNull();
  });
});
