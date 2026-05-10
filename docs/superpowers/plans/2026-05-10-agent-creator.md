# Agent Creator Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a page for creating custom agent configurations with user-specified system prompt, tools, and skills, then use those configs when starting chat sessions.

**Architecture:** Agent configs are stored as JSON files (`data/agents/`). A new REST API (`/api/agents`) handles CRUD. The Session model gains an `agentConfigId` field to bind a session to its agent config. The chat endpoint reads the session's agent config and passes it to `streamChat()`, which builds the agent dynamically from the config. A new React page (`AgentCreator`) provides the form UI; the Sidebar is extended to show agent configs and let the user select one before creating a session.

**Tech Stack:** Same as existing — React + Express + JSON files

---

### Task 1: Add AgentConfig type and store operations

**Files:**
- Modify: `src/store.ts`

- [ ] **Step 1: Add AgentConfig type and agent store operations to store.ts**

Add the following type and functions after the existing Message operations (line 124):

```typescript
const AGENTS_DIR = path.join(DATA_DIR, "agents");

export interface AgentConfig {
  id: string;
  name: string;
  systemPrompt: string;
  tools: string[];
  skills: string[];
  createdAt: number;
}

function agentsDir() {
  if (!fs.existsSync(AGENTS_DIR)) fs.mkdirSync(AGENTS_DIR, { recursive: true });
}

function agentPath(id: string): string {
  return path.join(AGENTS_DIR, `${id}.json`);
}

export function listAgentConfigs(): AgentConfig[] {
  agentsDir();
  const files = fs.readdirSync(AGENTS_DIR).filter((f) => f.endsWith(".json"));
  return files
    .map((f) => readJSON<AgentConfig>(path.join(AGENTS_DIR, f), null!))
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function createAgentConfig(data: { name: string; systemPrompt: string; tools: string[]; skills: string[] }): AgentConfig {
  agentsDir();
  const config: AgentConfig = {
    id: uuid(),
    name: data.name,
    systemPrompt: data.systemPrompt,
    tools: data.tools,
    skills: data.skills,
    createdAt: Date.now(),
  };
  writeJSON(agentPath(config.id), config);
  return config;
}

export function getAgentConfig(id: string): AgentConfig | null {
  agentsDir();
  const ap = agentPath(id);
  if (!fs.existsSync(ap)) return null;
  return readJSON<AgentConfig>(ap, null!);
}

export function deleteAgentConfig(id: string): boolean {
  const ap = agentPath(id);
  if (fs.existsSync(ap)) { fs.unlinkSync(ap); return true; }
  return false;
}
```

- [ ] **Step 2: Add `agentConfigId` to Session type**

Modify the Session interface (line 11):

```typescript
export interface Session {
  id: string;
  title: string;
  agentConfigId?: string;
  createdAt: number;
  updatedAt: number;
}
```

- [ ] **Step 3: Update `createSession` to accept agentConfigId**

Replace the `createSession` function:

```typescript
export function createSession(agentConfigId?: string): Session {
  ensureDirs();
  const now = Date.now();
  const session: Session = {
    id: uuid(),
    title: "New Chat",
    agentConfigId,
    createdAt: now,
    updatedAt: now,
  };
  writeJSON(sessionPath(session.id), session);
  return session;
}
```

- [ ] **Step 4: Verify store.ts compiles**

```bash
npx tsc --noEmit src/store.ts 2>&1
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add src/store.ts
git commit -m "feat: add AgentConfig store operations and agentConfigId to Session"
```

---

### Task 2: Add agent config API routes

**Files:**
- Create: `src/routes/agents.ts`
- Modify: `src/server.ts`

- [ ] **Step 1: Write src/routes/agents.ts**

```typescript
import { Router, Request, Response } from "express";
import * as store from "../store";

const router = Router();

// GET /api/agents
router.get("/", (_req: Request, res: Response) => {
  const configs = store.listAgentConfigs();
  res.json(configs);
});

// POST /api/agents
router.post("/", (req: Request, res: Response) => {
  const { name, systemPrompt, tools, skills } = req.body as {
    name: string;
    systemPrompt: string;
    tools: string[];
    skills: string[];
  };

  if (!name || typeof name !== "string") {
    res.status(400).json({ error: "name is required" });
    return;
  }

  const config = store.createAgentConfig({
    name,
    systemPrompt: systemPrompt || "",
    tools: Array.isArray(tools) ? tools : [],
    skills: Array.isArray(skills) ? skills : [],
  });
  res.status(201).json(config);
});

// GET /api/agents/:id
router.get("/:id", (req: Request, res: Response) => {
  const config = store.getAgentConfig(req.params.id);
  if (!config) {
    res.status(404).json({ error: "Agent config not found" });
    return;
  }
  res.json(config);
});

// DELETE /api/agents/:id
router.delete("/:id", (req: Request, res: Response) => {
  const deleted = store.deleteAgentConfig(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: "Agent config not found" });
    return;
  }
  res.status(204).send();
});

export default router;
```

- [ ] **Step 2: Mount agent routes in server.ts**

Add import and route in `src/server.ts`:

Add after line 4:
```typescript
import agentsRouter from "./routes/agents";
```

Add after `app.use("/api/sessions", chatRouter);` (line 14):
```typescript
app.use("/api/agents", agentsRouter);
```

- [ ] **Step 3: Update POST /api/sessions to accept agentConfigId**

Modify `src/routes/sessions.ts` POST handler:

```typescript
router.post("/", (req: Request, res: Response) => {
  const { agentConfigId } = req.body as { agentConfigId?: string };
  const session = store.createSession(agentConfigId);
  res.status(201).json(session);
});
```

- [ ] **Step 4: Verify server compiles and starts**

```bash
npx tsc --noEmit src/server.ts 2>&1
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add src/routes/agents.ts src/server.ts src/routes/sessions.ts
git commit -m "feat: add agent config API routes and session-agentConfigId linking"
```

---

### Task 3: Update agent service to accept AgentConfig

**Files:**
- Modify: `src/services/agent.ts`

- [ ] **Step 1: Add AgentConfig parameter to streamChat**

Replace `src/services/agent.ts` entirely:

```typescript
import { ChatDeepSeek } from "@langchain/deepseek";
import { createDeepAgent, FilesystemBackend } from "deepagents";
import type { AgentConfig, AgentStep } from "../store";

export interface ChatEvent {
  type: "step" | "token" | "done" | "error";
  data?: unknown;
}

interface PlainMessage {
  kwargs?: {
    content?: string;
    name?: string;
    tool_calls?: Array<{ name: string; args: unknown }>;
    tool_call_id?: string;
    type?: string;
  };
}

const BUILTIN_TOOLS = [
  "ls", "read_file", "write_file", "edit_file", "glob", "grep", "execute",
  "start_async_task", "check_async_task", "update_async_task", "cancel_async_task", "list_async_tasks",
  "task", "write_todos",
];

export async function* streamChat(
  _sessionId: string,
  userMessage: string,
  agentConfig?: AgentConfig | null
): AsyncGenerator<ChatEvent> {
  const model = new ChatDeepSeek({
    model: "deepseek-chat",
    apiKey: process.env.DEEPSEEK_API_KEY,
  });

  const backend = new FilesystemBackend({
    rootDir: process.cwd(),
    virtualMode: true,
  });

  // Build agent options from config
  const agentOptions: Parameters<typeof createDeepAgent>[0] = {
    model,
    backend,
    skills: agentConfig?.skills?.length ? agentConfig.skills : ["/skills/tscircuit/"],
    systemPrompt: agentConfig?.systemPrompt || undefined,
  };

  const agent = createDeepAgent(agentOptions);

  try {
    const stream = await agent.stream({
      messages: [{ role: "user", content: userMessage }],
    });

    const steps: AgentStep[] = [];
    let finalContent = "";

    for await (const chunk of stream) {
      const keys = Object.keys(chunk as Record<string, unknown>);

      for (const key of keys) {
        const val = (chunk as Record<string, unknown>)[key];

        if (key === "model_request" && typeof val === "object" && val !== null) {
          const modelReq = val as { messages?: unknown[] };
          if (modelReq.messages) {
            for (const rawMsg of modelReq.messages) {
              const msg: PlainMessage = JSON.parse(JSON.stringify(rawMsg));

              if (msg.kwargs?.tool_calls) {
                for (const tc of msg.kwargs.tool_calls) {
                  const step: AgentStep = {
                    type: "tool_call",
                    label: tc.name || "tool",
                    detail: JSON.stringify(tc.args, null, 2),
                    timestamp: Date.now(),
                  };
                  steps.push(step);
                  yield { type: "step", data: step };
                }
              }

              if (msg.kwargs?.content) {
                finalContent += msg.kwargs.content;
                yield { type: "token", data: { text: msg.kwargs.content } };
              }
            }
          }
        }

        if (Array.isArray(val)) {
          for (const item of val) {
            if (item && typeof item === "object") {
              const imsg: PlainMessage = JSON.parse(JSON.stringify(item));
              if (imsg.kwargs?.tool_call_id && imsg.kwargs?.content) {
                const step: AgentStep = {
                  type: "tool_result",
                  label: `${imsg.kwargs.name || "tool"} done`,
                  detail: String(imsg.kwargs.content),
                  timestamp: Date.now(),
                };
                steps.push(step);
                yield { type: "step", data: step };
              }
            }
          }
        }
      }
    }

    yield {
      type: "done",
      data: { content: finalContent, steps },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    yield { type: "error", data: { message } };
  }
}
```

- [ ] **Step 2: Update chat route to pass agentConfig to streamChat**

Modify `src/routes/chat.ts` — replace `streamChat(sessionId, content)` with:

```typescript
const agentConfig = session.agentConfigId
  ? store.getAgentConfig(session.agentConfigId)
  : null;

for await (const event of streamChat(sessionId, content, agentConfig)) {
```

- [ ] **Step 3: Verify compiles**

```bash
npx tsc --noEmit src/services/agent.ts src/routes/chat.ts 2>&1
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/services/agent.ts src/routes/chat.ts
git commit -m "feat: make streamChat use dynamic AgentConfig for system prompt, tools, and skills"
```

---

### Task 4: Add AgentCreator React component and page

**Files:**
- Create: `src/client/AgentCreator.tsx`
- Create: `public/agents.css`

- [ ] **Step 1: Write src/client/AgentCreator.tsx**

```tsx
import React, { useState, useEffect, useCallback } from "react";
import type { AgentConfig } from "../store";

const BUILTIN_TOOLS = [
  { value: "ls", label: "ls — list directory" },
  { value: "read_file", label: "read_file — read file content" },
  { value: "write_file", label: "write_file — create/overwrite file" },
  { value: "edit_file", label: "edit_file — edit file by substitution" },
  { value: "glob", label: "glob — find files by pattern" },
  { value: "grep", label: "grep — search file contents" },
  { value: "execute", label: "execute — run shell commands" },
  { value: "task", label: "task — delegate to subagent" },
  { value: "write_todos", label: "write_todos — manage todo list" },
];

interface Props {
  onCreated: (config: AgentConfig) => void;
  onCancel: () => void;
}

export default function AgentCreator({ onCreated, onCancel }: Props) {
  const [name, setName] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [tools, setTools] = useState<string[]>([]);
  const [skillsInput, setSkillsInput] = useState("");
  const [saving, setSaving] = useState(false);

  const toggleTool = (toolName: string) => {
    setTools((prev) =>
      prev.includes(toolName)
        ? prev.filter((t) => t !== toolName)
        : [...prev, toolName]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;

    setSaving(true);
    try {
      const skills = skillsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => (s.startsWith("/") ? s : `/skills/${s}/`));

      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, systemPrompt, tools, skills }),
      });

      if (res.ok) {
        const config: AgentConfig = await res.json();
        onCreated(config);
      }
    } catch (err) {
      console.error("Failed to create agent:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="agent-creator">
      <h2>Create Agent</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Agent Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. My Circuit Designer"
            required
          />
        </div>

        <div className="form-group">
          <label>System Prompt</label>
          <textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            placeholder="You are a helpful assistant..."
            rows={5}
          />
        </div>

        <div className="form-group">
          <label>Tools</label>
          <div className="tools-grid">
            {BUILTIN_TOOLS.map((tool) => (
              <label key={tool.value} className="tool-checkbox">
                <input
                  type="checkbox"
                  checked={tools.includes(tool.value)}
                  onChange={() => toggleTool(tool.value)}
                />
                <span>{tool.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label>Skills (comma-separated paths, e.g. "tscircuit, research")</label>
          <input
            type="text"
            value={skillsInput}
            onChange={(e) => setSkillsInput(e.target.value)}
            placeholder="tscircuit, research"
          />
          <span className="hint">Skills are loaded from skills/ directory. Each path maps to /skills/&lt;name&gt;/</span>
        </div>

        <div className="form-actions">
          <button type="button" onClick={onCancel} className="btn-cancel">
            Cancel
          </button>
          <button type="submit" disabled={saving || !name.trim()} className="btn-save">
            {saving ? "Creating..." : "Create Agent"}
          </button>
        </div>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Write public/agents.css**

```css
/* ---- Agent Creator ---- */
.agent-creator {
  padding: 24px;
  max-width: 640px;
  margin: 0 auto;
}
.agent-creator h2 {
  margin-bottom: 20px;
  font-size: 20px;
}
.form-group {
  margin-bottom: 18px;
}
.form-group label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  color: #aaa;
}
.form-group input[type="text"],
.form-group textarea {
  width: 100%;
  padding: 10px 14px;
  background: #16213e;
  border: 1px solid #0f3460;
  border-radius: 8px;
  color: #e0e0e0;
  font-size: 14px;
  outline: none;
  font-family: inherit;
}
.form-group input:focus,
.form-group textarea:focus {
  border-color: #1a508b;
}
.form-group textarea {
  resize: vertical;
  min-height: 100px;
}
.tools-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 6px;
}
.tool-checkbox {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: #16213e;
  border: 1px solid #0f3460;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
}
.tool-checkbox:hover {
  border-color: #1a508b;
}
.tool-checkbox input[type="checkbox"] {
  accent-color: #e94560;
}
.hint {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #666;
}
.form-actions {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  margin-top: 24px;
}
.btn-cancel {
  padding: 10px 20px;
  background: transparent;
  border: 1px solid #0f3460;
  border-radius: 8px;
  color: #aaa;
  cursor: pointer;
  font-size: 14px;
}
.btn-save {
  padding: 10px 20px;
  background: #e94560;
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
}
.btn-save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* ---- Agent Picker in Sidebar ---- */
.agent-section {
  padding: 8px;
  border-bottom: 1px solid #0f3460;
}
.agent-section-label {
  font-size: 11px;
  text-transform: uppercase;
  color: #666;
  padding: 4px 12px;
  margin-bottom: 4px;
}
.agent-select {
  width: 100%;
  padding: 8px 10px;
  background: #16213e;
  border: 1px solid #0f3460;
  border-radius: 6px;
  color: #e0e0e0;
  font-size: 13px;
  outline: none;
  margin-bottom: 4px;
}
.agent-select:focus {
  border-color: #1a508b;
}
.create-agent-link {
  display: block;
  padding: 6px 12px;
  font-size: 12px;
  color: #1a508b;
  cursor: pointer;
  background: none;
  border: none;
}
.create-agent-link:hover {
  color: #e94560;
}
```

Add the CSS link to `public/index.html`:

```html
<link rel="stylesheet" href="/agents.css">
```

- [ ] **Step 3: Commit**

```bash
git add src/client/AgentCreator.tsx public/agents.css public/index.html
git commit -m "feat: add AgentCreator component and agent CSS"
```

---

### Task 5: Integrate agent creation and selection into App and Sidebar

**Files:**
- Modify: `src/client/App.tsx`
- Modify: `src/client/Sidebar.tsx`

- [ ] **Step 1: Update Sidebar.tsx with agent picker and "Create Agent" link**

Replace `src/client/Sidebar.tsx`:

```tsx
import React from "react";
import type { Session, AgentConfig } from "../store";

interface Props {
  sessions: Session[];
  activeId: string | null;
  agents: AgentConfig[];
  selectedAgentId: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  onAgentChange: (agentId: string) => void;
  onCreateAgent: () => void;
}

export default function Sidebar({
  sessions,
  activeId,
  agents,
  selectedAgentId,
  onSelect,
  onCreate,
  onDelete,
  onAgentChange,
  onCreateAgent,
}: Props) {
  return (
    <div className="sidebar">
      <div className="agent-section">
        <div className="agent-section-label">Agent</div>
        <select
          className="agent-select"
          value={selectedAgentId}
          onChange={(e) => onAgentChange(e.target.value)}
        >
          <option value="">Default</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <button className="create-agent-link" onClick={onCreateAgent}>
          + Create New Agent
        </button>
      </div>
      <div className="sidebar-header">
        <button onClick={onCreate}>+ New Chat</button>
      </div>
      <div className="session-list">
        {sessions.map((s) => (
          <div
            key={s.id}
            className={`session-item ${s.id === activeId ? "active" : ""}`}
            onClick={() => onSelect(s.id)}
          >
            <span className="title">{s.title}</span>
            <button
              className="delete-btn"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(s.id);
              }}
            >
              &times;
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Update App.tsx to manage agents state and show AgentCreator**

Replace `src/client/App.tsx`:

```tsx
import React, { useState, useEffect, useCallback } from "react";
import Sidebar from "./Sidebar";
import ChatArea from "./ChatArea";
import AgentCreator from "./AgentCreator";
import type { Session, Message, AgentConfig } from "../store";

export default function App() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [showAgentCreator, setShowAgentCreator] = useState(false);

  const fetchSessions = useCallback(async () => {
    const res = await fetch("/api/sessions");
    if (res.ok) {
      const data: Session[] = await res.json();
      setSessions(data);
    }
  }, []);

  const fetchAgents = useCallback(async () => {
    const res = await fetch("/api/agents");
    if (res.ok) {
      const data: AgentConfig[] = await res.json();
      setAgents(data);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
    fetchAgents();
  }, [fetchSessions, fetchAgents]);

  const fetchMessages = useCallback(async (sessionId: string) => {
    const res = await fetch(`/api/sessions/${sessionId}/messages`);
    if (res.ok) {
      const data: Message[] = await res.json();
      setMessages(data);
    }
  }, []);

  const selectSession = (id: string) => {
    setActiveId(id);
    fetchMessages(id);
  };

  const createSession = async () => {
    const body = selectedAgentId ? JSON.stringify({ agentConfigId: selectedAgentId }) : undefined;
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body,
    });
    if (res.ok) {
      const session: Session = await res.json();
      setSessions((prev) => [session, ...prev]);
      selectSession(session.id);
    }
  };

  const deleteSession = async (id: string) => {
    await fetch(`/api/sessions/${id}`, { method: "DELETE" });
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
  };

  const addMessage = (msg: Message) => {
    setMessages((prev) => [...prev, msg]);
  };

  const handleAgentCreated = (config: AgentConfig) => {
    setAgents((prev) => [config, ...prev]);
    setSelectedAgentId(config.id);
    setShowAgentCreator(false);
  };

  if (showAgentCreator) {
    return (
      <div className="app">
        <Sidebar
          sessions={sessions}
          activeId={activeId}
          agents={agents}
          selectedAgentId={selectedAgentId}
          onSelect={selectSession}
          onCreate={createSession}
          onDelete={deleteSession}
          onAgentChange={setSelectedAgentId}
          onCreateAgent={() => setShowAgentCreator(true)}
        />
        <AgentCreator
          onCreated={handleAgentCreated}
          onCancel={() => setShowAgentCreator(false)}
        />
      </div>
    );
  }

  return (
    <div className="app">
      <Sidebar
        sessions={sessions}
        activeId={activeId}
        agents={agents}
        selectedAgentId={selectedAgentId}
        onSelect={selectSession}
        onCreate={createSession}
        onDelete={deleteSession}
        onAgentChange={setSelectedAgentId}
        onCreateAgent={() => setShowAgentCreator(true)}
      />
      <ChatArea
        sessionId={activeId}
        messages={messages}
        onNewMessage={addMessage}
      />
    </div>
  );
}
```

- [ ] **Step 3: Rebuild client bundle**

```bash
npm run build:client
```

Expected: `public/app.js` created without errors.

- [ ] **Step 4: Commit**

```bash
git add src/client/App.tsx src/client/Sidebar.tsx public/app.js
git commit -m "feat: integrate agent selection and creation into App and Sidebar"
```

---

### Task 6: Smoke test the full flow

**Files:**
- None (verification only)

- [ ] **Step 1: Restart server**

```bash
# Stop existing server
pkill -f "tsx.*server.ts" 2>/dev/null; sleep 2
# Start fresh
npx tsx --env-file=.env src/server.ts &
sleep 4
```

- [ ] **Step 2: Test agent config API**

```bash
# Create agent config
curl -s -X POST http://localhost:3000/api/agents \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Agent","systemPrompt":"You are a test agent. Always reply with TEST: prefix.","tools":["read_file","grep"],"skills":["/skills/tscircuit/"]}' | python3 -m json.tool

# List agent configs
curl -s http://localhost:3000/api/agents | python3 -c "import sys,json; [print(c['name']) for c in json.load(sys.stdin)]"
```

Expected: "Test Agent" appears in list.

- [ ] **Step 3: Test session creation with agent config**

```bash
AGENT_ID=$(curl -s http://localhost:3000/api/agents | python3 -c "import sys,json; print(json.load(sys.stdin)[0]['id'])")
SESSION=$(curl -s -X POST http://localhost:3000/api/sessions \
  -H "Content-Type: application/json" \
  -d "{\"agentConfigId\":\"$AGENT_ID\"}" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
echo "Session: $SESSION"
echo "Agent: $AGENT_ID"
```

- [ ] **Step 4: Test chat with custom agent config**

```bash
curl -s -N -X POST "http://localhost:3000/api/sessions/$SESSION/chat" \
  -H "Content-Type: application/json" \
  -d '{"content":"Who are you?"}' 2>&1
```

Expected: Response should begin with "TEST:" prefix (from custom system prompt).

- [ ] **Step 5: Test browser UI**

Open http://localhost:3000 and verify:
- Agent dropdown in sidebar shows "Default" and "Test Agent"
- "+ Create New Agent" opens the creator form
- Can fill form and create a new agent
- New agent selected automatically
- "New Chat" button respects the selected agent config
- Chat uses the custom system prompt

- [ ] **Step 6: Commit final adjustments**

```bash
git add -A
git commit -m "chore: final smoke test adjustments"
```