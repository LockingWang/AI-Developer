# MVP Flow and State

```mermaid
flowchart TD
  mobileUser[MobileTelegramUser] --> telegramBot[TelegramBot]
  telegramBot --> webhookApi[WebhookApi]
  webhookApi --> taskManager[TaskManager]
  taskManager --> promptBuilder[PromptBuilder]
  promptBuilder --> aiExecutor[AiExecutor]
  aiExecutor --> buildValidator[BuildValidator]
  buildValidator -->|pass| gitManager[GitManager]
  buildValidator -->|fail| autoFixLoop[AutoFixLoop]
  autoFixLoop --> buildValidator
  gitManager --> githubActions[GithubActions]
  githubActions --> vercelStaging[VercelStaging]
  vercelStaging --> notifyService[NotifyService]
  notifyService --> mobileUser
```

```mermaid
stateDiagram-v2
  [*] --> received
  received --> queued
  queued --> running
  running --> aiCoding
  aiCoding --> buildTesting
  buildTesting --> gitPushing: pass
  buildTesting --> autoFixing: fail
  autoFixing --> buildTesting: retryAvailable
  autoFixing --> failed: retryExceeded
  gitPushing --> deploying
  deploying --> notifying
  notifying --> completed
  failed --> [*]
  completed --> [*]
```
