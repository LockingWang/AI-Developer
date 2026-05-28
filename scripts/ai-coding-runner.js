#!/usr/bin/env node

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

function parseArgs(argv) {
  const args = { taskFile: "", taskId: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--task-file") {
      args.taskFile = argv[i + 1] ?? "";
      i += 1;
    } else if (token === "--task-id") {
      args.taskId = argv[i + 1] ?? "";
      i += 1;
    }
  }
  return args;
}

async function main() {
  const { taskFile, taskId } = parseArgs(process.argv.slice(2));
  if (!taskFile || !taskId) {
    console.error("Usage: ai-coding-runner --task-file <path> --task-id <id>");
    process.exit(2);
  }

  const prompt = await readFile(taskFile, "utf8");
  const outputDir = path.join(process.cwd(), "agent-controller", "runtime-output");
  await mkdir(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `${taskId}.md`);

  const result = [
    "# AI Coding Runner Result",
    "",
    `Task ID: ${taskId}`,
    `Generated At: ${new Date().toISOString()}`,
    "",
    "## Prompt Snapshot",
    "",
    prompt
  ].join("\n");

  await writeFile(outputPath, result, "utf8");
  process.stdout.write(`Generated ${outputPath}\n`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
