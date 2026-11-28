import { defineConfig } from '@flue/runtime/config';

// Node.js 런타임 타겟 및 사용할 내장 LLM 프로바이더만 명시적으로 등록
export default defineConfig({
  target: 'node',
  providers: ['google'],
});
