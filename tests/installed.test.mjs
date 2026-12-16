import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { detectInstalledVersion, findInstalledApps } from "../scripts/installed.mjs";

async function folder(t) {
  const root = await mkdtemp(join(tmpdir(), "sigma-apps-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function app(root, name, version, id = "com.t3tools.t3code") {
  const contents = join(root, name, "Contents");
  await mkdir(contents, { recursive: true });
  await writeFile(
    join(contents, "Info.plist"),
    `<?xml version="1.0"?><plist><dict>
    <key>CFBundleIdentifier</key>
    <string>${id}</string>
    <key>CFBundleShortVersionString</key>
    <string>${version}</string>
  </dict></plist>`,
  );
}

test("reads the version of each T3 Code app and ignores other apps", async (t) => {
  const root = await folder(t);
  await app(root, "T3 Code (Beta).app", "0.1.16");
  await app(root, "T3 Code Clone.app", "9.9.9", "com.example.other");
  await app(root, "Other.app", "1.0.0");
  assert.deepEqual(await findInstalledApps([root, join(root, "missing")]), [
    { path: join(root, "T3 Code (Beta).app"), version: "0.1.16" },
  ]);
  assert.equal(await detectInstalledVersion([root]), "0.1.16");
});

test("finds nothing without an app and refuses to guess between versions", async (t) => {
  const root = await folder(t);
  assert.equal(await detectInstalledVersion([root]), null);
  await app(root, "T3 Code.app", "0.1.16");
  await app(root, "T3 Code (Beta).app", "0.1.17-nightly.20261215.1");
  await assert.rejects(detectInstalledVersion([root]), /Several T3 Code versions/);
});
