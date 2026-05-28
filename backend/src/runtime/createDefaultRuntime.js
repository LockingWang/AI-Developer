import { createTaskExecutionRuntime } from "./taskRuntime.js";
import { createTaskProcessor } from "../../../agent-controller/src/services/taskProcessor.js";
import { createTelegramTaskNotifier } from "../../../agent-controller/src/services/telegramTaskNotifier.js";
import { createBuildValidator } from "../../../agent-controller/src/services/buildValidator.js";
import { createGitManager } from "../../../agent-controller/src/services/gitManager.js";
import { createDeployManager } from "../../../agent-controller/src/services/deployManager.js";
import { createAiExecutor } from "../../../agent-controller/src/services/aiExecutor.js";

function createDefaultProcessor() {
  const aiExecutor = createAiExecutor();
  const buildValidator = createBuildValidator();
  const gitManager = createGitManager();
  const deployManager = createDeployManager();

  return createTaskProcessor({
    runAiCoding: async (task) => aiExecutor.execute(task),
    runBuildValidation: async (task) => buildValidator.validate(task),
    runGitPush: async (task) => gitManager.pushTaskChanges(task),
    runDeploy: async (task) => deployManager.trigger(task),
    notify: createTelegramTaskNotifier()
  });
}

export function createDefaultRuntime() {
  const processor = createDefaultProcessor();
  return createTaskExecutionRuntime({
    processTask: async (taskId) => processor.process(taskId)
  });
}
