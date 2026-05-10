# Chat UI for LangSmithFoo

Date: 2026-05-10

## Overview

为现有 deepagents 项目添加 Web Chat UI，支持多轮对话、Agent 中间步骤可视化、会话管理和历史持久化。

## Architecture

```
浏览器 (React SPA)
  ├── Sidebar: 会话列表、新建/删除
  └── ChatArea: 消息气泡 + Agent 步骤卡片 + 输入框
        │ SSE (流式) + REST
Express Server (:3000)
  ├── API Routes: /api/sessions, /api/sessions/:id/chat
  ├── AgentService: deepagents + ChatDeepSeek, streamEvents()
  └── Store: JSON file persistence (data/sessions/, data/messages/)
```

单端口服务，Express 同时提供 API 和 React 静态文件。

## Data Model

```
Session { id, title, createdAt, updatedAt }
Message { id, sessionId, role: "user"|"assistant", content, steps: AgentStep[], createdAt }
AgentStep { type: "tool_call"|"tool_result"|"subagent", label, detail, timestamp }
```

存储：`data/sessions/{id}.json` + `data/messages/{sessionId}.json`。

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/sessions | 列表 |
| POST | /api/sessions | 新建 |
| DELETE | /api/sessions/:id | 删除 |
| GET | /api/sessions/:id/messages | 历史 |
| POST | /api/sessions/:id/chat | 发送消息 (SSE) |

SSE 事件流：`step` (中间步骤) → `token` (逐 token 文本) → `done` (完成，含 messageId)

## Frontend Components

- **App** — 顶层布局，管理当前 sessionId
- **Sidebar** — 会话列表，新建/切换/删除
- **ChatArea** — 消息列表 + 输入框
- **MessageBubble** — 单条消息，user/assistant 不同样式
- **AgentSteps** — 可折叠的步骤卡片列表
- **Input** — 文本输入 + 发送按钮

## Tech Stack

- React (client-side rendering, bundled by esbuild)
- Express (server + API)
- SSE (server → client streaming)
- JSON files (persistence)
- CSS modules or plain CSS (minimal styling)

## Key Behaviors

- 发送消息后 SSE 连接打开，step 和 token 实时追加到 UI
- `done` 事件触发后将完整消息写入 JSON 文件
- 侧边栏按 updatedAt 倒序排列
- 页面首次加载不自动创建 session，显示空状态引导新建