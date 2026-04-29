import fs from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import { config } from "../config.js";
import { resolveSafePath } from "./path-safety.js";

export async function readFileFromWorkspace(filePath: string): Promise<string> {
  const safePath = resolveSafePath(filePath);
  return fs.readFile(safePath, "utf8");
}

export async function writeFileToWorkspace(filePath: string, content: string): Promise<void> {
  const safePath = resolveSafePath(filePath);
  await fs.mkdir(path.dirname(safePath), { recursive: true });
  await fs.writeFile(safePath, content, "utf8");
}

export async function searchFiles(pattern: string): Promise<string[]> {
  return fg(pattern, {
    cwd: config.WORKSPACE_ROOT,
    onlyFiles: true,
    dot: false,
    ignore: ["**/node_modules/**", "**/.git/**"]
  });
}
