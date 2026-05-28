import {
  formatSuccessNotification,
  formatFailureNotification,
  sendTelegramMessage
} from "../../../backend/src/services/telegramNotifier.js";

export function createTelegramTaskNotifier({ sendMessage = sendTelegramMessage } = {}) {
  return async function notifyTask(task, payload) {
    const chatId = String(task.requester_id ?? "");
    if (!chatId) {
      return;
    }

    if (payload?.ok === false) {
      const text = formatFailureNotification({
        taskId: task.id,
        failedStage: payload.failedStage ?? task.stage ?? "unknown",
        errorCode: payload.errorCode ?? task.last_error_code ?? "UNKNOWN_ERROR",
        retryCount: payload.retryCount ?? task.retry_count ?? 0
      });
      await sendMessage({ chatId, text });
      return;
    }

    const text = formatSuccessNotification({
      taskId: task.id,
      commitSha: task.commit_sha ?? "n/a",
      deployUrl: payload?.url ?? task.deploy_url ?? "n/a"
    });
    await sendMessage({ chatId, text });
  };
}
