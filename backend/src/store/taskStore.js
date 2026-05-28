import { randomUUID } from "node:crypto";
import { TaskStatus } from "../domain/taskStateMachine.js";

const tasks = new Map();
const taskLogs = [];
const deploymentEvents = [];

export function createTask({ source, requesterId, requirementText, normalizedPrompt, repo }) {
  const id = randomUUID();
  const task = {
    id,
    source,
    requester_id: requesterId,
    requirement_text: requirementText,
    normalized_prompt: normalizedPrompt,
    status: TaskStatus.RECEIVED,
    stage: TaskStatus.RECEIVED,
    retry_count: 0,
    max_retries: 3,
    repo,
    branch: null,
    commit_sha: null,
    deploy_url: null,
    last_error_code: null,
    last_error_message: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    completed_at: null
  };
  tasks.set(id, task);
  return task;
}

export function getTask(taskId) {
  return tasks.get(taskId) ?? null;
}

export function updateTask(taskId, patch) {
  const current = getTask(taskId);
  if (!current) return null;
  const next = { ...current, ...patch, updated_at: new Date().toISOString() };
  tasks.set(taskId, next);
  return next;
}

export function addTaskLog(entry) {
  taskLogs.push({ id: randomUUID(), created_at: new Date().toISOString(), ...entry });
}

export function getTaskLogs(taskId, { limit, offset } = {}) {
  const filtered = taskLogs.filter((entry) => entry.task_id === taskId);
  const safeOffset = Number.isInteger(offset) && offset > 0 ? offset : 0;
  const safeLimit = Number.isInteger(limit) && limit > 0 ? limit : filtered.length;
  return {
    total: filtered.length,
    logs: filtered.slice(safeOffset, safeOffset + safeLimit)
  };
}

export function addDeploymentEvent(event) {
  deploymentEvents.push({ id: randomUUID(), created_at: new Date().toISOString(), ...event });
}

export function getLatestDeploymentEvent(taskId) {
  for (let i = deploymentEvents.length - 1; i >= 0; i -= 1) {
    if (deploymentEvents[i].task_id === taskId) {
      return deploymentEvents[i];
    }
  }
  return null;
}

export function dumpStore() {
  return {
    tasks: Array.from(tasks.values()),
    task_logs: taskLogs,
    deployment_events: deploymentEvents
  };
}
