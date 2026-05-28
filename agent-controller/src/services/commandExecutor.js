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

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("close", (code) => {
      resolve({
        exitCode: code ?? 1,
        stdout,
        stderr
      });
    });
    child.on("error", (error) => {
      resolve({
        exitCode: 1,
        stdout,
        stderr: `${stderr}\n${error.message}`.trim()
      });
    });
  });
}
