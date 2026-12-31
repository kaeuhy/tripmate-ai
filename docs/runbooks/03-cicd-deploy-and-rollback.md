# 03. GitHub Actions · GHCR 무빌드 배포 & 긴급 롤백 매뉴얼

GitHub Actions에서 테스트와 Docker 빌드를 끝내고 **GHCR(`ghcr.io`)**을 거쳐 `tripmate-app`에 무빌드 배포하는 파이프라인 운영 및 롤백 가이드입니다.

---

## 0. 브랜치 전략 · 보호 규칙 & 머지 정책

```text
[<type>/<kebab-summary>] ── PR (Verify + Rebase) ──▶ [develop] (통합·검증)
                                                          │
                                              PR (Verify + Rebase)
                                                          ▼
                                                       [main] ── 자동 GHCR 빌드 & GCP 배포
                                              (main · develop 모두 직접 Push / Force Push 차단)
```

- **브랜치 네이밍 규칙:** `<type>/<kebab-summary>`
  - 허용 `<type>`: `feat`, `fix`, `refactor`, `docs`, `chore`, `ci`, `hotfix`
  - 예시: `feat/observability-logging`, `fix/ci-shared-build`, `docs/ops-runbooks`, `chore/branch-strategy`
- **이중 보호 정책:**
  - **원격 (GitHub Branch Protection):** `main` · `develop` 모두 관리자 포함 직접 Push/Force Push 차단(`enforce_admins: true`), PR 필수(`approvals: 0`), `Verify` 체크 통과 필수, 머지 방식은 **Rebase and merge** 통일
  - **로컬 ([.githooks/pre-push](../../.githooks/pre-push)):** `pnpm install` 시 `prepare` 스크립트가 `core.hooksPath`를 자동 활성화해 `main`/`develop` 직접 푸시 및 브랜치명 규칙 위반을 로컬에서 선차단
- **주의 (`develop → main` Rebase 머지 시):** GitHub의 Rebase and Merge는 커밋 해시(SHA)를 새로 작성하므로, 릴리스 직후 `develop`과 `main`의 SHA가 달라져 다음 PR에서 이전 커밋이 다시 보일 수 있습니다. 충돌이 누적되면 `main` 기준 새 브랜치에서 동기화 PR을 열거나 `develop → main`만 Merge Commit 허용을 검토하세요.

---

## 1. 파이프라인 구조 ([.github/workflows/ci-cd.yml](../../.github/workflows/ci-cd.yml))

```text
[PR / Push]
    │
    ▼
Job 1: verify (항상 실행)
  ├─ pnpm install --frozen-lockfile
  ├─ pnpm check (oxlint · oxfmt · shared:build · 3-app typecheck)
  ├─ pnpm test (node --test 24개 단위 테스트)
  ├─ pnpm shared:build && pnpm api:build && pnpm web:build
  └─ 변경 파일 판별: README.md / LICENSE / assets/ / docs/ 만 바뀐 경우 should_deploy=false
    │
    ▼ (main push + should_deploy=true 또는 workflow_dispatch)
Job 2: build-and-push (Matrix 3종 병렬: web / api / agent)
  ├─ linux/amd64 빌드 + GitHub Actions 레이어 캐시 (type=gha)
  └─ ghcr.io/<owner>/tripmate-{web,api,agent} :sha-<7자리>, :latest 푸시
    │
    ▼ (concurrency: cancel-in-progress=false — 진행 중 배포 보호)
Job 3: deploy (tripmate-app SSH 무빌드 배포)
  ├─ 1회용 GITHUB_TOKEN(packages: read)을 SSH stdin으로 전달해 GHCR 로그인
  ├─ git fetch origin main && git reset --hard origin/main (untracked .env 유지)
  ├─ .env.gcp 우선 / .env 폴백 감지 → docker compose pull && up -d --remove-orphans
  ├─ 30초 헬스체크 (tripmate-gcp-api running + /agent/health + / 200)
  ├─ docker image prune -f (20GB 디스크 고갈 방지)
  └─ trap + always() 이중 docker logout ghcr.io (VM에 영구 토큰 미보관)
```

---

## 2. GitHub Repository Secrets 세팅 (신규 레포·키 로테이션 시)

**GitHub 레포 → `Settings → Secrets and variables → Actions`**에 아래 3개를 등록합니다.

| Secret 이름       | 값                                          | 비고                                        |
| :---------------- | :------------------------------------------ | :------------------------------------------ |
| `GCP_APP_HOST`    | `<APP_IP>` (`tripmate-app` 외부 IP, 숫자만) | `http://`, 포트, 공백 포함 금지             |
| `GCP_APP_USER`    | `<SSH_USER>` (예: `kaeuhy`)                 | `tripmate-app`에 등록된 SSH 계정명          |
| `GCP_APP_SSH_KEY` | `~/.ssh/tripmate_deploy` 개인키 전체        | `BEGIN` ~ `END` 줄까지 모두 포함 (`pbcopy`) |

> `GITHUB_TOKEN`은 GitHub Actions가 매 실행마다 자동 발급·만료시키므로 별도 PAT를 등록할 필요가 없습니다.

---

## 3. 배포 상태 확인 및 수동 배포

### 배포 확인 (`tripmate-app`)

```bash
docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}"
```

`IMAGE` 컬럼이 `ghcr.io/<owner>/tripmate-*:sha-<7자리>`로 표시되고 `tripmate-gcp-agent`가 `(healthy)`면 정상입니다.

### 수동 재배포 (`workflow_dispatch`)

- 코드 변경 없이 `main` 최신 커밋을 다시 빌드·배포하려면 **GitHub → Actions → `CI / CD (GHCR + GCP)` → `Run workflow`** 버튼을 클릭합니다.

---

## 4. 장애 발생 시 10초 긴급 롤백

배포 직후 오류가 발생하면, **직전 정상 커밋의 7자리 SHA 태그**로 VM에서 즉시 컨테이너를 되돌릴 수 있습니다.

### 방법 A. VM에서 즉시 롤백 (가장 빠름, ~10초)

1. GitHub 커밋 히스토리 또는 GHCR Packages에서 직전 정상 태그(`sha-<이전7자리>`) 확인
2. `tripmate-app` 접속 후 실행 _(GHCR 패키지가 Private이면 먼저 1회 로그인 필요)_:
   ```bash
   cd ~/tripmate-ai
   IMAGE_TAG=sha-<이전7자리> docker compose \
     -f docker-compose.gcp.yml --env-file .env up -d
   ```
3. 헬스체크 확인:
   ```bash
   curl -fsS http://127.0.0.1/agent/health && echo "OK"
   ```

### 방법 B. Git Revert PR 후 자동 재배포 (권장 영구 복구)

VM에서 급한 불을 끈 뒤, 반드시 Git 이력도 되돌려 다음 배포 때 문제가 재발하지 않게 합니다. (`main` 직접 푸시가 차단되어 있으므로 `hotfix/` 브랜치에서 PR로 머지합니다.)

```bash
git checkout -b hotfix/revert-broken-release origin/main
git revert <문제커밋SHA>
git push -u origin hotfix/revert-broken-release
# GitHub에서 main 대상 PR 생성 -> Verify 통과 후 머지 (동일 변경을 develop에도 반영)
```

> **주의 — 코드 롤백 ≠ DB 스키마 롤백:** 현재 `apps/api`는 개발 편의를 위해 TypeORM `synchronize: true`가 활성화되어 있습니다. 테이블/컬럼을 변경하는 커밋을 배포한 뒤 코드만 이전 SHA로 되돌리면 부팅 오류나 데이터 불일치가 발생할 수 있으므로, 스키마 변경 배포 전에는 반드시 Private DB 백업(`pg_dump`)을 먼저 수행하세요.

---

## 5. 주기적 디스크 점검 (`tripmate-app` 20GB)

배포 스크립트가 매번 `docker image prune -f`로 dangling 레이어를 정리하지만, 오래된 태그 이미지가 쌓일 경우 월 1회 확인합니다.

```bash
df -h /
docker system df
# 최근 7일 이상 미사용 이미지만 정리 (실행 중 컨테이너·볼륨은 건드리지 않음)
docker image prune -a --filter "until=168h" -f
```
