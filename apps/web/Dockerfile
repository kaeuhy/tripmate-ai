FROM node:24-alpine AS builder

WORKDIR /app
RUN npm install -g pnpm@11.11.0

# 의존성 레이어 캐시 극대화를 위해 manifest만 먼저 복사
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/agent/package.json ./apps/agent/
COPY apps/web/package.json ./apps/web/

RUN pnpm install --frozen-lockfile --filter @tripmate/web...

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

RUN pnpm --filter @tripmate/shared build && pnpm --filter @tripmate/web build

# 최종 런타임 이미지: Vite 정적 산출물 + Nginx 설정만 포함
FROM nginx:1.27-alpine AS runner

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80 9113
CMD ["nginx", "-g", "daemon off;"]
