import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";

// The GitHub dependency is a source monorepo. Compile its own projects without
// writing to pnpm's store or installing the unrelated demos and website.
const projects = [
  "packages/auth",
  "packages/core",
  "packages/web",
  "packages/react",
  "integrations/convex",
  "integrations/cloudflare",
];
mkdirSync(".parlor", { recursive: true });
cpSync("node_modules/parlor/tsconfig.base.json", ".parlor/tsconfig.base.json");
for (const project of projects) {
  const target = `.parlor/${project}`;
  rmSync(target, { recursive: true, force: true });
  cpSync(`node_modules/parlor/${project}`, target, { recursive: true });
}
execFileSync("tsc", ["-b", ...projects.map((name) => `.parlor/${name}`)], { stdio: "inherit" });
