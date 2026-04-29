import { isRedisReady, redis } from "./data-layer.js";

const HOT_TTL_SECONDS = 60 * 60 * 4;

export async function saveHotTaskMemory(taskId: string, payload: unknown): Promise<void> {
  if (!isRedisReady()) {
    return;
  }
  await redis.set(`task:${taskId}`, JSON.stringify(payload), "EX", HOT_TTL_SECONDS);
}

export async function getHotTaskMemory(taskId: string): Promise<unknown | null> {
  if (!isRedisReady()) {
    return null;
  }
  const raw = await redis.get(`task:${taskId}`);
  if (!raw) {
    return null;
  }
  return JSON.parse(raw) as unknown;
}
