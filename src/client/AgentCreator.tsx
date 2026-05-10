import React, { useState } from "react";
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