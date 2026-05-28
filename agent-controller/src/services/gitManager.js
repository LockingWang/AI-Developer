import { runCommand as defaultRunCommand } from "./commandExecutor.js";

function slugify(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "task";
}

async function ensureSuccess(result, stepName) {
  if (result.exitCode !== 0) {
    throw new Error(`${stepName} failed: ${result.stderr || result.stdout}`);
  }
}

export function createGitManager({ runCommand = defaultRunCommand } = {}) {
  return {
    async pushTaskChanges(task) {
      const branch = `task/${task.id}-${slugify(task.requirement_text)}`;
      const cwd = task.repo_path ?? process.cwd();
      const commandResults = [];

      async function runGit(args, stepName) {
        const result = await runCommand("git", args, { cwd });
        commandResults.push({
          command: `git ${args.join(" ")}`,
          exit_code: result.exitCode
        });
        await ensureSuccess(result, stepName);
        return result;
      }

      await runGit(["checkout", "-b", branch], "git checkout");
      await runGit(["add", "."], "git add");
      const stagedDiff = await runGit(["diff", "--cached", "--name-only"], "git diff");
      if (!stagedDiff.stdout.trim()) {
        return {
          noop: true,
          branch,
          commit_sha: null,
          commandResults
        };
      }
      await runGit(["commit", "-m", `feat: implement task ${task.id}`], "git commit");
      await runGit(["push", "-u", "origin", "HEAD"], "git push");

      const shaResult = await runGit(["rev-parse", "--short", "HEAD"], "git rev-parse");

      return {
        branch,
        commit_sha: shaResult.stdout.trim(),
        commandResults
      };
    }
  };
}
