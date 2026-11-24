import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { seal, sealKeyTo } from "./server";

// What the server seals, the console opens (lib/scripture/bible-crypto),
// with the browser's own crypto (Web Crypto, the same in Node).
const subtle = globalThis.crypto.subtle;
const b64 = (b: ArrayBuffer) => Buffer.from(b).toString("base64");

describe("the library's sealing", () => {
  it("a key sealed to a console's lock opens only into a key that can't be exported, and reads what the server sealed", async () => {
    const lock = await subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, false, ["wrapKey", "unwrapKey"]);
    const churchKey = randomBytes(32);
    const sealed = new Uint8Array(Buffer.from(sealKeyTo(b64(await subtle.exportKey("spki", lock.publicKey)), churchKey), "base64"));
    expect(Buffer.from(sealed).includes(churchKey)).toBe(false);
    const key = await subtle.unwrapKey("raw", sealed, lock.privateKey, { name: "RSA-OAEP" }, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    await expect(subtle.exportKey("raw", key)).rejects.toThrow();
    // A library sealed by the server, opened as the console does.
    const songs = JSON.stringify([{ id: "1", title: "Amazing Grace", slides: [{ text: "How sweet the sound" }] }]);
    const box = new Uint8Array(seal(songs, churchKey));
    expect(Buffer.from(box).toString("latin1").includes("Amazing")).toBe(false);
    const plain = await subtle.decrypt({ name: "AES-GCM", iv: box.subarray(0, 12) }, key, box.subarray(12));
    const text = await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    expect(text).toBe(songs);
  });
  it("another console's lock can't open it", async () => {
    const mine = await subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, false, ["wrapKey", "unwrapKey"]);
    const theirs = await subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, false, ["wrapKey", "unwrapKey"]);
    const sealed = new Uint8Array(Buffer.from(sealKeyTo(b64(await subtle.exportKey("spki", mine.publicKey)), randomBytes(32)), "base64"));
    await expect(subtle.unwrapKey("raw", sealed, theirs.privateKey, { name: "RSA-OAEP" }, { name: "AES-GCM" }, false, ["decrypt"])).rejects.toThrow();
  });
});
