/** People's pictures in a directory, for development and tests. */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import type { FileStore } from "./storage.js";

export function dirFiles(dir: string): FileStore {
  const root = resolve(dir);
  const pathFor = (key: string) => {
    const full = resolve(root, key);
    if (!full.startsWith(root + sep))
      throw new Error("Key escapes the upload directory");
    return full;
  };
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
