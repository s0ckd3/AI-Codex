# Architecture

- API Gateway: Fastify route layer, auth, rate limit.
- Services: file engine, terminal engine, llm router, memory engine.
- Memory layers (MVP):
  - L2 markdown sovereign memory: `memory/*.md`
  - LLM routing decision based on task complexity
- Next layer planned: Redis hot memory + PostgreSQL cold archive + vector DB (Qdrant).
# Architecture

- Core modules and boundaries.
