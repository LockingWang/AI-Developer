import { getLatestDeploymentEvent } from "../../../backend/src/store/taskStore.js";

function defaultNow() {
  return Date.now();
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createDeployManager({
  fetchLatestEvent = getLatestDeploymentEvent,
  sleep = defaultSleep,
  now = defaultNow,
  pollIntervalMs = 1000,
  timeoutMs = 120000
} = {}) {
  return {
    async trigger(task) {
      const startedAt = now();
      while (now() - startedAt < timeoutMs) {
        const event = fetchLatestEvent(task.id);
        if (event) {
          return {
            ok: event.status === "success",
            status: event.status ?? "unknown",
            url: event.url ?? null,
            healthcheck_result: event.healthcheck_result ?? null
          };
        }
        await sleep(pollIntervalMs);
      }

      return {
        ok: false,
        status: "timeout",
        url: null,
        healthcheck_result: null
      };
    }
  };
}
