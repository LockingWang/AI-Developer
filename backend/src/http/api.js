import { ErrorCodes, PlatformError } from "../domain/errors.js";
import { ok, fail } from "../domain/response.js";
import {
  createTask,
  getTask,
  updateTask,
  addDeploymentEvent,
  getTaskLogs
} from "../store/taskStore.js";
import { validateCreateTaskBody } from "../contracts/apiSchemas.js";

const DEFAULT_REPO = "fixed-repository";

export function postWebhookTelegram(body) {
  try {
    const message = body?.message?.text ?? "";
    if (!message.trim()) {
      throw new PlatformError(ErrorCodes.TASK_INVALID_INPUT, "Telegram message text is required");
    }

    const task = createTask({
      source: "telegram",
      requesterId: String(body?.message?.from?.id ?? "unknown"),
      requirementText: message,
      normalizedPrompt: message,
      repo: DEFAULT_REPO
    });

    return ok({ task_id: task.id, status: task.status });
  } catch (error) {
    return fail(error);
  }
}

export function postTask(body) {
  try {
    const parsed = validateCreateTaskBody(body);
    const task = createTask({
      source: parsed.source,
      requesterId: parsed.requesterId,
      requirementText: parsed.requirementText,
      normalizedPrompt: parsed.requirementText,
      repo: DEFAULT_REPO
    });
    return ok({ task_id: task.id, status: task.status });
  } catch (error) {
    return fail(error);
  }
}

export function getTaskById(taskId) {
  const task = getTask(taskId);
  if (!task) {
    return fail(new PlatformError(ErrorCodes.TASK_NOT_FOUND, "Task not found"));
  }
  return ok(task);
}

export function getTaskLogsById(taskId, { limit, offset } = {}) {
  const task = getTask(taskId);
  if (!task) {
    return fail(new PlatformError(ErrorCodes.TASK_NOT_FOUND, "Task not found"));
  }
  const result = getTaskLogs(taskId, { limit, offset });
  return ok({ task_id: taskId, logs: result.logs, total: result.total, limit, offset });
}

export function postTaskRetry(taskId) {
  const task = getTask(taskId);
  if (!task) {
    return fail(new PlatformError(ErrorCodes.TASK_NOT_FOUND, "Task not found"));
  }
  if (task.status !== "failed") {
    return fail(new PlatformError(ErrorCodes.TASK_INVALID_INPUT, "Task is not in failed state"));
  }
  const updated = updateTask(taskId, { status: "queued", stage: "queued", retry_count: task.retry_count + 1 });
  return ok(updated);
}

export function postDeploymentCallback(taskId, payload) {
  const task = getTask(taskId);
  if (!task) {
    return fail(new PlatformError(ErrorCodes.TASK_NOT_FOUND, "Task not found"));
  }
  addDeploymentEvent({
    task_id: taskId,
    provider: "vercel",
    status: payload?.status ?? "unknown",
    url: payload?.url ?? null,
    healthcheck_result: payload?.healthcheck_result ?? null
  });
  const updated = updateTask(taskId, { deploy_url: payload?.url ?? null });
  return ok(updated);
}
