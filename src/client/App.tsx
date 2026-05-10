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