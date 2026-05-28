import test from "node:test";
import assert from "node:assert/strict";

import { ok, fail } from "../backend/src/domain/response.js";
import { PlatformError, ErrorCodes } from "../backend/src/domain/errors.js";
import { canTransit, transitOrThrow, TaskStatus } from "../backend/src/domain/taskStateMachine.js";
import { validateCreateTaskBody } from "../backend/src/contracts/apiSchemas.js";
import { isAllowedCommand, enforceStagingOnly } from "../agent-controller/src/security/guardrails.js";
import { runAutoFixLoop } from "../agent-controller/src/services/autoFixLoop.js";
import {
  postTask,
  getTaskById,
  postTaskRetry,
  postDeploymentCallback,
  getTaskLogsById
} from "../backend/src/http/api.js";
import { createTaskProcessor } from "../agent-controller/src/services/taskProcessor.js";
import { routeRequest } from "../backend/src/http/server.js";
import { createTelegramTaskNotifier } from "../agent-controller/src/services/telegramTaskNotifier.js";
import { createTaskExecutionRuntime } from "../backend/src/runtime/taskRuntime.js";
import { createBuildValidator } from "../agent-controller/src/services/buildValidator.js";
import { createGitManager } from "../agent-controller/src/services/gitManager.js";
import { createDeployManager } from "../agent-controller/src/services/deployManager.js";
import { createAiExecutor } from "../agent-controller/src/services/aiExecutor.js";
import {
  formatSuccessNotification,
  formatFailureNotification,
  sendTelegramMessage
} from "../backend/src/services/telegramNotifier.js";

test("response formatter matches unified success contract", () => {
  const result = ok({ id: "t1" }, "trace-1");
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, { id: "t1" });
  assert.equal(result.trace_id, "trace-1");
  assert.ok(result.timestamp);
});

test("response formatter matches unified error contract", () => {
  const error = new PlatformError(ErrorCodes.BUILD_VALIDATION_FAILED, "build failed", { stage: "build" });
  const result = fail(error, "trace-2");
  assert.equal(result.ok, false);
  assert.equal(result.error.code, ErrorCodes.BUILD_VALIDATION_FAILED);
  assert.equal(result.trace_id, "trace-2");
});

test("state machine only allows frozen transitions", () => {
  assert.equal(canTransit(TaskStatus.BUILD_TESTING, TaskStatus.GIT_PUSHING), true);
  assert.equal(canTransit(TaskStatus.BUILD_TESTING, TaskStatus.COMPLETED), false);
  assert.throws(() => transitOrThrow(TaskStatus.QUEUED, TaskStatus.DEPLOYING));
});

test("task api input validation rejects malformed payload", () => {
  assert.throws(() => validateCreateTaskBody({ source: "telegram" }));
  const parsed = validateCreateTaskBody({
    source: "telegram",
    requirement_text: "新增首頁 Hero",
    requester_id: "u1"
  });
  assert.equal(parsed.requirementText, "新增首頁 Hero");
});

test("security guardrails enforce command allowlist and staging only", () => {
  assert.equal(isAllowedCommand("npm run build"), true);
  assert.equal(isAllowedCommand("rm -rf /"), false);
  assert.throws(() => enforceStagingOnly("production"));
});

test("auto fix loop retries until success or limit exceeded", async () => {
  let attempts = 0;
  const result = await runAutoFixLoop({
    maxRetries: 3,
    validateBuild: async () => {
      attempts += 1;
      if (attempts >= 3) return { success: true };
      return { success: false, errorLog: `fail-${attempts}` };
    },
    fixWithAi: async () => {}
  });

  assert.equal(result.success, true);
  assert.equal(result.retries, 2);
});

test("api handlers follow mvp endpoints behavior", () => {
  const created = postTask({
    source: "telegram",
    requirement_text: "新增會員頁",
    requester_id: "u2"
  });
  assert.equal(created.ok, true);

  const taskId = created.data.task_id;
  const fetched = getTaskById(taskId);
  assert.equal(fetched.ok, true);

  const retryRejected = postTaskRetry(taskId);
  assert.equal(retryRejected.ok, false);

  const callback = postDeploymentCallback(taskId, {
    status: "success",
    url: "https://staging.example.vercel.app"
  });
  assert.equal(callback.ok, true);
  assert.equal(callback.data.deploy_url, "https://staging.example.vercel.app");
});

test("task processor runs fixed flow and writes deployment url", async () => {
  const created = postTask({
    source: "telegram",
    requirement_text: "新增 hero section",
    requester_id: "u3"
  });
  const taskId = created.data.task_id;

  const processor = createTaskProcessor({
    runAiCoding: async () => ({ changed_files: ["frontend/src/Home.vue"] }),
    runBuildValidation: async () => ({ success: true }),
    runGitPush: async () => ({ branch: `task/${taskId}-hero`, commit_sha: "abc123" }),
    runDeploy: async () => ({ status: "success", url: "https://demo.vercel.app" }),
    notify: async () => {}
  });

  const result = await processor.process(taskId);
  assert.equal(result.ok, true);

  const fetched = getTaskById(taskId);
  assert.equal(fetched.data.deploy_url, "https://demo.vercel.app");
  assert.equal(fetched.data.status, "completed");
});

test("http router serves task query endpoint", () => {
  const created = postTask({
    source: "telegram",
    requirement_text: "新增 member page",
    requester_id: "u4"
  });

  const res = routeRequest("GET", `/api/tasks/${created.data.task_id}`, null);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
});

test("task logs endpoint returns lifecycle logs", async () => {
  const created = postTask({
    source: "telegram",
    requirement_text: "log endpoint case",
    requester_id: "u-log"
  });
  const taskId = created.data.task_id;
  const processor = createTaskProcessor({
    runAiCoding: async () => ({}),
    runBuildValidation: async () => ({ success: true }),
    runGitPush: async () => ({ branch: `task/${taskId}-log`, commit_sha: "sha-log" }),
    runDeploy: async () => ({ status: "success", url: "https://demo.vercel.app" }),
    notify: async () => {}
  });
  await processor.process(taskId);

  const logsRes = getTaskLogsById(taskId);
  assert.equal(logsRes.ok, true);
  assert.equal(Array.isArray(logsRes.data.logs), true);
  assert.equal(logsRes.data.logs.length > 0, true);
  assert.equal(logsRes.data.logs.some((x) => "exit_code" in x), true);
});

test("task logs endpoint supports limit and offset", async () => {
  const created = postTask({
    source: "telegram",
    requirement_text: "log pagination",
    requester_id: "u-page"
  });
  const taskId = created.data.task_id;

  const processor = createTaskProcessor({
    runAiCoding: async () => ({}),
    runBuildValidation: async () => ({ success: true }),
    runGitPush: async () => ({ branch: `task/${taskId}-page`, commit_sha: "sha-page" }),
    runDeploy: async () => ({ status: "success", url: "https://demo.vercel.app" }),
    notify: async () => {}
  });
  await processor.process(taskId);

  const fullLogs = getTaskLogsById(taskId).data.logs;
  const paged = routeRequest("GET", `/api/tasks/${taskId}/logs?limit=2&offset=1`, null);
  assert.equal(paged.statusCode, 200);
  assert.equal(paged.body.ok, true);
  assert.equal(paged.body.data.logs.length <= 2, true);
  assert.equal(paged.body.data.total, fullLogs.length);
});

test("telegram webhook requires configured secret token", () => {
  process.env.TELEGRAM_WEBHOOK_SECRET = "s3cr3t";
  const bad = routeRequest("POST", "/webhooks/telegram", { message: { text: "Hi" } }, { "x-telegram-bot-api-secret-token": "bad" });
  assert.equal(bad.statusCode, 401);
  assert.equal(bad.body.ok, false);

  const good = routeRequest(
    "POST",
    "/webhooks/telegram",
    { message: { text: "新增首頁", from: { id: 7 } } },
    { "x-telegram-bot-api-secret-token": "s3cr3t" }
  );
  assert.equal(good.statusCode, 200);
  assert.equal(good.body.ok, true);
});

test("telegram notifier templates include required fields", () => {
  const success = formatSuccessNotification({
    taskId: "task-1",
    commitSha: "abc1234",
    deployUrl: "https://demo.vercel.app"
  });
  assert.match(success, /開發完成/);
  assert.match(success, /task-1/);
  assert.match(success, /abc1234/);

  const failure = formatFailureNotification({
    taskId: "task-2",
    failedStage: "build_testing",
    errorCode: "BUILD_VALIDATION_FAILED",
    retryCount: 3
  });
  assert.match(failure, /開發失敗/);
  assert.match(failure, /BUILD_VALIDATION_FAILED/);
  assert.match(failure, /build_testing/);
});

test("telegram notifier sends message through bot api", async () => {
  let called = false;
  process.env.TELEGRAM_BOT_TOKEN = "bot-token";

  await sendTelegramMessage({
    chatId: "1001",
    text: "hello",
    fetchImpl: async (url, options) => {
      called = true;
      assert.match(url, /bot-token/);
      assert.equal(options.method, "POST");
      return {
        ok: true,
        async json() {
          return { ok: true };
        }
      };
    }
  });

  assert.equal(called, true);
});

test("task processor notifies failure when build fails", async () => {
  const created = postTask({
    source: "telegram",
    requirement_text: "故意讓 build 失敗",
    requester_id: "u5"
  });
  const taskId = created.data.task_id;
  let notified = false;
  let captured = null;

  const processor = createTaskProcessor({
    runAiCoding: async () => ({}),
    runBuildValidation: async () => ({ success: false, errorLog: "lint error" }),
    runGitPush: async () => ({ branch: "unused", commit_sha: "unused" }),
    runDeploy: async () => ({ status: "unused", url: null }),
    notify: async (task, payload) => {
      notified = true;
      captured = { task, payload };
    }
  });

  const result = await processor.process(taskId);
  assert.equal(result.ok, false);
  assert.equal(notified, true);
  assert.equal(captured.payload.errorCode, "BUILD_VALIDATION_FAILED");
});

test("telegram task notifier sends success and failure to requester chat", async () => {
  const sent = [];
  const notifier = createTelegramTaskNotifier({
    sendMessage: async ({ chatId, text }) => {
      sent.push({ chatId, text });
      return { ok: true };
    }
  });

  await notifier(
    { id: "task-ok", requester_id: "3001", commit_sha: "sha1" },
    { ok: true, url: "https://demo.vercel.app" }
  );
  await notifier(
    { id: "task-fail", requester_id: "3002", retry_count: 2 },
    { ok: false, failedStage: "build_testing", errorCode: "BUILD_VALIDATION_FAILED", retryCount: 2 }
  );

  assert.equal(sent.length, 2);
  assert.equal(sent[0].chatId, "3001");
  assert.match(sent[0].text, /開發完成/);
  assert.equal(sent[1].chatId, "3002");
  assert.match(sent[1].text, /開發失敗/);
});

test("runtime dispatches webhook-created task into processor", async () => {
  process.env.TELEGRAM_WEBHOOK_SECRET = "runtime-secret";
  const processed = [];
  const runtime = createTaskExecutionRuntime({
    processTask: async (taskId) => {
      processed.push(taskId);
    }
  });

  const response = routeRequest(
    "POST",
    "/webhooks/telegram",
    { message: { text: "新增 FAQ 區塊", from: { id: 55 } } },
    { "x-telegram-bot-api-secret-token": "runtime-secret" },
    { runtime }
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.ok, true);
  assert.equal(processed.length, 1);
  assert.equal(processed[0], response.body.data.task_id);
});

test("build validator runs ci pipeline commands in order", async () => {
  const executed = [];
  const validator = createBuildValidator({
    runCommand: async (command, args) => {
      executed.push(`${command} ${args.join(" ")}`);
      return { exitCode: 0, stdout: "", stderr: "" };
    }
  });

  const result = await validator.validate({ repo: "fixed-repository" });
  assert.equal(result.success, true);
  assert.deepEqual(executed, [
    "npm ci",
    "npm run lint",
    "npm run build",
    "npm test"
  ]);
  assert.equal(Array.isArray(result.commandResults), true);
  assert.equal(result.commandResults.every((r) => typeof r.exit_code === "number"), true);
});

test("git manager returns branch and commit after push sequence", async () => {
  const executed = [];
  const gitManager = createGitManager({
    runCommand: async (command, args) => {
      executed.push(`${command} ${args.join(" ")}`.trim());
      if (args[0] === "rev-parse") {
        return { exitCode: 0, stdout: "deadbeef\n", stderr: "" };
      }
      if (args[0] === "diff") {
        return { exitCode: 0, stdout: "backend/src/index.js\n", stderr: "" };
      }
      return { exitCode: 0, stdout: "", stderr: "" };
    }
  });

  const result = await gitManager.pushTaskChanges({
    id: "task-77",
    requirement_text: "新增 Hero Section"
  });

  assert.equal(result.commit_sha, "deadbeef");
  assert.match(result.branch, /^task\/task-77-/);
  assert.equal(executed.includes("git push -u origin HEAD"), true);
  assert.equal(Array.isArray(result.commandResults), true);
  assert.equal(result.commandResults.some((r) => r.command === "git push -u origin HEAD"), true);
});

test("git manager returns noop when no staged changes", async () => {
  const executed = [];
  const gitManager = createGitManager({
    runCommand: async (_command, args) => {
      executed.push(`git ${args.join(" ")}`);
      if (args[0] === "diff") {
        return { exitCode: 0, stdout: "", stderr: "" };
      }
      return { exitCode: 0, stdout: "", stderr: "" };
    }
  });

  const result = await gitManager.pushTaskChanges({
    id: "task-noop",
    requirement_text: "noop"
  });

  assert.equal(result.noop, true);
  assert.equal(executed.includes("git commit -m feat: implement task task-noop"), false);
  assert.equal(executed.includes("git push -u origin HEAD"), false);
});

test("task processor completes when git step is noop", async () => {
  const created = postTask({
    source: "telegram",
    requirement_text: "noop case",
    requester_id: "u-noop"
  });
  const taskId = created.data.task_id;
  let notifyPayload = null;

  const processor = createTaskProcessor({
    runAiCoding: async () => ({}),
    runBuildValidation: async () => ({ success: true }),
    runGitPush: async () => ({ noop: true, commandResults: [] }),
    runDeploy: async () => ({ ok: true, status: "success", url: "unused" }),
    notify: async (_task, payload) => {
      notifyPayload = payload;
    }
  });

  const result = await processor.process(taskId);
  assert.equal(result.ok, true);
  assert.equal(notifyPayload.noop, true);

  const fetched = getTaskById(taskId);
  assert.equal(fetched.data.status, "completed");
});

test("deployment callback requires shared token", () => {
  process.env.DEPLOY_CALLBACK_TOKEN = "deploy-secret";
  const created = postTask({
    source: "telegram",
    requirement_text: "deploy token test",
    requester_id: "u9"
  });

  const denied = routeRequest(
    "POST",
    `/api/deployments/${created.data.task_id}/callback`,
    { status: "success", url: "https://demo.vercel.app" },
    { "x-deploy-callback-token": "wrong-token" }
  );
  assert.equal(denied.statusCode, 401);
  assert.equal(denied.body.ok, false);

  const accepted = routeRequest(
    "POST",
    `/api/deployments/${created.data.task_id}/callback`,
    { status: "success", url: "https://demo.vercel.app" },
    { "x-deploy-callback-token": "deploy-secret" }
  );
  assert.equal(accepted.statusCode, 200);
  assert.equal(accepted.body.ok, true);
});

test("deploy manager waits until callback event arrives", async () => {
  const manager = createDeployManager({
    now: () => Date.now(),
    sleep: async () => {},
    fetchLatestEvent: (taskId) => {
      if (taskId !== "task-deploy") return null;
      return { status: "success", url: "https://cb.vercel.app", healthcheck_result: "ok" };
    }
  });

  const result = await manager.trigger({ id: "task-deploy" });
  assert.equal(result.ok, true);
  assert.equal(result.status, "success");
  assert.equal(result.url, "https://cb.vercel.app");
});

test("task processor marks deploy timeout as failed and notifies", async () => {
  const created = postTask({
    source: "telegram",
    requirement_text: "deploy timeout",
    requester_id: "u-timeout"
  });
  const taskId = created.data.task_id;
  let notifyPayload = null;

  const processor = createTaskProcessor({
    runAiCoding: async () => ({}),
    runBuildValidation: async () => ({ success: true }),
    runGitPush: async () => ({ branch: `task/${taskId}-timeout`, commit_sha: "sha-timeout" }),
    runDeploy: async () => ({ ok: false, status: "timeout", url: null }),
    notify: async (_task, payload) => {
      notifyPayload = payload;
    }
  });

  const result = await processor.process(taskId);
  assert.equal(result.ok, false);
  assert.equal(result.error_code, "DEPLOYMENT_FAILED");
  assert.equal(notifyPayload.errorCode, "DEPLOYMENT_FAILED");

  const fetched = getTaskById(taskId);
  assert.equal(fetched.data.status, "failed");
  assert.equal(fetched.data.last_error_code, "DEPLOYMENT_FAILED");
});

test("ai executor writes runtime artifact by default", async () => {
  const executor = createAiExecutor({ baseDir: process.cwd() });
  const result = await executor.execute({
    id: "task-ai-1",
    source: "telegram",
    requirement_text: "建立測試內容",
    requester_id: "u-ai"
  });
  assert.equal(Array.isArray(result.changed_files), true);
  assert.equal(result.changed_files.some((x) => x.includes("task-ai-1.md")), true);
  assert.equal(result.changed_files.some((x) => x.includes("task-ai-1.prompt.md")), true);
});

test("ai executor runs AI_CODING_COMMAND with prompt file", async () => {
  let receivedArgs = null;
  process.env.AI_CODING_COMMAND = "fake-ai";
  const executor = createAiExecutor({
    baseDir: process.cwd(),
    runCommand: async (command, args) => {
      receivedArgs = { command, args };
      return { exitCode: 0, stdout: "ok", stderr: "" };
    }
  });

  const result = await executor.execute({
    id: "task-ai-2",
    source: "telegram",
    requirement_text: "建立會員頁",
    requester_id: "u-ai2"
  });

  assert.equal(receivedArgs.command, "fake-ai");
  assert.equal(receivedArgs.args[0], "--task-file");
  assert.equal(Array.isArray(result.changed_files), true);
});

test("ai executor returns clear error summary on command failure", async () => {
  process.env.AI_CODING_COMMAND = "fake-ai-fail";
  const executor = createAiExecutor({
    baseDir: process.cwd(),
    runCommand: async () => ({
      exitCode: 1,
      stdout: "",
      stderr: "AI process crashed with code 13"
    })
  });

  await assert.rejects(
    () =>
      executor.execute({
        id: "task-ai-3",
        source: "telegram",
        requirement_text: "fail case",
        requester_id: "u-ai3"
      }),
    /AI coding command failed/
  );
});
