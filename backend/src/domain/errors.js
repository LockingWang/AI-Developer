export const ErrorCodes = Object.freeze({
  TASK_INVALID_INPUT: "TASK_INVALID_INPUT",
  TASK_NOT_FOUND: "TASK_NOT_FOUND",
  AGENT_EXECUTION_FAILED: "AGENT_EXECUTION_FAILED",
  BUILD_VALIDATION_FAILED: "BUILD_VALIDATION_FAILED",
  AUTO_FIX_RETRY_EXCEEDED: "AUTO_FIX_RETRY_EXCEEDED",
  GIT_PUSH_FAILED: "GIT_PUSH_FAILED",
  DEPLOYMENT_FAILED: "DEPLOYMENT_FAILED",
  SECURITY_POLICY_BLOCKED: "SECURITY_POLICY_BLOCKED"
});

export class PlatformError extends Error {
  constructor(code, message, detail = undefined) {
    super(message);
    this.name = "PlatformError";
    this.code = code;
    this.detail = detail;
  }
}
