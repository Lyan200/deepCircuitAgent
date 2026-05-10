import React, { useState, useRef, useEffect, useCallback } from "react";
import MessageBubble from "./MessageBubble";
import AgentSteps from "./AgentSteps";
import Input from "./Input";
import type { Message, AgentStep } from "../store";

interface Props {
  sessionId: string | null;
  messages: Message[];
  onNewMessage: (msg: Message) => void;
}

export default function ChatArea({ sessionId, messages, onNewMessage }: Props) {
  const [streaming, setStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState("");
  const [streamSteps, setStreamSteps] = useState<AgentStep[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamContent, streamSteps]);

  const handleSend = useCallback(
    async (content: string) => {
      if (!sessionId) return;

      const userMsg: Message = {
        id: crypto.randomUUID(),
        sessionId,
        role: "user",
        content,
        steps: [],
        createdAt: Date.now(),
      };
      onNewMessage(userMsg);

      setStreaming(true);
      setStreamContent("");
      setStreamSteps([]);

      try {
        const res = await fetch(`/api/sessions/${sessionId}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        });

        if (!res.ok) {
          setStreaming(false);
          return;
        }

        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let currentEvent = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              const dataStr = line.slice(6);
              if (!dataStr) continue;
              const data = JSON.parse(dataStr);

              switch (currentEvent) {
                case "step":
                  setStreamSteps((prev) => [...prev, data as AgentStep]);
                  break;
                case "token":
                  setStreamContent((prev) => prev + (data as { text: string }).text);
                  break;
                case "done": {
                  const doneData = data as { content: string; steps: AgentStep[] };
                  const assistantMsg: Message = {
                    id: crypto.randomUUID(),
                    sessionId,
                    role: "assistant",
                    content: doneData.content,
                    steps: doneData.steps,
                    createdAt: Date.now(),
                  };
                  onNewMessage(assistantMsg);
                  setStreaming(false);
                  setStreamContent("");
                  setStreamSteps([]);
                  break;
                }
                case "error":
                  console.error("Chat error:", (data as { message: string }).message);
                  setStreaming(false);
                  break;
              }
              currentEvent = "";
            }
          }
        }
      } catch (err) {
        console.error("Stream error:", err);
        setStreaming(false);
      }
    },
    [sessionId, onNewMessage]
  );

  if (!sessionId) {
    return (
      <div className="chat-area">
        <div className="empty-state">Select or create a chat to get started</div>
      </div>
    );
  }

  return (
    <div className="chat-area">
      <div className="chat-messages">
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}
        {streaming && (
          <div className="message assistant">
            <div className="bubble">
              {streamContent || "Thinking..."}
            </div>
            {streamSteps.length > 0 && <AgentSteps steps={streamSteps} />}
          </div>
        )}
        <div ref={bottomRef} />
      </div>
      <Input disabled={streaming} onSend={handleSend} />
    </div>
  );
}