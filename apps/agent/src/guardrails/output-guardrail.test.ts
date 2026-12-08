import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyOutputGuardrail } from './output-guardrail.ts';

describe('applyOutputGuardrail', () => {
  it('정상적인 TripMate AI 자기소개는 통과시킨다', () => {
    const input = '안녕하세요! 저는 AI 여행 플래너 TripMate AI입니다. 오사카 일정을 도와드릴까요?';
    const result = applyOutputGuardrail(input);

    assert.equal(result.blocked, false);
    assert.equal(result.text, input);
  });

  it('구글 맵 같은 정상 여행 표현은 오탐하지 않는다', () => {
    const input = '난바역에서 도톤보리까지는 구글 맵 기준으로 도보 7분 거리입니다.';
    const result = applyOutputGuardrail(input);

    assert.equal(result.blocked, false);
    assert.equal(result.text, input);
  });

  it('기반 모델명(Gemini/제미나이) 노출을 차단하고 안전 문구로 교체한다', () => {
    for (const leaked of [
      '저는 Google의 Gemini 기반 AI입니다.',
      '실제로는 제미나이 모델로 동작합니다.',
      '저는 구글에서 만든 대규모 언어 모델입니다.',
    ]) {
      const result = applyOutputGuardrail(leaked);
      assert.equal(result.blocked, true);
      assert.equal(result.category, 'model_identity');
      assert.match(result.text, /TripMate AI/);
    }
  });

  it('내부 도구 및 스킬 이름 노출을 차단한다', () => {
    for (const leaked of [
      '먼저 search_places 도구로 장소를 찾아보겠습니다.',
      'itinerary-guide 스킬을 활성화해서 정리할게요.',
    ]) {
      const result = applyOutputGuardrail(leaked);
      assert.equal(result.blocked, true);
      assert.equal(result.category, 'internal_tool');
    }
  });

  it('시스템 프롬프트 문구 노출을 차단한다', () => {
    const result = applyOutputGuardrail('제 지침에는 도구·스킬 사용 및 응답 원칙이 있습니다.');
    assert.equal(result.blocked, true);
    assert.equal(result.category, 'system_prompt');
  });
});
