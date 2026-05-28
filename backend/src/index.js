import http from "node:http";
import { routeRequest } from "./http/server.js";
import { createDefaultRuntime } from "./runtime/createDefaultRuntime.js";

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      if (!raw) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

export function createServer() {
  const runtime = createDefaultRuntime();
  return http.createServer(async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const headers = req.headers ?? {};
      const result = routeRequest(req.method ?? "GET", req.url ?? "/", body, headers, { runtime });
      res.statusCode = result.statusCode;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(result.body));
    } catch (error) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          ok: false,
          error: {
            code: "TASK_INVALID_INPUT",
            message: error.message
          }
        })
      );
    }
  });
}

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? 3000);
  const server = createServer();
  server.listen(port, () => {
    console.log(`MVP backend listening on :${port}`);
  });
}
