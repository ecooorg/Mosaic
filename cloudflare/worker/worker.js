export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const json = (body, status = 200) => new Response(JSON.stringify(body), {
      status,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-request-id": requestId,
      },
    });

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
      });
    }

    return json({
      error: "not_implemented",
      message: "Mosaic Cloudflare API is being built; no product traffic is routed here yet.",
      requestId,
    }, 501);
  },

  async queue(batch, env) {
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
        console.error(JSON.stringify({
          event: "queue_message_invalid",
          queue: batch.queue,
          messageId: message.id,
        }));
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
