import { createDeepAgent } from 'deepagents';
import { ChatDeepSeek } from '@langchain/deepseek';

async function main() {
  const model = new ChatDeepSeek({
    model: 'deepseek-chat',
    apiKey: process.env.DEEPSEEK_API_KEY,
  });

  const agent = createDeepAgent({ model });
  const result = await agent.invoke({
    messages: [{ role: 'user', content: 'What is LangSmith?' }],
  });
  console.log(result);
}

main();