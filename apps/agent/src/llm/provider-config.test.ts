import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { init, useModel } from '@flue/runtime';
import { start } from '@flue/runtime/node';

import {
  DEFAULT_GEMINI_MODEL,
  OPENAI_COMPATIBLE_PROVIDER_ID,
  registerConfiguredLlmProvider,
  resolveLlmConfig,
} from './provider-config.ts';

describe('resolveLlmConfig', () => {
  it('LLM_PROVIDER 미설정 시 기본 Gemini 설정을 반환한다', () => {
    const config = resolveLlmConfig({});
    assert.equal(config.provider, 'gemini');
    assert.equal(config.model, DEFAULT_GEMINI_MODEL);
    assert.equal(config.modelSpec, `google/${DEFAULT_GEMINI_MODEL}`);
    assert.deepEqual(config.useModelOptions, { thinkingLevel: 'low' });
  });

  it('openai-compatible 설정 시 슬래시를 정규화하고 키 기본값을 채운다', () => {
    const config = resolveLlmConfig({
      LLM_PROVIDER: 'openai-compatible',
      LLM_BASE_URL: 'http://10.128.0.5:11434/v1///',
      LLM_MODEL: 'qwen2.5:14b',
    });

    assert.equal(config.provider, OPENAI_COMPATIBLE_PROVIDER_ID);
    assert.equal(config.baseUrl, 'http://10.128.0.5:11434/v1');
    assert.equal(config.model, 'qwen2.5:14b');
    assert.equal(config.apiKey, 'not-needed');
    assert.equal(config.modelSpec, 'openai-compatible/qwen2.5:14b');
    assert.deepEqual(config.useModelOptions, {});
  });

  it('vLLM Hugging Face 슬래시 포함 모델 ID도 정상 조합한다', () => {
    const config = resolveLlmConfig({
      LLM_PROVIDER: 'openai-compatible',
      LLM_BASE_URL: 'http://10.128.0.5:8000/v1',
      LLM_MODEL: 'Qwen/Qwen2.5-7B-Instruct-AWQ',
      LLM_API_KEY: 'secret-token',
    });

    assert.equal(config.provider, 'openai-compatible');
    assert.equal(config.apiKey, 'secret-token');
    assert.equal(config.modelSpec, 'openai-compatible/Qwen/Qwen2.5-7B-Instruct-AWQ');
  });

  it('필수 환경 변수가 없거나 잘못된 값이면 명확한 에러를 던진다', () => {
    assert.throws(
      () => resolveLlmConfig({ LLM_PROVIDER: 'unknown' }),
      /지원하지 않는 LLM_PROVIDER/,
    );
    assert.throws(
      () => resolveLlmConfig({ LLM_PROVIDER: 'openai-compatible', LLM_MODEL: 'qwen2.5:7b' }),
      /LLM_BASE_URL/,
    );
    assert.throws(
      () =>
        resolveLlmConfig({
          LLM_PROVIDER: 'openai-compatible',
          LLM_BASE_URL: 'ftp://10.0.0.1/v1',
          LLM_MODEL: 'qwen2.5:7b',
        }),
      /http:\/\/ 또는 https:\/\//,
    );
    assert.throws(
      () =>
        resolveLlmConfig({
          LLM_PROVIDER: 'openai-compatible',
          LLM_BASE_URL: 'http://10.128.0.5:11434/v1',
        }),
      /LLM_MODEL/,
    );
  });
});

describe('registerConfiguredLlmProvider', () => {
  it('등록된 openai-compatible 프로바이더로 Flue 에이전트가 /v1/chat/completions 요청을 보낸다', async () => {
    let capturedUrl = '';
    let capturedAuth = '';
    let capturedBody: Record<string, unknown> = {};

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, initOptions?: RequestInit) => {
      capturedUrl =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const headers = new Headers(initOptions?.headers);
      capturedAuth = headers.get('authorization') ?? '';
      capturedBody = JSON.parse(String(initOptions?.body ?? '{}')) as Record<string, unknown>;

      const model = String(capturedBody.model ?? '');
      const ssePayload = [
        `data: ${JSON.stringify({
          id: 'chatcmpl-test',
          object: 'chat.completion.chunk',
          created: 1700000000,
          model,
          choices: [
            {
              index: 0,
              delta: { role: 'assistant', content: '오사카 추천 완료' },
              finish_reason: null,
            },
          ],
        })}\n\n`,
        `data: ${JSON.stringify({
          id: 'chatcmpl-test',
          object: 'chat.completion.chunk',
          created: 1700000000,
          model,
          choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
        })}\n\n`,
        'data: [DONE]\n\n',
      ].join('');

      return new Response(ssePayload, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }) as typeof globalThis.fetch;

    const baseUrl = 'http://10.128.0.5:8000/v1';
    const modelId = 'Qwen/Qwen2.5-7B-Instruct-AWQ';

    const config = registerConfiguredLlmProvider({
      LLM_PROVIDER: 'openai-compatible',
      LLM_BASE_URL: baseUrl,
      LLM_MODEL: modelId,
      LLM_API_KEY: 'local-test-key',
    });

    function MockOpenAIAgent() {
      useModel(config.modelSpec, config.useModelOptions);
      return '테스트 에이전트입니다.';
    }
    MockOpenAIAgent.agentName = 'mock-openai-agent';

    const flue = await start({ agents: [MockOpenAIAgent] });
    try {
      const agent = init(MockOpenAIAgent, { id: 'test-openai-compat' });
      const receipt = await agent.dispatch('안녕');
      const reply = await agent.read(receipt);

      assert.equal(capturedUrl, 'http://10.128.0.5:8000/v1/chat/completions');
      assert.equal(capturedAuth, 'Bearer local-test-key');
      assert.equal(capturedBody.model, modelId);
      assert.equal(capturedBody.store, undefined);
      assert.equal(reply.text, '오사카 추천 완료');
    } finally {
      await flue.stop();
      globalThis.fetch = originalFetch;
    }
  });
});
