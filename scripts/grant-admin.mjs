import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const WRANGLER_CLI = resolve(ROOT, "node_modules/wrangler/bin/wrangler.js");
const DATABASE = "violet-db";
const email = String(process.argv[2] || "").trim().toLowerCase();
const role = String(process.argv[3] || "admin").trim().toLowerCase();

if (!email || !email.includes("@")) {
  throw new Error("Usage: npm run admin:grant -- you@example.com [admin|moderator]");
}
if (!["admin", "moderator"].includes(role)) {
  throw new Error("Role must be admin or moderator.");
}
if (!existsSync(WRANGLER_CLI)) {
  throw new Error(`Wrangler CLI not found at ${WRANGLER_CLI}. Run npm install first.`);
}

function sql(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

const command = `
INSERT INTO admin_roles (user_id, role, created_at)
SELECT id, ${sql(role)}, unixepoch()
FROM users
WHERE lower(email) = lower(${sql(email)})
ON CONFLICT(user_id) DO UPDATE SET role = excluded.role;

SELECT ar.user_id, u.email, ar.role
FROM admin_roles ar
JOIN users u ON u.id = ar.user_id
WHERE lower(u.email) = lower(${sql(email)});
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
