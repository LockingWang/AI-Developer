# MVP Security Guardrails

## Deployment Boundaries
- AI automation only targets `staging`.
- Production deployment is never triggered by AI flow.

## Secret Management
- Secrets must come from `GitHub Secrets` and `Vercel Environment Variables`.
- No plaintext tokens in code, commits, or logs.

## Command Execution Policy
- Allowlist shell roots: `git`, `npm`, `node`.
- Block destructive or out-of-scope commands.

## Repo Isolation
- Agent can only operate inside the configured target repository.
- Branch naming rule: `task/<task_id>-<slug>`.

## Traceability
- Every API response includes `trace_id`.
- Task lifecycle logs record stage transitions, errors, and retries.

## Required Environment Variables
- `TELEGRAM_WEBHOOK_SECRET` for webhook signature verification.
- `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` for staging deploy workflow.
