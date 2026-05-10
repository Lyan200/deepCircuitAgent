import * as path from "path";
import express from "express";
import sessionsRouter from "./routes/sessions";
import chatRouter from "./routes/chat";
import agentsRouter from "./routes/agents";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// API routes
app.use("/api/sessions", sessionsRouter);
app.use("/api/sessions", chatRouter);
app.use("/api/agents", agentsRouter);

// Static files
app.use(express.static(path.resolve("public")));

// SPA fallback
app.use((_req, res) => {
  res.sendFile(path.resolve("public/index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});