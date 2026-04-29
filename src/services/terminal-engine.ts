import { execa } from "execa";
import { config } from "../config.js";

const blockedPatterns = [/rm\s+-rf\s+\//i, /\bmkfs\b/i, /\bshutdown\b/i, /\breboot\b/i, /\bpasswd\b/i];
const allowedPrefixes = [
  "npm ",
  "pnpm ",
  "yarn ",
  "node ",
  "python ",
  "git ",
  "docker ",
  "docker compose ",
  "pm2 ",
  "ls",
  "pwd",
  "cat ",
  "echo "
];

export function isCommandSafe(command: string): boolean {
  if (blockedPatterns.some((pattern) => pattern.test(command))) {
    return false;
  }
  return allowedPrefixes.some((prefix) => command === prefix.trim() || command.startsWith(prefix));
}

export async function execTerminalCommand(command: string): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  if (!isCommandSafe(command)) {
    throw new Error("Command is blocked by security policy");
  }

  const subprocess = await execa(command, {
    shell: true,
    cwd: config.WORKSPACE_ROOT,
    timeout: 60_000,
    all: false,
    reject: false
  });

  return {
    stdout: subprocess.stdout ?? "",
    stderr: subprocess.stderr ?? "",
    exitCode: subprocess.exitCode ?? 0
  };
}
