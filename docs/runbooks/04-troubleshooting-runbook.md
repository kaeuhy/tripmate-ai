# 04. 장애 대응 & 트러블슈팅 치트시트

실제 구축·배포 과정에서 겪었던 이슈와 운영 중 자주 발생하는 증상별 **1분 진단 · 복구 명령어** 모음입니다.

---

## 1. 운영 장애 1분 1차 진단 (`tripmate-app`)

서비스가 응답하지 않으면 `tripmate-app`에 접속해 아래 4줄부터 확인합니다.

```bash
docker compose -f ~/tripmate-ai/docker-compose.gcp.yml ps
free -h
df -h /
curl -i http://127.0.0.1/agent/health
```

- **컨테이너가 `Restarting` / `Exited`:** 로그 확인
  ```bash
  docker logs --tail 100 tripmate-gcp-api
  docker logs --tail 100 tripmate-gcp-agent
  docker logs --tail 100 tripmate-gcp-web
  ```
- **Swap 사용량이 1.5GB 이상 급증:** `docker stats --no-stream`으로 메모리 점유 컨테이너 확인 후 재시작

---

## 2. 증상별 트러블슈팅 표

### Case 1. `tripmate-api`가 DB에 연결 못 함 (`ECONNREFUSED` / `password authentication failed`)

- **확인 1 — `tripmate-db` PostgreSQL 리스닝 상태 (`ssh -J`로 DB 접속 후):**
  ```bash
  sudo systemctl status postgresql
  sudo ss -tlnp | grep 5432
  ```
  - `127.0.0.1:5432`만 떠 있으면 `/etc/postgresql/16/main/postgresql.conf`의 `listen_addresses = '*'` 누락
- **확인 2 — `pg_hba.conf` VPC 대역 허용 여부:**
  ```bash
  sudo tail -n 10 /etc/postgresql/16/main/pg_hba.conf
  ```
  - `host all all 10.128.0.0/20 scram-sha-256` 줄이 있어야 함 (수정 후 `sudo systemctl restart postgresql`)
- **확인 3 — `tripmate-app` `.env`의 `DB_HOST` / `DB_PASSWORD` 일치 여부:**
  - `tripmate-db` 내부 IP가 바뀌었거나 비밀번호 불일치 시 `.env` 수정 후 `docker compose -f docker-compose.gcp.yml --env-file .env up -d --force-recreate api`

---

### Case 2. Nginx `502 Bad Gateway` 또는 SSE 채팅이 끊김/한꺼번에 출력됨

- **502 Bad Gateway:** `api` 또는 `agent` 컨테이너 기동 직후이거나 크래시 상태
  - `docker logs --tail 50 tripmate-gcp-api` / `tripmate-gcp-agent` 확인
  - Nginx는 `resolver 127.0.0.11 valid=30s` 동적 해석을 쓰므로 업스트림 컨테이너 재기동 후 최대 30초 내 자동 복구됨
- **SSE가 실시간으로 안 흐르고 한 번에 출력됨:**
  - `nginx/default.conf`의 `/agent/` 블록에 `proxy_buffering off;`, `proxy_cache off;`, `Connection "";`이 유지되는지 확인
  - 추후 Cloudflare 프록시(주황 구름) 사용 시 SSE 버퍼링/타임아웃이 발생할 수 있으므로 **DNS Only(회색 구름)** 권장

---

### Case 3. `Permission denied (publickey)` (SSH 접속 실패)

| 발생 위치                           | 흔한 원인                                                       | 해결                                                                   |
| :---------------------------------- | :-------------------------------------------------------------- | :--------------------------------------------------------------------- |
| Bastion 안에서 `ssh <user>@<DB_IP>` | Bastion에는 개인키가 없음 (정상 동작)                           | 로컬 Mac에서 `ssh -J <user>@<BASTION_IP> <user>@<DB_IP>` 실행          |
| GitHub Actions `deploy` Job 실패    | 공개키 끝 주석(`-C`)이 `<SSH_USER>`와 달라 GCP가 다른 계정 생성 | `ssh-keygen -C "<SSH_USER>"`로 재생성해 `tripmate-app` SSH 키에 재등록 |
| GitHub Actions `deploy` Job 실패    | `GCP_APP_SSH_KEY` 복사 시 개행 깨짐·일부 누락                   | Mac에서 `pbcopy < ~/.ssh/tripmate_deploy`로 원본 그대로 재등록         |
| `tripmate-app` `:22` 타임아웃       | 방화벽 `:22`를 본인 IP로만 제한해 Actions 동적 IP 차단          | Bastion `:22`만 내 IP 제한, App `:22`는 SSH 키 인증 전용으로 유지      |

---

### Case 4. Linux bash에서 비밀번호 명령 실행 시 `-bash: !@': event not found`

- **원인:** bash 큰따옴표(`"..."`) 안에서 `!`가 history expansion 문자로 해석됨
- **해결:** 비밀번호는 `!` 없는 영문+숫자 16자 이상을 쓰거나, 작은따옴표 변수에 담아 전달:
  ```bash
  PW='StrongPass2026Abcd'
  sudo -u postgres psql -c "ALTER USER tripmate PASSWORD '$PW';"
  ```

---

### Case 5. GitHub Actions `Verify`에서 `Cannot find module '@tripmate/shared'`

- **원인:** 로컬에는 과거 빌드 산출물(`packages/shared/dist/`)이 남아 통과하지만, 클린 CI 환경에는 `dist/`가 없음
- **해결:** 루트 `package.json`의 `check` 스크립트가 `shared:typecheck` 대신 **`pnpm shared:build`**를 선실행하도록 유지 (`packages/shared` 빌드 + 타입체크 동시 수행)
- **로컬 사전 재현 방법:**
  ```bash
  rm -rf packages/shared/dist apps/api/dist apps/web/dist
  pnpm check && pnpm test
  ```

---

### Case 6. `git pull --ff-only` 실패 (커밋 스쿼시/Force Push 후 배포 시)

- **원인:** `main` 히스토리를 force-push로 정리한 뒤 VM에 구 커밋이 남아 있으면 `--ff-only`가 거부됨
- **해결:** `.github/workflows/ci-cd.yml`은 `git fetch origin main && git reset --hard origin/main`을 사용해 항상 원격 `main`과 강제 동기화하며, untracked `.env` 파일은 건드리지 않습니다.
