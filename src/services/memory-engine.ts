import fs from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import { config } from "../config.js";

const MEMORY_DIR = path.join(config.WORKSPACE_ROOT, "memory");

export interface MemoryDoc {
  name: string;
  content: string;
}

async function ensureMemoryDir(): Promise<void> {
  await fs.mkdir(MEMORY_DIR, { recursive: true });
}

export async function bootstrapMemoryFiles(): Promise<void> {
  await ensureMemoryDir();
  const templates: Record<string, string> = {
    "architecture.md": "# Architecture\n\n- Core modules and boundaries.\n",
    "stack.md": "# Stack\n\n- Runtime, framework, database.\n",
    "coding_standards.md": "# Coding Standards\n\n- TypeScript strict.\n",
    "api_schema.md": "# API Schema\n\n- Public routes and contracts.\n",
    "deployment.md": "# Deployment\n\n- Build and rollout steps.\n",
    "bugs_fixed.md": "# Bugs Fixed\n\n- Regression notes.\n",
    "project_decisions.md": "# Project Decisions\n\n- ADR style decisions.\n",
    "security.md": "# Security\n\n- Forbidden paths and command policy.\n"
  };

  for (const [filename, content] of Object.entries(templates)) {
    const full = path.join(MEMORY_DIR, filename);
    try {
      await fs.access(full);
    } catch {
      await fs.writeFile(full, content, "utf8");
    }
  }
}

export async function listMemoryDocs(): Promise<string[]> {
  await ensureMemoryDir();
  return fg("*.md", { cwd: MEMORY_DIR, onlyFiles: true });
}

export async function readAllMemoryDocs(): Promise<MemoryDoc[]> {
  const docs = await listMemoryDocs();
  const loaded = await Promise.all(
    docs.map(async (name) => ({
      name,
      content: await fs.readFile(path.join(MEMORY_DIR, name), "utf8")
    }))
  );
  return loaded;
}

export async function upsertMemoryDoc(name: string, content: string): Promise<void> {
  await ensureMemoryDir();
  const safeName = name.endsWith(".md") ? name : `${name}.md`;
  const target = path.join(MEMORY_DIR, safeName);
  await fs.writeFile(target, content, "utf8");
}

export async function buildMemoryContext(query: string, limit = 3): Promise<string> {
  const docs = await readAllMemoryDocs();
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 2);

  const ranked = docs
    .map((doc) => {
      const body = doc.content.toLowerCase();
      const score = tokens.reduce((acc, token) => (body.includes(token) ? acc + 1 : acc), 0);
      return { ...doc, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .filter((d) => d.score > 0 || docs.length <= limit);

  if (ranked.length === 0) {
    return "";
  }

  return ranked
    .map((doc) => `## ${doc.name}\n${doc.content.slice(0, 1500)}`)
    .join("\n\n");
}
