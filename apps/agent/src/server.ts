import { mkdirSync } from 'node:fs';

import { init } from '@flue/runtime';
import { sqlite, start } from '@flue/runtime/node';

import { TripMateAgent } from './agents/tripmate.ts';
import { createAgentServer } from './http/chat-server.ts';
import { registerConfiguredLlmProvider } from './llm/provider-config.ts';
import { agentLogger } from './observability/logger.ts';

import type { ChatRunner } from './http/chat-server.ts';

mkdirSync('.flue', { recursive: true });

const llmConfig = registerConfiguredLlmProvider();

const flue = await start({
  agents: [TripMateAgent],
  db: sqlite('.flue/chat.db'),
});

// agent.read(receipt, { signal, onEvent }) 공식 스트림 콜백으로 요청별 토큰·Tool 이벤트를 실시간 전달
const runner: ChatRunner = {
  async runTurn(sessionId, message, onEvent, signal) {
    const toolNames = new Map<string, string>();
    const agent = init(TripMateAgent, { id: sessionId });
    const receipt = await agent.dispatch(message);

    const reply = await agent.read(receipt, {
      signal,
      onEvent(chunk) {
        if (chunk.type === 'tool-input') {
          toolNames.set(chunk.toolCallId, chunk.toolName);
          onEvent({
            type: 'tool_start',
            toolName: chunk.toolName,
            args: chunk.input,
          });
        } else if (chunk.type === 'tool-output') {
          onEvent({
            type: 'tool_end',
            toolName: toolNames.get(chunk.toolCallId) ?? 'tool',
            isError: false,
            durationMs: chunk.durationMs ?? 0,
          });
        } else if (chunk.type === 'tool-output-error') {
          onEvent({
            type: 'tool_end',
            toolName: toolNames.get(chunk.toolCallId) ?? 'tool',
            isError: true,
            durationMs: chunk.durationMs ?? 0,
          });
        } else if (chunk.type === 'message-delta' && chunk.kind === 'text') {
          onEvent({
            type: 'text_delta',
            text: chunk.delta,
          });
        }
      },
    });

    return reply.text;
  },
};

const port = Number(process.env.AGENT_PORT ?? 3001);
const server = createAgentServer(runner);

server.listen(port, () => {
  agentLogger.info(
    { port, llmProvider: llmConfig.provider, llmModel: llmConfig.modelSpec },
    'TripMate Agent HTTP/SSE server listening',
  );
});

async function shutdown(signal: string): Promise<void> {
  agentLogger.info({ signal }, 'Shutdown signal received; closing Agent server');
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
  await flue.stop();
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
