import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { fetchSource, resolveRelease } from "../scripts/upstream.mjs";

const root = mkdtempSync(join(tmpdir(), "upstream-test-"));
const origin = join(root, "origin");
let annotated;
let light;

const git = (cwd, ...args) =>
  execFileSync(
    "git",
    [
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "tag.gpgsign=false",
      ...args,
    ],
    {
      cwd,
      encoding: "utf8",
      env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
    },
  ).trim();

before(() => {
  mkdirSync(origin);
  git(origin, "init", "-q");
  writeFileSync(join(origin, "a.txt"), "one");
  git(origin, "add", ".");
  git(origin, "commit", "-qm", "one");
  git(origin, "tag", "-a", "v1.2.3", "-m", "annotated");
  annotated = git(origin, "rev-parse", "HEAD");
  writeFileSync(join(origin, "a.txt"), "two");
  git(origin, "commit", "-qam", "two");
  git(origin, "tag", "v1.2.4-nightly.20261208.1");
  light = git(origin, "rev-parse", "HEAD");
});

after(() => rmSync(root, { recursive: true, force: true }));

test("rejects invalid versions before touching git", async () => {
  for (const bad of [
    "v1.2.3",
    "1.2",
    "1.2.3-rc.1",
    "01.2.3",
    "1.2.3 ",
    "--upload-pack=x",
    "",
    null,
    undefined,
    1,
  ]) {
    await assert.rejects(resolveRelease(bad), /Invalid version/);
  }
});

test("resolves annotated tag to peeled commit and lightweight tag to commit", async () => {
  const opts = { remote: origin };
  assert.deepEqual(await resolveRelease("1.2.3", opts), { version: "1.2.3", commit: annotated });
  assert.deepEqual(await resolveRelease("1.2.4-nightly.20261208.1", opts), {
    version: "1.2.4-nightly.20261208.1",
    commit: light,
  });
  await assert.rejects(resolveRelease("9.9.9", opts), /not found/);
});

test("fetchSource rejects bad pins and directories", async () => {
  const dir = mkdtempSync(join(root, "bad-"));
  const sha = "a".repeat(40);
  await assert.rejects(fetchSource({ version: "1.2.3", commit: "abc" }, dir), /Invalid commit/);
  await assert.rejects(
    fetchSource({ version: "1.2.3", commit: sha.toUpperCase() }, dir),
    /Invalid commit/,
  );
  await assert.rejects(fetchSource({ version: "x", commit: sha }, dir), /Invalid version/);
  await assert.rejects(fetchSource({ version: "1.2.3", commit: sha }, "relative"), /absolute/);
  await assert.rejects(
    fetchSource({ version: "1.2.3", commit: sha }, join(root, "missing")),
    /exist/,
  );
  writeFileSync(join(dir, "x"), "");
  await assert.rejects(fetchSource({ version: "1.2.3", commit: sha }, dir), /empty/);
});

test("fetchSource populates a shallow checkout at the pinned commit", async () => {
  const dir = mkdtempSync(join(root, "ok-"));
  await fetchSource({ version: "1.2.3", commit: annotated }, dir, { remote: origin });
  assert.equal(readFileSync(join(dir, "a.txt"), "utf8"), "one");
  assert.equal(git(dir, "rev-parse", "HEAD"), annotated);
  assert.equal(git(dir, "rev-list", "--count", "HEAD"), "1");
  assert.equal(git(dir, "status", "--porcelain"), "");
  assert.equal(existsSync(join(dir, ".git", "hooks", "pre-commit.sample")), false);
});

test("fetchSource refuses a commit that does not match the tag", async () => {
  const dir = mkdtempSync(join(root, "mismatch-"));
  await assert.rejects(
    fetchSource({ version: "1.2.3", commit: light }, dir, { remote: origin }),
    /expected/,
  );
});
