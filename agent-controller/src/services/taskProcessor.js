import { TaskStatus, transitOrThrow } from "../../../backend/src/domain/taskStateMachine.js";
import { ErrorCodes } from "../../../backend/src/domain/errors.js";
import { getTask, updateTask, addTaskLog } from "../../../backend/src/store/taskStore.js";

function mark(taskId, fromStatus, toStatus, patch = {}) {
  transitOrThrow(fromStatus, toStatus);
  return updateTask(taskId, { status: toStatus, stage: toStatus, ...patch });
}

function appendCommandLogs(taskId, stage, result) {
  for (const item of result?.commandResults ?? []) {
    addTaskLog({
      task_id: taskId,
      stage,
      level: item.exit_code === 0 ? "info" : "error",
      message: "command_result",
      command: item.command,
      exit_code: item.exit_code,
      payload_json: JSON.stringify(item)
    });
  }
}

async function runStage(taskId, stage, runner) {
  const startedAt = Date.now();
  addTaskLog({
    task_id: taskId,
    stage,
    level: "info",
    message: "stage_started",
    payload_json: JSON.stringify({ started_at: new Date(startedAt).toISOString() })
  });
  try {
    const result = await runner();
    addTaskLog({
      task_id: taskId,
      stage,
      level: "info",
      message: "stage_finished",
      exit_code: 0,
      payload_json: JSON.stringify({
        elapsed_ms: Date.now() - startedAt,
        success: true
      })
    });
    return result;
  } catch (error) {
    addTaskLog({
      task_id: taskId,
      stage,
      level: "error",
      message: "stage_failed",
      exit_code: 1,
      payload_json: JSON.stringify({
        elapsed_ms: Date.now() - startedAt,
        success: false,
        error: error.message
      })
    });
    throw error;
  }
}

async function safeNotify(taskId, task, payload, notify) {
  try {
    await notify(task, payload);
  } catch (error) {
    addTaskLog({
      task_id: taskId,
      stage: TaskStatus.NOTIFYING,
      level: "error",
      message: "notify_failed",
      exit_code: 1,
      payload_json: JSON.stringify({ error: error.message })
    });
  }
}

export function createTaskProcessor(deps) {
  const {
    runAiCoding,
    runBuildValidation,
    runGitPush,
    runDeploy,
    notify
  } = deps;

  return {
    async process(taskId) {
      let task = getTask(taskId);
      if (!task) {
        return { ok: false, error_code: ErrorCodes.TASK_NOT_FOUND };
      }

      task = mark(taskId, TaskStatus.RECEIVED, TaskStatus.QUEUED);
      task = mark(taskId, task.status, TaskStatus.RUNNING);
      task = mark(taskId, task.status, TaskStatus.AI_CODING);
      await runStage(taskId, TaskStatus.AI_CODING, async () => runAiCoding(task));

      task = mark(taskId, TaskStatus.AI_CODING, TaskStatus.BUILD_TESTING);
      const buildResult = await runStage(taskId, TaskStatus.BUILD_TESTING, async () =>
        runBuildValidation(task)
      );
      appendCommandLogs(taskId, TaskStatus.BUILD_TESTING, buildResult);
      if (!buildResult.success) {
        addTaskLog({
          task_id: taskId,
          stage: TaskStatus.BUILD_TESTING,
          level: "error",
          message: "Build validation failed",
          payload_json: JSON.stringify(buildResult)
        });
        updateTask(taskId, {
          last_error_code: ErrorCodes.BUILD_VALIDATION_FAILED,
          last_error_message: buildResult.errorLog ?? "build failed"
        });
        task = mark(taskId, TaskStatus.BUILD_TESTING, TaskStatus.FAILED);
        await safeNotify(taskId, task, {
          ok: false,
          errorCode: ErrorCodes.BUILD_VALIDATION_FAILED,
          failedStage: TaskStatus.BUILD_TESTING,
          retryCount: task.retry_count
        }, notify);
        return { ok: false, error_code: ErrorCodes.BUILD_VALIDATION_FAILED };
      }

      task = mark(taskId, TaskStatus.BUILD_TESTING, TaskStatus.GIT_PUSHING);
      const gitResult = await runStage(taskId, TaskStatus.GIT_PUSHING, async () => runGitPush(task));
      appendCommandLogs(taskId, TaskStatus.GIT_PUSHING, gitResult);
      if (gitResult.noop) {
        task = mark(taskId, TaskStatus.GIT_PUSHING, TaskStatus.NOTIFYING);
        await runStage(taskId, TaskStatus.NOTIFYING, async () =>
          safeNotify(taskId, task, { ok: true, noop: true, message: "no code changes" }, notify)
        );
        task = mark(taskId, TaskStatus.NOTIFYING, TaskStatus.COMPLETED, {
          completed_at: new Date().toISOString()
        });
        return { ok: true, task, noop: true };
      }
      updateTask(taskId, { branch: gitResult.branch, commit_sha: gitResult.commit_sha });

      task = mark(taskId, TaskStatus.GIT_PUSHING, TaskStatus.DEPLOYING);
      const deployResult = await runStage(taskId, TaskStatus.DEPLOYING, async () => runDeploy(task));
      const deployFailed =
        deployResult.ok === false ||
        deployResult.status === "failed" ||
        deployResult.status === "timeout";
      if (deployFailed) {
        updateTask(taskId, {
          last_error_code: ErrorCodes.DEPLOYMENT_FAILED,
          last_error_message: deployResult.status ?? "deployment failed"
        });
        task = mark(taskId, TaskStatus.DEPLOYING, TaskStatus.FAILED);
        await safeNotify(taskId, task, {
          ok: false,
          errorCode: ErrorCodes.DEPLOYMENT_FAILED,
          failedStage: TaskStatus.DEPLOYING,
          retryCount: task.retry_count
        }, notify);
        return { ok: false, error_code: ErrorCodes.DEPLOYMENT_FAILED };
      }
      updateTask(taskId, { deploy_url: deployResult.url });

      task = mark(taskId, TaskStatus.DEPLOYING, TaskStatus.NOTIFYING);
      await runStage(taskId, TaskStatus.NOTIFYING, async () =>
        safeNotify(taskId, task, deployResult, notify)
      );

      task = mark(taskId, TaskStatus.NOTIFYING, TaskStatus.COMPLETED, {
        completed_at: new Date().toISOString()
      });
      return { ok: true, task };
    }
  };
}
