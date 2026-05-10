import { ChatDeepSeek } from "@langchain/deepseek";
import { createDeepAgent, FilesystemBackend } from "deepagents";
import type { AgentConfig, AgentStep } from "../store";

export interface ChatEvent {
  type: "step" | "token" | "done" | "error";
  data?: unknown;
}

interface PlainMessage {
  kwargs?: {
    content?: string;
    name?: string;
    tool_calls?: Array<{ name: string; args: unknown }>;
    tool_call_id?: string;
    type?: string;
  };
}

export async function* streamChat(
  _sessionId: string,
  userMessage: string,
  agentConfig?: AgentConfig | null
): AsyncGenerator<ChatEvent> {
  const model = new ChatDeepSeek({
    model: "deepseek-chat",
    apiKey: process.env.DEEPSEEK_API_KEY,
  });

  const backend = new FilesystemBackend({
    rootDir: process.cwd(),
    virtualMode: true,
  });

  const agentOptions: Parameters<typeof createDeepAgent>[0] = {
    model,
    backend,
    skills: agentConfig?.skills?.length ? agentConfig.skills : ["/skills/tscircuit/"],
    systemPrompt: agentConfig?.systemPrompt || undefined,
  };

  const agent = createDeepAgent(agentOptions);

  try {
    const stream = await agent.stream({
      messages: [{ role: "user", content: userMessage }],
    });

    const steps: AgentStep[] = [];
    let finalContent = "";

    for await (const chunk of stream) {
      const keys = Object.keys(chunk as Record<string, unknown>);

      for (const key of keys) {
        const val = (chunk as Record<string, unknown>)[key];

        if (key === "model_request" && typeof val === "object" && val !== null) {
          const modelReq = val as { messages?: unknown[] };
          if (modelReq.messages) {
            for (const rawMsg of modelReq.messages) {
              const msg: PlainMessage = JSON.parse(JSON.stringify(rawMsg));

              if (msg.kwargs?.tool_calls) {
                for (const tc of msg.kwargs.tool_calls) {
                  const step: AgentStep = {
                    type: "tool_call",
                    label: tc.name || "tool",
                    detail: JSON.stringify(tc.args, null, 2),
                    timestamp: Date.now(),
                  };
                  steps.push(step);
                  yield { type: "step", data: step };
                }
              }

              if (msg.kwargs?.content) {
                finalContent += msg.kwargs.content;
                yield { type: "token", data: { text: msg.kwargs.content } };
              }
            }
          }
        }

        if (Array.isArray(val)) {
          for (const item of val) {
            if (item && typeof item === "object") {
              const imsg: PlainMessage = JSON.parse(JSON.stringify(item));
              if (imsg.kwargs?.tool_call_id && imsg.kwargs?.content) {
                const step: AgentStep = {
                  type: "tool_result",
                  label: `${imsg.kwargs.name || "tool"} done`,
                  detail: String(imsg.kwargs.content),
                  timestamp: Date.now(),
                };
                steps.push(step);
                yield { type: "step", data: step };
              }
            }
          }
        }
      }
    }

    yield {
      type: "done",
      data: { content: finalContent, steps },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    yield { type: "error", data: { message } };
  }
}