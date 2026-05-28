import { PlatformError, ErrorCodes } from "../domain/errors.js";

export function validateCreateTaskBody(body) {
  if (!body || typeof body !== "object") {
    throw new PlatformError(ErrorCodes.TASK_INVALID_INPUT, "Body must be an object");
  }

  const required = ["source", "requirement_text", "requester_id"];
  for (const key of required) {
    if (!body[key] || typeof body[key] !== "string") {
      throw new PlatformError(ErrorCodes.TASK_INVALID_INPUT, `Missing or invalid field: ${key}`);
    }
  }

  return {
    source: body.source,
    requirementText: body.requirement_text,
    requesterId: body.requester_id
  };
}
