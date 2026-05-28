import { randomUUID } from "node:crypto";

function nowIso() {
  return new Date().toISOString();
}

export function ok(data, traceId = randomUUID()) {
  return {
    ok: true,
    data,
    trace_id: traceId,
    timestamp: nowIso()
  };
}

export function fail(error, traceId = randomUUID()) {
  return {
    ok: false,
    error: {
      code: error.code,
      message: error.message,
      detail: error.detail
    },
    trace_id: traceId,
    timestamp: nowIso()
  };
}
