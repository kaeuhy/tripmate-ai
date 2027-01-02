import { AsyncLocalStorage } from 'node:async_hooks';

const requestIdStorage = new AsyncLocalStorage<string>();

// Agent /chat 요청의 requestId를 비동기 하위 호출(Tool -> API)까지 전파하는 컨텍스트
export function runWithRequestId<T>(requestId: string, fn: () => Promise<T>): Promise<T> {
  return requestIdStorage.run(requestId, fn);
}

export function getCurrentRequestId(): string | undefined {
  return requestIdStorage.getStore();
}
