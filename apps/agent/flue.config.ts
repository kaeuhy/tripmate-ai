import { defineConfig } from '@flue/runtime/config';

/**
 * Flue 프로젝트 설정 파일 (flue.config.ts)
 *
 * - target: 'node'
 *   로컬 Node.js 서버 환경으로 빌드/실행합니다.
 *   (추후 Cloudflare Workers로 배포하고 싶다면 'cloudflare'로 바꿀 수 있습니다.)
 *
 * - providers: ['google']
 *   서버/런타임 시작 시 등록할 내장 LLM 프로바이더를 지정합니다.
 *   필요한 프로바이더만 명시하면 불필요한 프로바이더가 번들에 포함되지 않습니다.
 */
export default defineConfig({
  target: 'node',
  providers: ['google'],
});
