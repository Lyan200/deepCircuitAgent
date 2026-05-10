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