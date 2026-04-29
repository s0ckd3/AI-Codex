import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

dotenv.config();

const configSchema = z.object({
  PORT: z.coerce.number().default(8787),
  HOST: z.string().default("0.0.0.0"),
  API_KEY: z.string().min(1, "API_KEY is required"),
  WORKSPACE_ROOT: z.string().min(1).default(process.cwd()),
  DEFAULT_MODEL: z.string().default("deepseek-main"),
  NVIDIA_API_KEY: z.string().optional(),
  NVIDIA_API_BASE: z.string().default("https://integrate.api.nvidia.com/v1"),
  OLLAMA_BASE_URL: z.string().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().default("qwen2.5-coder:7b"),
  DATABASE_URL: z.string().default("postgresql://postgres:postgres@127.0.0.1:5432/ai_server"),
  REDIS_URL: z.string().default("redis://127.0.0.1:6379")
});

export const config = (() => {
  const parsed = configSchema.parse(process.env);
  return {
    ...parsed,
    WORKSPACE_ROOT: path.resolve(parsed.WORKSPACE_ROOT)
  };
})();
