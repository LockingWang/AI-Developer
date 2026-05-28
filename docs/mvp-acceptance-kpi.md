# MVP Acceptance and KPI

## Definition of Done
For input `新增首頁 Hero Section`, the system must:
1. Create task and branch.
2. Complete AI code changes.
3. Pass `npm run lint`, `npm run build`, `npm test`.
4. Push branch to GitHub.
5. Deploy to Vercel staging through GitHub Actions.
6. Send Telegram message containing deploy URL and task ID.

## Failure Handling
- Return `task_id`, `error_code`, `failed_stage`, `retry_count`.
- Retry limit for auto-fix: `3`.

## KPI (Phase 1)
- Task success rate (24h) >= 70%.
- Median task lead time <= 15 minutes.
- Auto-fix recovery rate >= 40%.
- Staging deployment success rate >= 90%.
