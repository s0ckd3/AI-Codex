# Local AI Coding Server (MVP Phase 1)

Server OpenAI-compatible cho Cursor/Cline/Continue, bám theo blueprint:
- `POST /v1/chat/completions`
- `GET /v1/models`
- `POST /v1/router/decision`
- `POST /v1/files/read`
- `POST /v1/files/write`
- `POST /v1/files/search`
- `GET /v1/memory/list`
- `GET /v1/memory/read-all`
- `POST /v1/memory/upsert`
- `GET /v1/memory/hot/:taskId`
- `POST /v1/terminal/exec`
- `POST /v1/agent/run` (placeholder)

## 1) Cài đặt

```bash
npm install
cp .env.example .env
npm run db:generate
```

Điền `API_KEY` và (tuỳ chọn) `NVIDIA_API_KEY`.

## 2) Chạy local

```bash
npm run dev
```

Health check:

```bash
curl http://127.0.0.1:8787/health
```

## 3) Test chat completion

```bash
curl -X POST http://127.0.0.1:8787/v1/chat/completions \
  -H "Authorization: Bearer your-local-key" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "deepseek-main",
    "messages": [{"role":"user","content":"hello"}]
  }'
```

## 4) Config cho Cursor

```json
{
  "apiKey": "your-local-key",
  "baseURL": "http://127.0.0.1:8787/v1"
}
```

## 5) Lưu ý bảo mật

- Workspace bị giới hạn bởi `WORKSPACE_ROOT`.
- Chặn một số command nguy hiểm (`rm -rf /`, `mkfs`, `shutdown`, ...).
- Bảo vệ một số file nhạy cảm như `.env.production`.

## 6) Sovereign memory (theo blueprint nâng cấp)

- Server tự bootstrap thư mục `memory/` và các file markdown mặc định.
- `chat/completions` sẽ tự inject memory context theo truy vấn user.
- Có thể cập nhật memory bằng API `POST /v1/memory/upsert`.
- Mỗi request chat sẽ lưu hot task memory vào Redis (TTL) và usage/history vào PostgreSQL (nếu kết nối được).

Ví dụ:

```bash
curl -X POST http://127.0.0.1:8787/v1/memory/upsert \
  -H "Authorization: Bearer your-local-key" \
  -H "Content-Type: application/json" \
  -d '{"name":"project_decisions","content":"# Project Decisions\n- Use Fastify only."}'
```

## 7) Data layer (PostgreSQL + Redis)

```bash
npm run db:generate
npm run db:push
```

## 8) Roadmap tiếp theo

- Tích hợp BullMQ job queue
- Tree-sitter + Qdrant semantic search
- Agent retry loop
- Deploy engine và dashboard
