export function createTaskExecutionRuntime({ processTask }) {
  return {
    dispatch(taskId) {
      return processTask(taskId);
    }
  };
}
