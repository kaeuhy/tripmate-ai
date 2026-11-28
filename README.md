<div align="center">

# TripMate AI

**대화 한 번으로 여행 일정 설계, 예산 검증, 동선 최적화까지 자동화하는 AI 여행 플래너**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Flue](https://img.shields.io/badge/Flue-Agent_Runtime-111827?style=flat-square)](https://flueframework.com/)
[![NestJS](https://img.shields.io/badge/NestJS-API-E0234E?style=flat-square&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![React](https://img.shields.io/badge/React-Web-61DAFB?style=flat-square&logo=react&logoColor=111827)](https://react.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E?style=flat-square)](./LICENSE)

</div>

---

## Overview

**TripMate AI**는 목적지·기간·예산·취향만 입력하면 AI 에이전트가 장소를 탐색하고 일자별 일정을 구성하며, 예산 초과 여부를 실시간으로 점검해 최종 일정표(`itinerary.md`)까지 만들어 주는 오픈소스 여행 플래너입니다.

## Core Capabilities

| Capability                  | Description                                                                                   |
| :-------------------------- | :-------------------------------------------------------------------------------------------- |
| **Conversational Planning** | 자연어로 전체 일정을 생성하고, 특정 시간대나 장소만 정밀하게 부분 수정합니다.                 |
| **Budget Guardrails**       | 일정 변경 시 예상 비용을 자동 집계하며, 예산 초과 변경은 사용자 승인 후 반영합니다.           |
| **Route & Schedule Export** | 동선 효율을 고려해 일정을 정리하고, 일정표와 준비물 체크리스트를 `itinerary.md`로 내보냅니다. |
| **Durable Sessions**        | 여행별 세션 컨텍스트를 유지해 여러 턴에 걸친 조건 합의와 수정 이력을 이어갑니다.              |

## Architecture

```text
┌────────────────────────┐      HTTP / Stream      ┌──────────────────────────────┐
│   apps/web (React)     │ ◀─────────────────────▶ │    apps/agent (Flue)         │
│   Itinerary Board & UI │                         │    Harness · Tools · State   │
└────────────────────────┘                         └──────────────┬───────────────┘
                                                                  │ Tool Calling
                                                                  ▼ (REST API)
                                                   ┌──────────────────────────────┐
                                                   │    apps/api (NestJS)         │
                                                   │    Trips · Schedule · Budget │
                                                   └──────────────┬───────────────┘
                                                                  │
                                                                  ▼
                                                   ┌──────────────────────────────┐
                                                   │          Data Store          │
                                                   └──────────────────────────────┘
```

### Monorepo Layout

```text
tripmate-ai/
├── apps/
│   ├── agent/          # Flue AI Agent Runtime (Node.js · Google Gemini · Valibot)
│   ├── api/            # NestJS REST API Server
│   └── web/            # React Web Application
└── packages/           # Shared Types & Validation Schemas
```

## Quick Start

> **Requires:** Node.js `>= 22.19.0`, pnpm `>= 11`, [Google AI Studio API Key](https://aistudio.google.com/apikey)

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment variables
cp apps/agent/.env.example apps/agent/.env
# Set GEMINI_API_KEY in apps/agent/.env

# 3. Verify setup
pnpm agent:typecheck
```

## License

MIT © [Eunhyeon Kang](./LICENSE)
