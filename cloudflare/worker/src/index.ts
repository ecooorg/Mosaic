interface D1Database { prepare(query: string): unknown; }
interface R2Bucket { get(key: string): Promise<unknown>; put(key: string, value: unknown): Promise<unknown>; }
interface Queue<T> { send(message: T): Promise<void>; }
interface QueueMessage<T> { id: string; body: T; ack(): void; retry(options?: { delaySeconds?: number }): void; }
interface MessageBatch<T> { queue: string; messages: QueueMessage<T>[]; }

export interface Env {
  DB: D1Database;
  TASKS: Queue<TaskMessage>;
  TASKS_DLQ: Queue<TaskMessage>;
  RESULTS: R2Bucket;
  ENVIRONMENT: "staging" | "production";
}

export interface TaskMessage {
  schemaVersion: 1;
  taskId: string;
  correlationId: string;
  ownerId: string;
  workspace: "simple" | "expert" | "architect" | "immogr";
  taskType: string;
  createdAt: string;
  attempt: number;
}

type JsonRecord = Record<string, unknown>;

function json(body: JsonRecord, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        service: "mosaic-api",
        environment: env.ENVIRONMENT,
        requestId,
        timestamp: new Date().toISOString(),
        bindings: {
          database: Boolean(env.DB),
          taskQueue: Boolean(env.TASKS),
          deadLetterQueue: Boolean(env.TASKS_DLQ),
          objectStorage: Boolean(env.RESULTS),
        },
      }, 200, { "x-request-id": requestId });
    }
    return json({ error: "not_implemented", message: "Mosaic Cloudflare API is being built; no product traffic is routed here yet.", requestId }, 501, { "x-request-id": requestId });
  },

  async queue(batch: MessageBatch<TaskMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      const task = message.body;
      const valid = task?.schemaVersion === 1
        && typeof task.taskId === "string"
        && typeof task.correlationId === "string"
        && typeof task.ownerId === "string"
        && ["simple", "expert", "architect", "immogr"].includes(task.workspace)
        && typeof task.taskType === "string"
        && Number.isInteger(task.attempt);
      if (!valid) {
        console.error(JSON.stringify({ event: "queue_message_invalid", queue: batch.queue, messageId: message.id }));
        message.ack();
        continue;
      }
      console.info(JSON.stringify({
        event: "queue_message_received",
        taskId: task.taskId,
        correlationId: task.correlationId,
        workspace: task.workspace,
        taskType: task.taskType,
        attempt: task.attempt,
        environment: env.ENVIRONMENT,
      }));
      // No task is acknowledged as completed until a real workspace handler is wired.
      message.retry({ delaySeconds: 30 });
    }
  },
};
