<div align="center">

# TripMate AI

**대화 한 번으로 여행 일정 설계, 예산 검증, 동선 최적화까지 자동화하는 AI 여행 플래너**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Flue](https://img.shields.io/badge/Flue-Agent_Runtime-111827?style=flat-square)](https://flueframework.com/)
[![NestJS](https://img.shields.io/badge/NestJS-API-E0234E?style=flat-square&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![React](https://img.shields.io/badge/React-19_·_Vite-61DAFB?style=flat-square&logo=react&logoColor=111827)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Nginx](https://img.shields.io/badge/Nginx-Reverse_Proxy-009639?style=flat-square&logo=nginx&logoColor=white)](https://nginx.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)
[![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-CI%2FCD-2088FF?style=flat-square&logo=githubactions&logoColor=white)](https://github.com/features/actions)
[![Grafana](https://img.shields.io/badge/Grafana-Loki_·_Prometheus-F46800?style=flat-square&logo=grafana&logoColor=white)](https://grafana.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E?style=flat-square)](./LICENSE)

</div>

---

## Overview

**TripMate AI**는 목적지·기간·예산만 입력하면 AI 에이전트가 장소를 탐색하고 일자별 일정을 구성하며, 예산 초과 여부를 실시간으로 점검해 일정 보드 반영 및 최종 일정표(`itinerary.md`) 작성까지 도와주는 풀스택 AI 여행 플래너입니다.

## Architecture

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/architecture-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/architecture-light.svg" />
    <img src="./assets/architecture-dark.svg" alt="TripMate AI Full-Stack Architecture" width="100%" />
  </picture>
</p>

### Monorepo Layout

```text
tripmate-ai/
├── .github/workflows/
│   └── ci-cd.yml       # GitHub Actions CI(린트·테스트·빌드) → GHCR 병렬 푸시 → GCP 무빌드 SSH 배포
├── apps/
│   ├── agent/          # Flue AI Agent Runtime (CLI & HTTP/SSE · Gemini / OpenAI-Compatible Ollama·vLLM · Valibot · Dockerfile)
│   ├── api/            # NestJS REST API Server (TypeORM · PostgreSQL · Dockerfile)
│   └── web/            # React 19 + Vite + Tailwind CSS v4 + TanStack Query + React Router + Axios (Nginx Multi-stage Dockerfile)
├── packages/
│   └── shared/         # @tripmate/shared — agent / api / web 공용 도메인 타입·상수
├── docs/runbooks/      # 운영·유지보수 매뉴얼 (GCP 3-티어 구축 · SSH/DB · CI/CD 롤백 · 트러블슈팅 · 비용/보안)
├── nginx/
│   └── default.conf    # SPA try_files · 캐시 분리 · /api REST · /agent SSE 무버퍼링 리버스 프록시
├── docker-compose.yml       # 로컬 개발용 PostgreSQL 17
├── docker-compose.prod.yml  # 로컬 통합 배포 스택 (Nginx + API + Agent + PostgreSQL 루프백 격리)
└── docker-compose.gcp.yml   # GCP 3-티어 배포 스택 (App VM → VPC Private DB 내부 IP 연동)
```

## Core Capabilities

| Capability                         | Description                                                                                                                                                                                  |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Conversational SSE Planning**    | 브라우저 채팅에서 `HTTP POST + SSE`로 실시간 Tool 실행 상태와 응답을 스트리밍하며, 완료 즉시 왼쪽 일정 보드가 자동 동기화됩니다.                                                             |
| **Budget Guardrails**              | 일정 추가 시 예상 비용을 자동 집계하며, 예산 초과 항목은 즉시 저장하지 않고 사용자 승인(`usePersistentState` + 조건부 Tool) 후 반영합니다.                                                   |
| **Multi-Provider LLM Switch**      | 환경 변수(`LLM_PROVIDER`)만으로 Google Gemini와 OpenAI 호환 로컬 추론 서버(Ollama · vLLM `/v1/chat/completions`)를 코드 수정 없이 전환합니다.                                                |
| **GCP VPC & Containerized Stack**  | Multi-stage `Dockerfile` 3종 + `Nginx` 리버스 프록시(`try_files`, 캐시 분리, SSE `proxy_buffering off`) + Private DB(`External IP: None`) · Bastion 2-hop SSH 터널링 격리 구조를 제공합니다. |
| **CI/CD & Isolated Observability** | GitHub Actions + GHCR 무빌드 배포 파이프라인을 운영하며, 별도 관측 VM(`tripmate-obs`) 기반 **Grafana · Loki(JSON 구조화 로그) · Prometheus(`/metrics`)** 중앙 관측으로 확장합니다.           |
| **Output & Timeout Guardrails**    | 2계층 출력 가드레일(시스템 프롬프트 + 정규식 필터)과 10초 지연 안내 / 30초 타임아웃 `abort` 예외 처리를 제공합니다.                                                                          |
| **Route & Schedule Export**        | `itinerary-guide` 스킬과 격리된 샌드박스(`useSandbox`)를 통해 동선 정리 및 `itinerary.md` 일정표를 생성합니다.                                                                               |

## Quick Start

> **Requires:** Node.js `>= 22.19.0`, pnpm `>= 11`, Docker, [Google AI Studio API Key](https://aistudio.google.com/apikey)

### 1. 의존성 설치 및 환경 변수 설정

```bash
pnpm install

cp apps/agent/.env.example apps/agent/.env
cp apps/api/.env.example apps/api/.env
# apps/agent/.env 에 GEMINI_API_KEY 설정 (TRIPMATE_API_URL=http://localhost:3000)
# 로컬 LLM(Ollama / vLLM) 전환 시: LLM_PROVIDER=openai-compatible, LLM_BASE_URL, LLM_MODEL 설정
```

### 2. 로컬 풀스택 실행

```bash
# 1) PostgreSQL 컨테이너 실행
pnpm db:up

# 2) 터미널 1 — NestJS API 서버 (:3000)
pnpm api:dev

# 3) 터미널 2 — Flue Agent HTTP/SSE 서버 (:3001)
pnpm agent:serve

# 4) 터미널 3 — React 웹 앱 (:5173)
pnpm web:dev
```

브라우저에서 `http://localhost:5173`으로 접속합니다. (터미널 대화형 CLI만 실행하려면 `pnpm agent:chat`을 사용합니다.)

### 3. Docker Compose + Nginx 통합 실행 (운영 동일 구조)

```bash
cp .env.prod.example .env.prod
# .env.prod 에 DB_PASSWORD 및 GEMINI_API_KEY (또는 LLM_PROVIDER=openai-compatible 설정) 입력

docker compose -f docker-compose.prod.yml --env-file .env.prod up --build -d
```

- 기본 포트(`WEB_PORT=8080`) 기준 `http://localhost:8080` 단일 진입점으로 SPA(`/`) · NestJS(`/api/*`) · Flue SSE(`/agent/*`)가 Same-Origin으로 동작합니다.
- PostgreSQL은 `127.0.0.1:${DB_BIND_PORT:-5432}` 루프백 전용으로 바인딩되어 외부 인터넷에서는 차단되며, 운영 서버 조회 시 `ssh -L 5432:127.0.0.1:5432 user@<vm-ip>`(또는 Bastion 경유 2-hop 터널링)로 접속합니다.

### 4. 검증 및 테스트

```bash
# 린트 · 포맷 · 전체 패키지(shared/agent/api/web) 타입체크
pnpm check

# Agent 단위 테스트 (LLM 프로바이더 · Axios 클라이언트 · 출력 가드레일 · HTTP/SSE 서버)
pnpm test

# 프론트엔드 프로덕션 빌드 확인
pnpm web:build
```

## Operations Runbooks

실제 GCP 3-티어 구축·운영 과정에서 검증한 인수인계용 매뉴얼은 [docs/runbooks/](./docs/runbooks/README.md)에 정리되어 있습니다.

- [01. GCP 3-티어 인프라 구축](./docs/runbooks/01-gcp-infra-setup.md)
- [02. SSH 키 격리 · Bastion 터널링 · DB 접속](./docs/runbooks/02-ssh-and-db-access.md)
- [03. GitHub Actions · GHCR 배포 & 롤백](./docs/runbooks/03-cicd-deploy-and-rollback.md)
- [04. 장애 대응 & 트러블슈팅 치트시트](./docs/runbooks/04-troubleshooting-runbook.md)
- [05. 비용 통제 & 보안 체크리스트](./docs/runbooks/05-cost-and-security-checklist.md)

## License

MIT © [Eunhyeon Kang](./LICENSE)
