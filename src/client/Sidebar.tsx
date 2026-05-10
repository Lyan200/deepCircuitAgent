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