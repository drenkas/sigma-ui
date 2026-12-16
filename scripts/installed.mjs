import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const APP_NAME = /^T3 Code.*\.app$/;
const BUNDLE_ID = "com.t3tools.t3code";

function plistString(plist, key) {
  const match = new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(plist);
  return match ? match[1].trim() : null;
}

/**
 * Every T3 Code Desktop app found in the given folders, with the version it reports.
 * Only macOS app bundles are recognized; elsewhere the list is empty.
 */
export async function findInstalledApps(
  folders = process.platform === "darwin"
    ? ["/Applications", join(homedir(), "Applications")]
    : [],
) {
  const apps = [];
  for (const folder of folders) {
    const names = await readdir(folder).catch(() => []);
    for (const name of names.filter((entry) => APP_NAME.test(entry)).sort()) {
      const path = join(folder, name);
      const plist = await readFile(join(path, "Contents/Info.plist"), "utf8").catch(() => null);
      if (plist === null || plistString(plist, "CFBundleIdentifier") !== BUNDLE_ID) continue;
      const version = plistString(plist, "CFBundleShortVersionString");
      if (version) apps.push({ path, version });
    }
  }
  return apps;
}

/** The one version the installed apps agree on, or null when none is found. */
export async function detectInstalledVersion(folders) {
  const apps = await findInstalledApps(folders);
  const versions = [...new Set(apps.map((app) => app.version))];
  if (versions.length > 1) {
    throw new Error(
      "Several T3 Code versions are installed: " +
        apps.map((app) => `${app.path} (${app.version})`).join(", ") +
        ". Choose one with npm run update -- <version>.",
    );
  }
  return versions[0] ?? null;
}
