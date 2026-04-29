import { prisma } from "./data-layer.js";

interface UsagePayload {
  taskId?: string;
  provider: string;
  model: string;
  tokens: number;
  latencyMs: number;
  successRate?: number;
}

export async function logModelUsage(payload: UsagePayload): Promise<void> {
  try {
    await prisma.modelUsage.create({
      data: {
        taskId: payload.taskId,
        provider: payload.provider,
        model: payload.model,
        tokens: payload.tokens,
        latencyMs: payload.latencyMs,
        successRate: payload.successRate ?? 1
      }
    });
  } catch {
    // DB may not be ready in local MVP; ignore to keep API available.
  }
}

export async function logTaskHistory(taskType: string, prompt: string, result: string, status: string): Promise<void> {
  try {
    await prisma.taskHistory.create({
      data: {
        taskType,
        prompt,
        result,
        status
      }
    });
  } catch {
    // DB may not be ready in local MVP; ignore to keep API available.
  }
}
