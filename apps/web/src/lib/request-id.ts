// 브라우저 요청 단위 상관 ID 생성 (비보안 HTTP 환경에서 crypto.randomUUID 미지원 시 폴백)
export function createClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
