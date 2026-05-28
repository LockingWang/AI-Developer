import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { runCommand as defaultRunCommand } from "./commandExecutor.js";

function buildTaskPrompt(task) {
  return [
    `Task ID: ${task.id}`,
    `Source: ${task.source}`,
    `Requirement: ${task.requirement_text}`,
    `Requester: ${task.requester_id}`
  ].join("\n");
}

export function createAiExecutor({ runCommand = defaultRunCommand, baseDir = process.cwd() } = {}) {
  return {
    async execute(task) {
      const prompt = buildTaskPrompt(task);
      const outputDir = path.join(baseDir, "agent-controller", "runtime-output");
      await mkdir(outputDir, { recursive: true });
      const promptPath = path.join(outputDir, `${task.id}.prompt.md`);
      await writeFile(promptPath, `# AI Task Prompt\n\n${prompt}\n`, "utf8");

      const command = process.env.AI_CODING_COMMAND;
      if (command) {
        const timeoutMs = Number.parseInt(process.env.AI_CODING_TIMEOUT_MS ?? "120000", 10);
        const result = await runCommand(
          command,
          ["--task-file", promptPath, "--task-id", task.id],
          { cwd: task.repo_path ?? baseDir, timeoutMs }
        );
        if (result.exitCode !== 0) {
          const summary = (result.stderr || result.stdout || "unknown error").slice(0, 1200);
          throw new Error(`AI coding command failed: ${summary}`);
        }
        const outputPath = path.join(outputDir, `${task.id}.md`);
        const content = `# AI Task Command Output\n\n${(result.stdout || "AI command completed").slice(0, 4000)}\n`;
        await writeFile(outputPath, content, "utf8");
      } else {
        const outputPath = path.join(outputDir, `${task.id}.md`);
        const content = `# AI Task Output\n\n${prompt}\n`;
        await writeFile(outputPath, content, "utf8");
      }

      return {
        changed_files: [
          `agent-controller/runtime-output/${task.id}.prompt.md`,
          `agent-controller/runtime-output/${task.id}.md`
        ]
      };
    }
  };
}
