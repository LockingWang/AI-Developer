const ALLOWED_COMMANDS = ["git", "npm", "node"];

export function isAllowedCommand(command) {
  const root = command.trim().split(/\s+/)[0];
  return ALLOWED_COMMANDS.includes(root);
}

export function enforceStagingOnly(environment) {
  if (environment !== "staging") {
    const error = new Error("Only staging deployment is allowed for AI agent");
    error.code = "SECURITY_POLICY_BLOCKED";
    throw error;
  }
}

export const SecretPolicy = Object.freeze({
  SOURCES: ["GITHUB_SECRETS", "VERCEL_ENV"],
  PRODUCTION_ACCESS: false
});
