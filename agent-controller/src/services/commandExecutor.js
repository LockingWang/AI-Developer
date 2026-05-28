import { spawn } from "node:child_process";

function quoteArg(arg) {
  const text = String(arg);
  if (/[\s"]/g.test(text)) {
    return `"${text.replace(/"/g, '\\"')}"`;
  }
  return text;
}

export function runCommand(command, args = [], options = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      const commandLine = [command, ...args.map(quoteArg)].join(" ");
      child = spawn(commandLine, {
        cwd: options.cwd ?? process.cwd(),
        shell: true
      });
    } catch (error) {
      resolve({
        exitCode: 1,
        stdout: "",
        stderr: error.message
      });
      return;
    }

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let timeoutHandle = null;

    if (options.timeoutMs && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0) {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        try {
          child.kill();
        } catch {}
      }, options.timeoutMs);
    }

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("close", (code) => {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      resolve({
        exitCode: timedOut ? 124 : (code ?? 1),
        stdout,
        stderr: timedOut ? `${stderr}\nCommand timed out`.trim() : stderr
      });
    });
    child.on("error", (error) => {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      resolve({
        exitCode: 1,
        stdout,
        stderr: `${stderr}\n${error.message}`.trim()
      });
    });
  });
}
