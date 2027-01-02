import { createAppLogger } from '@tripmate/shared/logger';

// Flue Agent 서비스 공용 JSON 구조화 로거
export const agentLogger = createAppLogger({ service: 'agent' });
