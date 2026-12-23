FROM node:24-slim AS builder

WORKDIR /app
RUN npm install -g pnpm@11.11.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/agent/package.json ./apps/agent/
COPY apps/web/package.json ./apps/web/

RUN pnpm install --frozen-lockfile --filter @tripmate/agent...

COPY packages/shared ./packages/shared

RUN pnpm --filter @tripmate/shared build

# Flue useSandbox(local)의 bash 도구 지원 및 Node 24 내장 node:sqlite 사용을 위해 slim 이미지 사용
FROM node:24-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
RUN npm install -g pnpm@11.11.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/agent/package.json ./apps/agent/
COPY apps/web/package.json ./apps/web/

RUN pnpm install --prod --frozen-lockfile --filter @tripmate/agent...

COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY apps/agent/src ./apps/agent/src
COPY apps/agent/flue.config.ts ./apps/agent/flue.config.ts

WORKDIR /app/apps/agent
RUN mkdir -p /app/apps/agent/.flue

EXPOSE 3001
CMD ["node", "src/server.ts"]
