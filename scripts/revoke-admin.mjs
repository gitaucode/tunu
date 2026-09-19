import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const WRANGLER_CLI = resolve(ROOT, "node_modules/wrangler/bin/wrangler.js");
const DATABASE = "violet-db";
const email = String(process.argv[2] || "").trim().toLowerCase();

if (!email || !email.includes("@")) {
  throw new Error("Usage: npm run admin:revoke -- you@example.com");
}
if (!existsSync(WRANGLER_CLI)) {
  throw new Error(`Wrangler CLI not found at ${WRANGLER_CLI}. Run npm install first.`);
}

function sql(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

const command = `
UPDATE admin_accounts
SET disabled_at = unixepoch(), updated_at = unixepoch()
WHERE lower(email) = lower(${sql(email)});

SELECT email, role, disabled_at
FROM admin_accounts
WHERE lower(email) = lower(${sql(email)});
`.trim();

const result = spawnSync(process.execPath, [
  WRANGLER_CLI,
  "d1",
  "execute",
  DATABASE,
  "--remote",
  "--command",
  command,
], {
  cwd: ROOT,
  stdio: "inherit",
  shell: false,
});

if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error(`Wrangler command failed with exit code ${result.status}.`);
}
