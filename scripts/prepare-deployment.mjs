import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";

const deploymentId = [
  process.env.DEPLOYMENT_VERSION,
  process.env.GITHUB_SHA,
  process.env.CF_PAGES_COMMIT_SHA,
].find((value) => value?.trim())?.trim() || randomUUID();

await writeFile(".deployment-id", `${deploymentId}\n`, "utf8");
console.log(`Prepared deployment ${deploymentId.slice(0, 12)}`);
