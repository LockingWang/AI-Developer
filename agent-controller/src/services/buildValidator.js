import { runCommand as defaultRunCommand } from "./commandExecutor.js";

const COMMANDS = [
  ["npm", ["ci"]],
  ["npm", ["run", "lint"]],
  ["npm", ["run", "build"]],
  ["npm", ["test"]]
];

export function createBuildValidator({ runCommand = defaultRunCommand } = {}) {
  return {
    async validate(task) {
      const commandResults = [];
      for (const [command, args] of COMMANDS) {
        const result = await runCommand(command, args, {
          cwd: task.repo_path ?? process.cwd()
        });
        commandResults.push({
          command: `${command} ${args.join(" ")}`,
          exit_code: result.exitCode
        });
        if (result.exitCode !== 0) {
          return {
            success: false,
            errorLog: result.stderr || result.stdout || `${command} ${args.join(" ")} failed`,
            failedCommand: `${command} ${args.join(" ")}`,
            commandResults
          };
        }
      }

      return { success: true, commandResults };
    }
  };
}
