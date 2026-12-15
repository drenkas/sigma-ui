import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { overlay, publish } from "../scripts/build.mjs";

const pin = { version: "1.0.0", commit: "a".repeat(40) };

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "sigma-build-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const destination = join(root, "dist", pin.version);
  async function build(name) {
    const dir = join(root, name);
    await mkdir(dir);
    await writeFile(join(dir, "index.html"), name);
    return dir;
  }
  return { destination, build };
}

test("only complete builds replace a version, and older releases remain selectable", async (t) => {
  const { destination, build } = await fixture(t);
  const html = () => readFile(join(destination, "index.html"), "utf8");
  await publish(await build("original"), destination, pin);
  const missing = await build("incomplete");
  await rm(join(missing, "index.html"));
  await assert.rejects(publish(missing, destination, pin), /index.html/);
  assert.equal(await html(), "original");
  await publish(await build("rebuilt"), destination, pin);
  const newer = { version: "1.1.0", commit: "b".repeat(40) };
  await publish(await build("new"), join(destination, "..", newer.version), newer);
  assert.equal(await html(), "rebuilt");
  await assert.rejects(publish(await build("wrong"), destination, newer), /different T3 pin/);
  assert.equal(await html(), "rebuilt");
});

test("does not overwrite an unmanaged folder", async (t) => {
  const { destination, build } = await fixture(t);
  await mkdir(destination, { recursive: true });
  const html = join(destination, "index.html");
  await writeFile(html, "manual");
  await assert.rejects(publish(await build("new"), destination, pin), /sigma-ui.json/);
  assert.equal(await readFile(html, "utf8"), "manual");
});

test("resumes interrupted replacements and preserves unknown backups", async (t) => {
  const { destination, build } = await fixture(t);
  const previous = destination + ".previous";
  await publish(await build("original"), destination, pin);
  await rename(destination, previous);
  await publish(await build("first"), destination, pin);
  await publish(await build("verified-backup"), previous, pin);
  await publish(await build("second"), destination, pin);
  await rename(await build("unknown"), previous);
  await assert.rejects(publish(await build("third"), destination, pin), /sigma-ui.json/);
  assert.equal(await readFile(join(destination, "index.html"), "utf8"), "second");
  assert.equal(await readFile(join(previous, "index.html"), "utf8"), "unknown");
});

test("rejects an incomplete patch before touching the checkout", async (t) => {
  const { build } = await fixture(t);
  const project = await build("project");
  const source = await build("checkout");
  const path = join(project, "patches/web.patch");
  await mkdir(join(project, "patches"));
  await writeFile(path, "diff --git a/file b/file\n");
  await writeFile(path + ".sha256", "0".repeat(64));
  await assert.rejects(overlay(source, project), /checksum mismatch/);
  assert.equal(await readFile(join(source, "index.html"), "utf8"), "checkout");
});
