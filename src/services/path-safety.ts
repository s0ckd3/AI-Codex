import path from "node:path";
import { config } from "../config.js";

const forbiddenNames = new Set([
  ".env.production",
  ".env",
  "id_rsa",
  "id_ed25519"
]);

export function resolveSafePath(userPath: string): string {
  const normalized = userPath.replace(/^~\//, "");
  const fullPath = path.resolve(config.WORKSPACE_ROOT, normalized);
  const relative = path.relative(config.WORKSPACE_ROOT, fullPath);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Path is outside workspace root");
  }

  const basename = path.basename(fullPath);
  if (forbiddenNames.has(basename)) {
    throw new Error(`Access denied to protected path: ${basename}`);
  }

  return fullPath;
}
