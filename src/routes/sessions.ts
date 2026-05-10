import { Router, Request, Response } from "express";
import * as store from "../store";

const router = Router();

// GET /api/sessions
router.get("/", (_req: Request, res: Response) => {
  const sessions = store.listSessions();
  res.json(sessions);
});

// POST /api/sessions
router.post("/", (req: Request, res: Response) => {
  const { agentConfigId } = req.body as { agentConfigId?: string };
  const session = store.createSession(agentConfigId);
  res.status(201).json(session);
});

// DELETE /api/sessions/:id
router.delete("/:id", (req: Request, res: Response) => {
  const deleted = store.deleteSession(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: "Session not found" });
    return;
  }
  res.status(204).send();
});

export default router;