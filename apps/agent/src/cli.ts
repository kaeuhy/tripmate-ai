import { mkdirSync } from 'node:fs';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

import { init, observe } from '@flue/runtime';
import { sqlite, start } from '@flue/runtime/node';

import { TripMateAgent } from './agents/tripmate.ts';
import { applyOutputGuardrail } from './guardrails/output-guardrail.ts';
import { registerConfiguredLlmProvider } from './llm/provider-config.ts';

// 터미널 인자에서 세션 ID를 가져오고(예: `pnpm agent:chat osaka-1`), 없으면 타임스탬프로 새 ID 생성
// (실제 웹 서비스에서는 URL 파라미터나 DB의 tripId / userId가 이 자리에 들어옴)
const sessionId = process.argv[2] || `trip-${Date.now()}`;

mkdirSync('.flue', { recursive: true });

const llmConfig = registerConfiguredLlmProvider();

// Flue 런타임 부팅 — db는 서비스 DB가 아닌 에이전트 대화·상태 저장소
// 생략 시 인메모리(:memory:)로 동작하며, 운영 환경에선 Postgres/Redis 등 어댑터로 교체 가능
const flue = await start({
  agents: [TripMateAgent],
  db: sqlite('.flue/chat.db'),
});

// 에이전트가 Tool을 호출할 때마다 터미널에 실시간 실행 로그 출력
observe((event) => {
  if (event.type === 'tool_start') {
    const args = event.args ? JSON.stringify(event.args) : '{}';
    stdout.write(`\r\x1b[2K  [Tool 호출] ${event.toolName}(${args})\nAI  > 응답 생성 중...`);
  } else if (event.type === 'tool') {
    const status = event.isError ? '실패' : '완료';
    stdout.write(
      `\r\x1b[2K  [Tool ${status}] ${event.toolName} (${event.durationMs}ms)\nAI  > 응답 생성 중...`,
    );
  }
});

// init(): 특정 에이전트(TripMateAgent)와 세션 ID를 묶은 대화 전용 핸들 생성 (아직 LLM 호출 전)
// 같은 sessionId를 넘기면 DB에서 이전 대화 이력·상태를 복원해 이어가고, 처음 보는 ID면 새 대화를 시작함
const agent = init(TripMateAgent, { id: sessionId });
const rl = createInterface({ input: stdin, output: stdout });

console.log(`\n[TripMate AI] 세션 ID: ${sessionId} | 모델: ${llmConfig.modelSpec} (종료: exit)\n`);

try {
  while (true) {
    const input = (await rl.question('You > ')).trim();

    if (!input) continue;
    if (input === 'exit' || input === 'quit') break;

    rl.pause();
    stdout.write('AI  > 응답 생성 중...');

    try {
      // agent.dispatch(): @flue/runtime 핸들 메서드 — 요청을 DB에 접수하고 영수증(receipt) 반환
      // agent.read(): 비동기 LLM 턴 완료까지 대기 후 최종 응답 조회
      const receipt = await agent.dispatch(input);
      const reply = await agent.read(receipt);
      const guarded = applyOutputGuardrail(reply.text);
      if (guarded.blocked) {
        stdout.write(
          `\r\x1b[2K  [Guardrail 차단] category=${guarded.category} matched="${guarded.matched}"\n`,
        );
      }
      stdout.write(`\r\x1b[2KAI  > ${guarded.text}\n\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      stdout.write(`\r\x1b[2K[오류] ${message}\n\n`);
    } finally {
      rl.resume();
    }
  }
} finally {
  rl.close();
  await flue.stop();
  console.log('\n대화를 종료했습니다.');
}
