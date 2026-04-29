import { randomUUID } from "node:crypto";
import { config } from "../config.js";
import type { ChatCompletionRequest } from "../types.js";
import { buildMemoryContext } from "./memory-engine.js";

interface OpenAIChatResponse {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: { role: "assistant"; content: string };
    finish_reason: string;
  }>;
}

export type TaskComplexity = "small" | "medium" | "large";

export interface RoutingDecision {
  complexity: TaskComplexity;
  provider: "ollama" | "nvidia";
  model: string;
  reason: string;
}

export interface ChatRunMeta {
  decision: RoutingDecision;
  usedModel: string;
  provider: "ollama" | "nvidia";
  tokenEstimate: number;
}

async function callNvidia(req: Required<Pick<ChatCompletionRequest, "messages">> & ChatCompletionRequest, model: string): Promise<string> {
  if (!config.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured");
  }

  const res = await fetch(`${config.NVIDIA_API_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.NVIDIA_API_KEY}`
    },
    body: JSON.stringify({
      model: model === "deepseek-main" ? "deepseek-ai/deepseek-v3.2" : model,
      messages: req.messages,
      temperature: req.temperature ?? 0.2,
      stream: false
    })
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`NVIDIA request failed: ${res.status} ${detail}`);
  }

  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content ?? "";
}

async function callOllama(req: Required<Pick<ChatCompletionRequest, "messages">> & ChatCompletionRequest): Promise<string> {
  const res = await fetch(`${config.OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.OLLAMA_MODEL,
      messages: req.messages,
      stream: false,
      options: { temperature: req.temperature ?? 0.2 }
    })
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Ollama request failed: ${res.status} ${detail}`);
  }

  const data = (await res.json()) as { message?: { content?: string } };
  return data.message?.content ?? "";
}

export async function routeChatCompletion(req: ChatCompletionRequest): Promise<OpenAIChatResponse> {
  const executed = await runChatWithMeta(req);
  return executed.response;
}

export async function runChatWithMeta(
  req: ChatCompletionRequest
): Promise<{ response: OpenAIChatResponse; meta: ChatRunMeta }> {
  const explicitModel = req.model;
  const decision = getRoutingDecision(req);
  const model = explicitModel ?? decision.model;
  let content = "";
  const userPrompt = req.messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
  const memoryContext = await buildMemoryContext(userPrompt, 3);
  const withMemory: ChatCompletionRequest =
    memoryContext.length > 0
      ? {
          ...req,
          messages: [
            {
              role: "system",
              content: `Project memory context (ưu tiên cao):\n${memoryContext}`
            },
            ...req.messages
          ]
        }
      : req;

  const provider: "ollama" | "nvidia" =
    (explicitModel ?? "").startsWith("ollama/") || decision.provider === "ollama" ? "ollama" : "nvidia";

  if (provider === "ollama") {
    content = await callOllama(withMemory);
  } else {
    try {
      content = await callNvidia(withMemory, model);
    } catch {
      content = await callOllama(withMemory);
    }
  }

  const response: OpenAIChatResponse = {
    id: `chatcmpl-${randomUUID()}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop"
      }
    ]
  };

  const userText = req.messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
  return {
    response,
    meta: {
      decision,
      usedModel: model,
      provider,
      tokenEstimate: Math.ceil(userText.length / 4)
    }
  };
}

export function getRoutingDecision(req: ChatCompletionRequest): RoutingDecision {
  const userText = req.messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
  const tokenEstimate = Math.ceil(userText.length / 4);
  const fileHints = (userText.match(/\.(ts|tsx|js|jsx|py|go|java|rs|md|json|yaml|yml)/g) ?? []).length;
  const hasArchitectureWords = /(architecture|refactor|migration|rewrite|system design|large)/i.test(userText);

  const complexity: TaskComplexity =
    tokenEstimate > 1800 || fileHints > 8 || hasArchitectureWords
      ? "large"
      : tokenEstimate > 700 || fileHints > 3
        ? "medium"
        : "small";

  if (complexity === "small") {
    return {
      complexity,
      provider: "ollama",
      model: "ollama/local",
      reason: "Small task: ưu tiên local model để giảm chi phí"
    };
  }

  return {
    complexity,
    provider: "nvidia",
    model: complexity === "large" ? "deepseek-main" : "codestral-fast",
    reason: `${complexity === "large" ? "Large" : "Medium"} task: ưu tiên NVIDIA NIM cho chất lượng/độ ổn định`
  };
}

export function getModels() {
  return {
    object: "list",
    data: [
      { id: "deepseek-main", object: "model", owned_by: "nvidia" },
      { id: "codestral-fast", object: "model", owned_by: "nvidia" },
      { id: "ollama/local", object: "model", owned_by: "ollama" },
      { id: "auto", object: "model", owned_by: "router" }
    ]
  };
}
