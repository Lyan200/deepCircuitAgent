# Skills Configuration + tscircuit-skilled Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add tscircuit skill to the project and configure a dedicated subagent with tscircuit domain knowledge.

**Architecture:** Clone the tscircuit/skill repo into `skills/tscircuit/`. Add `FilesystemBackend` to the agent for skills file loading. Configure the main agent with `skills: ["/skills/tscircuit/"]` so tscircuit domain knowledge is injected into the system prompt. Optionally create a dedicated `tscircuit-designer` subagent.

**Tech Stack:** deepagents (FilesystemBackend, SkillsMiddleware, SubAgent), tscircuit/skill markdown files

---

### Task 1: Clone tscircuit/skill into the project

**Files:**
- Create: `skills/tscircuit/` (cloned from github.com/tscircuit/skill)

- [ ] **Step 1: Clone tscircuit/skill repo shallow**

```bash
mkdir -p skills
git clone --depth 1 https://github.com/tscircuit/skill.git skills/tscircuit
```

Expected: `skills/tscircuit/` directory created with SKILL.md, CLI.md, SYNTAX.md, etc.

- [ ] **Step 2: Remove .git from the cloned skill (it's data, not a submodule)**

```bash
rm -rf skills/tscircuit/.git
```

- [ ] **Step 3: Add skills/ to .gitignore (or keep it tracked — decide)**

For now, keep it tracked so the skill ships with the project:

```bash
git add skills/tscircuit/
```

- [ ] **Step 4: Verify skill files exist**

```bash
ls skills/tscircuit/SKILL.md skills/tscircuit/CLI.md skills/tscircuit/SYNTAX.md
```

Expected: All three files listed.

- [ ] **Step 5: Commit**

```bash
git add skills/tscircuit/
git commit -m "feat: add tscircuit skill from tscircuit/skill"
```

---

### Task 2: Update agent service to use FilesystemBackend and load skills

**Files:**
- Modify: `src/services/agent.ts`

- [ ] **Step 1: Add FilesystemBackend import and skills configuration**

Replace the full `src/services/agent.ts` with:

```typescript
import { ChatDeepSeek } from "@langchain/deepseek";
import { createDeepAgent, FilesystemBackend } from "deepagents";
import * as path from "path";
import type { AgentStep } from "../store";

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

const PROJECT_ROOT = path.resolve(__dirname, "../..");

export async function* streamChat(
  _sessionId: string,
  userMessage: string
): AsyncGenerator<ChatEvent> {
  const model = new ChatDeepSeek({
    model: "deepseek-chat",
    apiKey: process.env.DEEPSEEK_API_KEY,
  });

  const backend = new FilesystemBackend({
    rootDir: PROJECT_ROOT,
    virtualMode: true,
  });

  const agent = createDeepAgent({
    model,
    backend,
    skills: ["/skills/tscircuit/"],
  });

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

Key changes:
- Added `FilesystemBackend` import from `deepagents`
- Created `backend` with `rootDir` pointing to project root and `virtualMode: true`
- Added `skills: ["/skills/tscircuit/"]` to `createDeepAgent` config
- Passed `backend` to `createDeepAgent`

- [ ] **Step 2: Verify the file compiles**

```bash
npx tsc --noEmit src/services/agent.ts 2>&1
```

Expected: No errors (or only pre-existing ones).

- [ ] **Step 3: Commit**

```bash
git add src/services/agent.ts
git commit -m "feat: add FilesystemBackend and tscircuit skill to agent config"
```

---

### Task 3: Add a dedicated tscircuit subagent

**Files:**
- Modify: `src/services/agent.ts`

- [ ] **Step 1: Add tscircuit-designer subagent**

After the agent creation, add subagents configuration. Replace the `createDeepAgent` call from Task 2:

```typescript
const agent = createDeepAgent({
    model,
    backend,
    skills: ["/skills/tscircuit/"],
    subagents: [
      {
        name: "tscircuit-designer",
        description: "Design and review PCB circuits using tscircuit. Use this for creating, modifying, or debugging tscircuit PCB designs, React/TypeScript electronics schematics, and circuit layouts.",
        systemPrompt: "You are a tscircuit PCB design expert. You create, modify, and debug electronic circuit designs using the tscircuit framework (React/TypeScript for PCB design). Follow the tscircuit workflows in your skill. Always verify designs against the pre-export checklist before finalizing.",
        skills: ["/skills/tscircuit/"],
      },
    ],
  });
```

- [ ] **Step 2: Verify agent.ts compiles**

```bash
npx tsc --noEmit src/services/agent.ts 2>&1
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/services/agent.ts
git commit -m "feat: add tscircuit-designer subagent with tscircuit skill"
```

---

### Task 4: Rebuild and smoke test

**Files:**
- None (verification only)

- [ ] **Step 1: Rebuild client bundle**

```bash
npm run build:client
```

Expected: `public/app.js` created without errors.

- [ ] **Step 2: Start server**

```bash
npx tsx --env-file=.env src/server.ts
```

Expected: `Server running at http://localhost:3000`

- [ ] **Step 3: Test basic chat still works**

```bash
SESSION=$(curl -s -X POST http://localhost:3000/api/sessions | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
curl -s -N -X POST "http://localhost:3000/api/sessions/$SESSION/chat" \
  -H "Content-Type: application/json" \
  -d '{"content":"Hello"}' 2>&1 | head -20
```

Expected: SSE stream with token and done events, non-empty content.

- [ ] **Step 4: Test tscircuit skill is loaded (check agent has tscircuit knowledge)**

```bash
SESSION=$(curl -s -X POST http://localhost:3000/api/sessions | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
curl -s -N -X POST "http://localhost:3000/api/sessions/$SESSION/chat" \
  -H "Content-Type: application/json" \
  -d '{"content":"What is a tscircuit resistor component?"}' 2>&1
```

Expected: Agent responds with tscircuit-specific knowledge about the resistor component (shows it knows about tscircuit's JSX syntax and API).

- [ ] **Step 5: Test tscircuit-designer subagent delegation**

```bash
SESSION=$(curl -s -X POST http://localhost:3000/api/sessions | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
curl -s -N -X POST "http://localhost:3000/api/sessions/$SESSION/chat" \
  -H "Content-Type: application/json" \
  -d '{"content":"Design a simple LED circuit with a resistor using tscircuit"}' 2>&1
```

Expected: Main agent delegates to `tscircuit-designer` subagent (visible as step event), which returns a tscircuit circuit design.

- [ ] **Step 6: Commit any final adjustments**

```bash
git add -A
git commit -m "chore: final adjustments after smoke testing"
```