import {
  postWebhookTelegram,
  postTask,
  getTaskById,
  getTaskLogsById,
  postTaskRetry,
  postDeploymentCallback
} from "./api.js";

function parseTaskId(pathname, prefix, suffix = "") {
  if (!pathname.startsWith(prefix)) return null;
  const stripped = pathname.slice(prefix.length);
  if (suffix && !stripped.endsWith(suffix)) return null;
  return suffix ? stripped.slice(0, -suffix.length) : stripped;
}

export function routeRequest(method, pathname, body, headers = {}, context = {}) {
  const [pathOnly, queryString = ""] = String(pathname ?? "").split("?");
  const query = new URLSearchParams(queryString);

  if (method === "POST" && pathOnly === "/webhooks/telegram") {
    const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (expected) {
      const token =
        headers["x-telegram-bot-api-secret-token"] ??
        headers["X-Telegram-Bot-Api-Secret-Token"];
      if (token !== expected) {
        return {
          statusCode: 401,
          body: {
            ok: false,
            error: {
              code: "SECURITY_POLICY_BLOCKED",
              message: "Invalid telegram webhook secret"
            }
          }
        };
      }
    }
  }

  if (method === "POST" && pathOnly === "/webhooks/telegram") {
    const response = postWebhookTelegram(body);
    const taskId = response?.data?.task_id;
    if (response?.ok && taskId && context.runtime) {
      Promise.resolve(context.runtime.dispatch(taskId)).catch((error) => {
        console.error("Task dispatch failed", taskId, error.message);
      });
    }
    return { statusCode: 200, body: response };
  }
  if (method === "POST" && pathOnly === "/api/tasks") {
    return { statusCode: 200, body: postTask(body) };
  }

  const taskIdForGet = parseTaskId(pathOnly, "/api/tasks/");
  if (method === "GET" && taskIdForGet && !taskIdForGet.includes("/")) {
    const payload = getTaskById(taskIdForGet);
    return { statusCode: payload.ok ? 200 : 404, body: payload };
  }

  const taskIdForLogs = parseTaskId(pathOnly, "/api/tasks/", "/logs");
  if (method === "GET" && taskIdForLogs) {
    const limit = Number.parseInt(query.get("limit") ?? "", 10);
    const offset = Number.parseInt(query.get("offset") ?? "", 10);
    const payload = getTaskLogsById(taskIdForLogs, {
      limit: Number.isFinite(limit) ? limit : undefined,
      offset: Number.isFinite(offset) ? offset : undefined
    });
    return { statusCode: payload.ok ? 200 : 404, body: payload };
  }

  const taskIdForRetry = parseTaskId(pathOnly, "/api/tasks/", "/retry");
  if (method === "POST" && taskIdForRetry) {
    const payload = postTaskRetry(taskIdForRetry);
    return { statusCode: payload.ok ? 200 : 400, body: payload };
  }

  const taskIdForDeployCb = parseTaskId(pathOnly, "/api/deployments/", "/callback");
  if (method === "POST" && taskIdForDeployCb) {
    const expected = process.env.DEPLOY_CALLBACK_TOKEN;
    if (expected) {
      const token = headers["x-deploy-callback-token"] ?? headers["X-Deploy-Callback-Token"];
      if (token !== expected) {
        return {
          statusCode: 401,
          body: {
            ok: false,
            error: {
              code: "SECURITY_POLICY_BLOCKED",
              message: "Invalid deployment callback token"
            }
          }
        };
      }
    }
    const payload = postDeploymentCallback(taskIdForDeployCb, body);
    return { statusCode: payload.ok ? 200 : 404, body: payload };
  }

  return {
    statusCode: 404,
    body: {
      ok: false,
      error: {
        code: "TASK_NOT_FOUND",
        message: "Route not found"
      }
    }
  };
}
