import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

export type AgentChatStatus = 'ok' | 'error' | 'timeout' | 'aborted' | 'bad_request';
export type AgentToolStatus = 'ok' | 'error';

export type AgentMetrics = {
  readonly contentType: string;
  recordChatRequest(status: AgentChatStatus, durationSeconds?: number): void;
  recordToolCall(toolName: string, status: AgentToolStatus, durationMs: number): void;
  recordGuardrailTrigger(): void;
  recordSlowNotice(): void;
  recordTimeout(): void;
  incActiveSse(): void;
  decActiveSse(): void;
  getMetrics(): Promise<string>;
};

// Prometheus Pull 스크랩용 Flue Agent 메트릭 레지스트리 (저카디널리티 status · tool_name 라벨만 사용)
export function createAgentMetrics(options?: { includeDefaultMetrics?: boolean }): AgentMetrics {
  const registry = new Registry();

  if (options?.includeDefaultMetrics !== false) {
    collectDefaultMetrics({ register: registry, prefix: 'tripmate_agent_' });
  }

  const chatRequestsTotal = new Counter({
    name: 'agent_chat_requests_total',
    help: 'Total number of Agent /chat requests by outcome status',
    labelNames: ['status'] as const,
    registers: [registry],
  });

  const llmDurationSeconds = new Histogram({
    name: 'agent_llm_duration_seconds',
    help: 'End-to-end Agent chat turn latency in seconds',
    labelNames: ['status'] as const,
    buckets: [0.25, 0.5, 1, 2.5, 5, 10, 15, 20, 30],
    registers: [registry],
  });

  const toolCallsTotal = new Counter({
    name: 'agent_tool_calls_total',
    help: 'Total number of Agent tool calls by tool name and status',
    labelNames: ['tool_name', 'status'] as const,
    registers: [registry],
  });

  const toolDurationSeconds = new Histogram({
    name: 'agent_tool_duration_seconds',
    help: 'Agent tool execution duration in seconds',
    labelNames: ['tool_name', 'status'] as const,
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
  });

  const guardrailTriggersTotal = new Counter({
    name: 'agent_guardrail_triggers_total',
    help: 'Total number of output guardrail interventions',
    registers: [registry],
  });

  const slowNoticesTotal = new Counter({
    name: 'agent_slow_notices_total',
    help: 'Total number of slow-response SSE notices sent',
    registers: [registry],
  });

  const timeoutsTotal = new Counter({
    name: 'agent_timeouts_total',
    help: 'Total number of Agent turns aborted due to timeout',
    registers: [registry],
  });

  const activeSseConnections = new Gauge({
    name: 'agent_active_sse_connections',
    help: 'Current number of open Agent SSE chat streams',
    registers: [registry],
  });

  return {
    get contentType() {
      return registry.contentType;
    },
    recordChatRequest(status, durationSeconds) {
      chatRequestsTotal.inc({ status });
      if (durationSeconds !== undefined) {
        llmDurationSeconds.observe({ status }, durationSeconds);
      }
    },
    recordToolCall(toolName, status, durationMs) {
      toolCallsTotal.inc({ tool_name: toolName, status });
      toolDurationSeconds.observe({ tool_name: toolName, status }, durationMs / 1000);
    },
    recordGuardrailTrigger() {
      guardrailTriggersTotal.inc();
    },
    recordSlowNotice() {
      slowNoticesTotal.inc();
    },
    recordTimeout() {
      timeoutsTotal.inc();
    },
    incActiveSse() {
      activeSseConnections.inc();
    },
    decActiveSse() {
      activeSseConnections.dec();
    },
    getMetrics() {
      return registry.metrics();
    },
  };
}
