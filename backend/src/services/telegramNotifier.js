export function formatSuccessNotification({ taskId, commitSha, deployUrl }) {
  return [
    "✅ 開發完成",
    "",
    `任務編號：${taskId}`,
    `Commit：${commitSha}`,
    `測試網址：${deployUrl}`
  ].join("\n");
}

export function formatFailureNotification({ taskId, failedStage, errorCode, retryCount }) {
  return [
    "❌ 開發失敗",
    "",
    `任務編號：${taskId}`,
    `失敗階段：${failedStage}`,
    `錯誤碼：${errorCode}`,
    `重試次數：${retryCount}`
  ].join("\n");
}

export async function sendTelegramMessage({ chatId, text, fetchImpl = fetch }) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is required");
  }

  const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify({
      chat_id: chatId,
      text
    })
  });

  if (!response.ok) {
    throw new Error("Failed to send telegram message");
  }

  return response.json();
}
