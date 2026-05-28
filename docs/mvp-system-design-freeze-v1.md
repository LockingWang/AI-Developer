# AI Agent 自動開發平台 MVP 系統設計凍結版 v1

## 1. 凍結範圍
- 單一固定 repo。
- 單 Agent（Claude Code）。
- 只允許 staging（Vercel）。
- Production deploy 必須人工批准，不在 MVP 自動流程。

## 2. 核心流程
1. Telegram Webhook 收到需求，建立任務。
2. Task Manager 將任務推入佇列，轉交 Agent Controller。
3. Agent Controller 依序執行 Prompt Builder -> AI Executor -> Build Validator。
4. Build fail 則進入 Auto Fix Loop，最多 3 次。
5. 成功後 Git push，觸發 GitHub Actions 部署 Vercel staging。
6. 通知服務回傳結果與網址到 Telegram。

## 3. 元件責任
- `backend`: webhook、任務 API、狀態查詢、通知 API。
- `agent-controller`: AI 執行、build 驗證、修復重試、部署前安全檢查。
- `infra`: CI/CD workflow 與部署環境配置。
- `docs`: 規格、API 契約、安全基線、故障處理。

## 4. 非目標
- Multi-agent 任務拆分。
- 動態指定多 repo。
- 自動 production deploy。
