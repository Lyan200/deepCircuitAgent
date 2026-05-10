import React from "react";
import type { Message } from "../store";
import AgentSteps from "./AgentSteps";

interface Props {
  message: Message;
}

export default function MessageBubble({ message }: Props) {
  return (
    <div className={`message ${message.role}`}>
      <div className="bubble">{message.content}</div>
      {message.steps.length > 0 && <AgentSteps steps={message.steps} />}
    </div>
  );
}