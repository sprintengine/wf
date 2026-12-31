/** People's pictures in a directory, for development and tests. */
import { createHash, randomUUID } from "node:crypto";
import {
  appendFile,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import type { PartStore } from "../../../videos/api/files.js";
import type { FileStore } from "./storage.js";

function pathsIn(dir: string) {
  const root = resolve(dir);
  return (key: string) => {
    const full = resolve(root, key);
    if (!full.startsWith(root + sep))
      throw new Error("Key escapes the upload directory");
    return full;
  };
}

export function dirFiles(dir: string): FileStore {
  const pathFor = pathsIn(dir);
  return {
    async write(key, body) {
      const path = pathFor(key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body);
    },
    read: (key) =>
      readFile(pathFor(key)).then(
        (body) => new Uint8Array(body),
        () => null,
      ),
    delete: (key) => rm(pathFor(key), { force: true }),
  };
}

/** Videos beside them, sent in parts as the bucket takes them. */
export function dirParts(dir: string): PartStore {
  const pathFor = pathsIn(dir);
  const partPath = (uploadId: string, n: number) =>
    pathFor(`parts/${uploadId}/${n}`);
  const tagOf = (body: Uint8Array) =>
    createHash("md5").update(body).digest("hex");
  return {
    begin: async () => randomUUID(),
    async part(_key, uploadId, n, body) {
      const path = partPath(uploadId, n);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body);
      return tagOf(body);
    },
    async finish(key, uploadId, tags) {
      const whole = partPath(uploadId, 0);
      await rm(whole, { force: true });
      for (const [i, tag] of tags.entries()) {
        const body = await readFile(partPath(uploadId, i + 1));
        if (tagOf(body) !== tag) throw new Error(`Part ${i + 1} differs`);
        await appendFile(whole, body);
      }
      const path = pathFor(key);
      await mkdir(dirname(path), { recursive: true });
      await rename(whole, path);
      await rm(dirname(whole), { recursive: true });
    },
    open: (key) =>
      readFile(pathFor(key)).then(
        (body) => ({ body: new Uint8Array(body), size: body.byteLength }),
        () => null,
      ),
  };
}
