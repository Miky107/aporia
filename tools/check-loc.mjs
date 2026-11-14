// Fails when any source file exceeds the 500-line limit (ADR-033, owner rule).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const LIMIT = 500;
const ROOTS = ["apps", "packages", "tools"];
const SKIP = new Set(["node_modules", "dist", "generated", ".turbo", ".tmp"]);
const EXT = new Set([".ts", ".tsx", ".mjs", ".js", ".py", ".sh"]);

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : EXT.has(extname(name)) ? [path] : [];
  });

const offenders = ROOTS.flatMap((r) => {
  try {
    return walk(r);
  } catch {
    return [];
  }
})
  .map((p) => ({ p, n: readFileSync(p, "utf8").split("\n").length }))
  .filter(({ n }) => n > LIMIT);

if (offenders.length) {
  offenders.forEach(({ p, n }) => console.error(`${p}: ${n} lines (> ${LIMIT})`));
  process.exit(1);
}
console.log("loc-check ok");
