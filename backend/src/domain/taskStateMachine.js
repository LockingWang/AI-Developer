export const TaskStatus = Object.freeze({
  RECEIVED: "received",
  QUEUED: "queued",
  RUNNING: "running",
  AI_CODING: "ai_coding",
  BUILD_TESTING: "build_testing",
  AUTO_FIXING: "auto_fixing",
  GIT_PUSHING: "git_pushing",
  DEPLOYING: "deploying",
  NOTIFYING: "notifying",
  COMPLETED: "completed",
  FAILED: "failed"
});

const TRANSITIONS = Object.freeze({
  [TaskStatus.RECEIVED]: [TaskStatus.QUEUED],
  [TaskStatus.QUEUED]: [TaskStatus.RUNNING],
  [TaskStatus.RUNNING]: [TaskStatus.AI_CODING, TaskStatus.FAILED],
  [TaskStatus.AI_CODING]: [TaskStatus.BUILD_TESTING, TaskStatus.FAILED],
  [TaskStatus.BUILD_TESTING]: [TaskStatus.GIT_PUSHING, TaskStatus.AUTO_FIXING, TaskStatus.FAILED],
  [TaskStatus.AUTO_FIXING]: [TaskStatus.BUILD_TESTING, TaskStatus.FAILED],
  [TaskStatus.GIT_PUSHING]: [TaskStatus.DEPLOYING, TaskStatus.NOTIFYING, TaskStatus.FAILED],
  [TaskStatus.DEPLOYING]: [TaskStatus.NOTIFYING, TaskStatus.FAILED],
  [TaskStatus.NOTIFYING]: [TaskStatus.COMPLETED, TaskStatus.FAILED],
  [TaskStatus.COMPLETED]: [],
  [TaskStatus.FAILED]: []
});

export function canTransit(fromStatus, toStatus) {
  const allowed = TRANSITIONS[fromStatus] ?? [];
  return allowed.includes(toStatus);
}

export function transitOrThrow(fromStatus, toStatus) {
  if (!canTransit(fromStatus, toStatus)) {
    throw new Error(`Invalid transition: ${fromStatus} -> ${toStatus}`);
  }
  return toStatus;
}
