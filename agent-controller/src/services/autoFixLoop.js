export async function runAutoFixLoop({ maxRetries, validateBuild, fixWithAi }) {
  let retries = 0;

  while (retries < maxRetries) {
    const result = await validateBuild();
    if (result.success) {
      return { success: true, retries, lastError: null };
    }

    retries += 1;
    await fixWithAi(result.errorLog, retries);
  }

  const finalAttempt = await validateBuild();
  if (finalAttempt.success) {
    return { success: true, retries, lastError: null };
  }

  return {
    success: false,
    retries,
    lastError: finalAttempt.errorLog
  };
}
