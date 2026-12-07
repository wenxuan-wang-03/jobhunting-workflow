// Health check used by every launcher (sh, bat, cmd) and by tests.
// Usage: node check-health.js <dashboard-directory>
// Exit codes: 0 = a dashboard is running AND its data-directory
// fingerprint matches this directory (safe to reuse); 1 = no service is
// answering on port 8420 (safe to start one); 2 = a service is answering
// but it is a different dashboard or an unknown service (do NOT open it,
// do NOT start a second server on the same port).
// The fingerprint algorithm must match server.js dataDirFingerprint:
// SHA-256 of the real (symlink-resolved) absolute path of the dashboard
// directory, hex, first 16 characters.
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HOST = "127.0.0.1";
const PORT = 8420;
const SERVICE_NAME = "job-application-dashboard";

export function dataDirFingerprint(dir) {
  return createHash("sha256").update(realpathSync(dir)).digest("hex").slice(0, 16);
}

export async function checkHealth(dir, portOrFetch = PORT, fetchImpl = fetch) {
  const port = typeof portOrFetch === "number" ? portOrFetch : PORT;
  if (typeof portOrFetch === "function") fetchImpl = portOrFetch;
  const expected = dataDirFingerprint(dir);
  let res;
  try {
    res = await fetchImpl(`http://${HOST}:${port}/api/health`, { signal: AbortSignal.timeout(2000) });
  } catch {
    return { code: 1, expected, message: "No service is answering on port 8420." };
  }
  if (!res.ok) {
    return { code: 2, expected, message: "A service answered on port 8420 but did not return a healthy dashboard response." };
  }
  let body;
  try {
    body = await res.json();
  } catch {
    return { code: 2, expected, message: "A service answered on port 8420 but did not return a dashboard health response." };
  }
  if (body.service !== SERVICE_NAME) {
    return { code: 2, expected, actual: body.dataDirFingerprint, message: `Port 8420 is in use by a different service (${body.service ?? "unknown"}), not this dashboard.` };
  }
  if (!body.dataDirFingerprint) {
    return { code: 2, expected, message: "The dashboard on port 8420 did not return a directory fingerprint; it cannot be confirmed as this dashboard." };
  }
  if (body.dataDirFingerprint !== expected) {
    return {
      code: 2,
      expected,
      actual: body.dataDirFingerprint,
      message: `Port 8420 is already in use by a different dashboard (directory fingerprint ${body.dataDirFingerprint}, expected ${expected}). Stop that dashboard first, or start this one on a different port. Do not open the other dashboard's data.`,
    };
  }
  return { code: 0, expected, actual: body.dataDirFingerprint, message: "The running dashboard is this directory's dashboard." };
}

// Compare module URLs, not raw paths: import.meta.url is a file:// URL
// (spaces become %20, Windows drive letters and backslashes are
// normalised), while process.argv[1] is a plain filesystem path. The
// old hand-built `file://${process.argv[1]}` comparison never matched
// from a directory with a space in it, so the script silently did
// nothing and exited 0 - which every launcher reads as "this dashboard
// is already running". pathToFileURL does the encoding correctly.
const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("Usage: node check-health.js <dashboard-directory> [port]");
    process.exit(1);
  }
  const port = process.argv[3] ? Number(process.argv[3]) : PORT;
  const result = await checkHealth(dir, port);
  if (result.code !== 0) console.error(result.message);
  else console.log(result.message);
  process.exit(result.code);
}
