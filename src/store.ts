import * as fs from "fs";
import * as path from "path";
import { v4 as uuid } from "uuid";

const DATA_DIR = path.resolve("data");
const SESSIONS_DIR = path.join(DATA_DIR, "sessions");
const MESSAGES_DIR = path.join(DATA_DIR, "messages");

// ---- Types ----

export interface Session {
  id: string;
  title: string;
  agentConfigId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AgentStep {
  type: "tool_call" | "tool_result" | "subagent";
  label: string;
  detail: string;
  timestamp: number;
}

export interface Message {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  steps: AgentStep[];
  createdAt: number;
}

// ---- Init ----

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  if (!fs.existsSync(SESSIONS_DIR)) fs.mkdirSync(SESSIONS_DIR);
  if (!fs.existsSync(MESSAGES_DIR)) fs.mkdirSync(MESSAGES_DIR);
}
ensureDirs();

// ---- Helpers ----

function readJSON<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
    }
  } catch { /* corrupt file, return fallback */ }
  return fallback;
}

function writeJSON(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function sessionPath(id: string): string {
  return path.join(SESSIONS_DIR, `${id}.json`);
}

function messagesPath(sessionId: string): string {
  return path.join(MESSAGES_DIR, `${sessionId}.json`);
}

// ---- Session operations ----

export function listSessions(): Session[] {
  ensureDirs();
  const files = fs.readdirSync(SESSIONS_DIR).filter((f) => f.endsWith(".json"));
  return files
    .map((f) => readJSON<Session>(path.join(SESSIONS_DIR, f), null!))
    .filter(Boolean)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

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

export function getSession(id: string): Session | null {
  ensureDirs();
  const sp = sessionPath(id);
  if (!fs.existsSync(sp)) return null;
  return readJSON<Session>(sp, null!);
}

export function updateSession(id: string, updates: Partial<Pick<Session, "title" | "updatedAt">>): Session | null {
  const session = getSession(id);
  if (!session) return null;
  Object.assign(session, updates);
  writeJSON(sessionPath(id), session);
  return session;
}

export function deleteSession(id: string): boolean {
  const sp = sessionPath(id);
  const mp = messagesPath(id);
  let deleted = false;
  if (fs.existsSync(sp)) { fs.unlinkSync(sp); deleted = true; }
  if (fs.existsSync(mp)) fs.unlinkSync(mp);
  return deleted;
}

// ---- Message operations ----

export function getMessages(sessionId: string): Message[] {
  return readJSON<Message[]>(messagesPath(sessionId), []);
}

export function appendMessage(msg: Message): void {
  const messages = getMessages(msg.sessionId);
  messages.push(msg);
  writeJSON(messagesPath(msg.sessionId), messages);
}

// ---- Agent Config operations ----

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