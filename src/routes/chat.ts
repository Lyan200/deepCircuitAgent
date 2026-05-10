import { Router, Request, Response } from "express";
import { v4 as uuid } from "uuid";
import * as store from "../store";
import { streamChat } from "../services/agent";

const router = Router();

// GET /api/sessions/:id/messages
router.get("/:id/messages", (req: Request, res: Response) => {
  const messages = store.getMessages(req.params.id);
  res.json(messages);
});

// POST /api/sessions/:id/chat
router.post("/:id/chat", async (req: Request, res: Response) => {
  const sessionId = req.params.id;
  const { content } = req.body as { content: string };

  if (!content || typeof content !== "string") {
    res.status(400).json({ error: "content is required" });
    return;
  }

  const session = store.getSession(sessionId);
  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  // Save user message
  const userMsg: store.Message = {
    id: uuid(),
    sessionId,
    role: "user",
    content,
    steps: [],
    createdAt: Date.now(),
  };
  store.appendMessage(userMsg);

  // Set SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  let assistantContent = "";
  const steps: store.AgentStep[] = [];

  const agentConfig = session.agentConfigId
    ? store.getAgentConfig(session.agentConfigId)
    : null;

  try {
    for await (const event of streamChat(sessionId, content, agentConfig)) {
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);

      if (event.type === "token" && event.data) {
        assistantContent += (event.data as { text: string }).text;
      }
      if (event.type === "step" && event.data) {
        steps.push(event.data as store.AgentStep);
      }
      if (event.type === "done") {
        const assistantMsg: store.Message = {
          id: uuid(),
          sessionId,
          role: "assistant",
          content: assistantContent,
          steps,
          createdAt: Date.now(),
        };
        store.appendMessage(assistantMsg);

        if (session.title === "New Chat") {
          store.updateSession(sessionId, {
            title: content.slice(0, 50) + (content.length > 50 ? "..." : ""),
            updatedAt: Date.now(),
          });
        } else {
          store.updateSession(sessionId, { updatedAt: Date.now() });
        }
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.write(`event: error\ndata: ${JSON.stringify({ message })}\n\n`);
  }

  res.end();
});

export default router;