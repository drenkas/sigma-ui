import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, it } from "vite-plus/test";
import { ensureSddProtocol } from "./install";
import { SDD_PROTOCOL_FILES as v1 } from "./protocol";
import { loadSddInstaller } from "./send";
import { SDD_PROTOCOL_FILES as v2 } from "./v2";

it("ships the active guides and runtime alongside an untouched legacy install", async () => {
  const { files } = await loadSddInstaller();
  expect(files).toBe(v2);
  const disk = new Map([[".sigma/sdd/1/core.md", "old"]]);
  const result = await ensureSddProtocol({
    cwd: "/project",
    environmentId: "test",
    files,
    rpc: {
      async readFile(_, path) {
        const contents = disk.get(path);
        return contents === undefined ? { exists: false } : { exists: true, writable: true, contents };
      },
      async writeFile(_, path, contents) {
        disk.set(path, contents);
      },
    },
  });
  expect(result.directory).toBe(".sigma/sdd/2");
  expect(disk.get(".sigma/sdd/1/core.md")).toBe("old");
  expect(disk.get(".sigma/sdd/2/runtime.mjs")).toContain("live-qa");
  expect(v2["core.md"]).toContain("never create an issue");
  expect(v2["core.md"]).toContain("decisions.md");
  expect(v2["verification.md"]).toContain("Mythos");
  expect(v2["verification.md"]).toContain("real browser");
});

it("verifies the actual legacy bundle and rejects drift even with an unchanged manifest", () => {
  mkdirSync(".scratch", { recursive: true });
  const cwd = mkdtempSync(".scratch/sdd-resume-");
  try {
    for (const [file, contents] of Object.entries(v1)) {
      const path = join(cwd, ".sigma/sdd/1", file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, contents);
    }
    writeFileSync(join(cwd, "verify.mjs"), v2["verify-v1.mjs"]!);
    const verify = () => spawnSync(process.execPath, ["verify.mjs"], { cwd, encoding: "utf8" });
    const first = verify();
    expect(first.status, first.stderr).toBe(0);
    writeFileSync(join(cwd, ".sigma/sdd/1/core.md"), "changed");
    expect(verify().stderr).toContain("Unverified v1 file: core.md");
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
});
