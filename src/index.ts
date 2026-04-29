import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import sensible from "@fastify/sensible";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import { authPlugin } from "./plugins/auth.js";
import { readFileFromWorkspace, searchFiles, writeFileToWorkspace } from "./services/file-engine.js";
import { getModels, getRoutingDecision, runChatWithMeta } from "./services/llm-router.js";
import { bootstrapMemoryFiles, listMemoryDocs, readAllMemoryDocs, upsertMemoryDoc } from "./services/memory-engine.js";
import { execTerminalCommand } from "./services/terminal-engine.js";
import { initDataLayer, isRedisReady } from "./services/data-layer.js";
import { getHotTaskMemory, saveHotTaskMemory } from "./services/task-memory.js";
import { logModelUsage, logTaskHistory } from "./services/cold-archive.js";
import type { ChatCompletionRequest } from "./types.js";

const app = Fastify({
  logger: true
});

await app.register(sensible);
await app.register(rateLimit, {
  max: 120,
  timeWindow: "1 minute"
});
await app.register(authPlugin);
await initDataLayer();
await bootstrapMemoryFiles();

app.get("/health", async () => ({ ok: true }));

app.get("/v1/models", async () => getModels());

app.post("/v1/chat/completions", async (request, reply) => {
  const schema = z.object({
    model: z.string().optional(),
    messages: z.array(
      z.object({
        role: z.enum(["system", "user", "assistant", "tool"]),
        content: z.string()
      })
    ),
    temperature: z.number().min(0).max(2).optional(),
    stream: z.boolean().optional()
  });

  const body = schema.parse(request.body) as ChatCompletionRequest;

  if (body.stream) {
    return reply.code(400).send({ error: "stream=true is not supported in this MVP yet" });
  }

  const taskId = randomUUID();
  const startedAt = Date.now();
  const prompt = body.messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
  try {
    const executed = await runChatWithMeta(body);
    const latencyMs = Date.now() - startedAt;

    await saveHotTaskMemory(taskId, {
      status: "done",
      prompt,
      model: executed.meta.usedModel,
      provider: executed.meta.provider,
      latencyMs
    });

    await logModelUsage({
      taskId,
      provider: executed.meta.provider,
      model: executed.meta.usedModel,
      tokens: executed.meta.tokenEstimate,
      latencyMs
    });
    await logTaskHistory("chat.completions", prompt, executed.response.choices[0]?.message.content ?? "", "done");

    reply.header("x-task-id", taskId);
    return reply.send(executed.response);
  } catch (error) {
    await saveHotTaskMemory(taskId, {
      status: "failed",
      prompt
    });
    await logTaskHistory("chat.completions", prompt, String(error), "failed");
    throw error;
  }
});

app.post("/v1/router/decision", async (request) => {
  const body = z
    .object({
      messages: z.array(
        z.object({
          role: z.enum(["system", "user", "assistant", "tool"]),
          content: z.string()
        })
      )
    })
    .parse(request.body);

  return getRoutingDecision({ messages: body.messages });
});

app.get("/v1/projects", async () => {
  return {
    projects: [
      {
        id: "local-default",
        name: "default-workspace",
        path: config.WORKSPACE_ROOT
      }
    ]
  };
});

app.post("/v1/files/read", async (request) => {
  const body = z.object({ path: z.string().min(1) }).parse(request.body);
  const content = await readFileFromWorkspace(body.path);
  return { path: body.path, content };
});

app.post("/v1/files/write", async (request) => {
  const body = z.object({ path: z.string().min(1), content: z.string() }).parse(request.body);
  await writeFileToWorkspace(body.path, body.content);
  return { ok: true, path: body.path };
});

app.post("/v1/files/search", async (request) => {
  const body = z.object({ pattern: z.string().min(1) }).parse(request.body);
  const files = await searchFiles(body.pattern);
  return { files };
});

app.get("/v1/memory/list", async () => {
  return { files: await listMemoryDocs() };
});

app.get("/v1/memory/read-all", async () => {
  return { docs: await readAllMemoryDocs() };
});

app.post("/v1/memory/upsert", async (request) => {
  const body = z.object({ name: z.string().min(1), content: z.string() }).parse(request.body);
  await upsertMemoryDoc(body.name, body.content);
  return { ok: true, name: body.name.endsWith(".md") ? body.name : `${body.name}.md` };
});

app.get("/v1/memory/hot/:taskId", async (request) => {
  const params = z.object({ taskId: z.string().min(1) }).parse(request.params);
  const data = await getHotTaskMemory(params.taskId);
  return {
    redisReady: isRedisReady(),
    taskId: params.taskId,
    data
  };
});

app.post("/v1/terminal/exec", async (request) => {
  const body = z.object({ command: z.string().min(1) }).parse(request.body);
  const result = await execTerminalCommand(body.command);
  return result;
});

app.post("/v1/agent/run", async (request) => {
  const body = z.object({ prompt: z.string().min(1) }).parse(request.body);
  return {
    taskId: `task-${Date.now()}`,
    status: "queued",
    prompt: body.prompt,
    note: "MVP placeholder. Integrate BullMQ/LangGraph in phase 2-3."
  };
});

app.get("/v1/agent/status", async (request) => {
  const query = z.object({ taskId: z.string().optional() }).parse(request.query);
  return {
    taskId: query.taskId ?? "unknown",
    status: "not_implemented",
    logs: []
  };
});

app.post("/v1/deploy", async () => ({
  status: "not_implemented",
  note: "Deployment engine is planned for phase 3."
}));

app.get("/v1/logs", async () => ({
  items: []
}));

try {
  await app.listen({
    port: config.PORT,
    host: config.HOST
  });
  app.log.info(`Server running at http://${config.HOST}:${config.PORT}`);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
