import React, { useState } from "react";
import type { AgentStep } from "../store";

interface Props {
  steps: AgentStep[];
}

export default function AgentSteps({ steps }: Props) {
  if (steps.length === 0) return null;

  return (
    <div className="steps">
      {steps.map((step, i) => (
        <StepCard key={i} step={step} />
      ))}
    </div>
  );
}

function StepCard({ step }: { step: AgentStep }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="step-card">
      <div className="step-header" onClick={() => setOpen(!open)}>
        <span className={`arrow ${open ? "open" : ""}`}>&#9654;</span>
        <span>{step.label}</span>
      </div>
      {open && <div className="step-detail">{step.detail}</div>}
    </div>
  );
}