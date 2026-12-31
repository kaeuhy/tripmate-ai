# 01. GCP 3-티어 인프라 구축 매뉴얼

GCP `us-central1-a`(아이오와) 단일 리전·동일 VPC 안에 **Bastion · Private DB · App VM** 3-티어 환경을 처음부터 재구축하는 절차입니다.

---

## 1. 리전 및 VM 스펙 선정 기준

- **리전: `us-central1` (`us-central1-a`)**
  - Always Free `e2-micro` 1대 + 표준 영구 디스크 30GB 무료 적용 리전
  - 추후 On-demand NVIDIA T4 GPU VM 및 GCS Always Free(5GB)와 동일 리전 유지 → **리전 간 VPC Egress 과금 `$0`**
- **VM 3대 스펙 요약**

| VM 이름            | 머신 유형  | OS                       | 디스크 (반드시 표준)  | 외부 IP  | 네트워크 태그                        | 역할                            |
| :----------------- | :--------- | :----------------------- | :-------------------- | :------- | :----------------------------------- | :------------------------------ |
| `tripmate-bastion` | `e2-micro` | Ubuntu 24.04 LTS Minimal | 20GB 표준 영구 디스크 | 있음     | `bastion`                            | SSH 관문 (Always Free 대상)     |
| `tripmate-db`      | `e2-micro` | Ubuntu 24.04 LTS Minimal | 10GB 표준 영구 디스크 | **없음** | `private-db`                         | PostgreSQL 16 (VPC 내부망 전용) |
| `tripmate-app`     | `e2-small` | Ubuntu 24.04 LTS Minimal | 20GB 표준 영구 디스크 | 있음     | `http-server`, `https-server`, `app` | Nginx + NestJS + Flue Agent     |

> **GCP 콘솔 과금 함정 체크리스트 (VM 생성 시 반드시 확인)**
>
> 1. **부팅 디스크 유형:** 기본값인 `균형 있는 영구 디스크(pd-balanced)`를 반드시 **`표준 영구 디스크(pd-standard)`**로 변경 (합산 30GB까지 Always Free)
> 2. **데이터 보호(백업/스냅샷 일정):** **`백업 없음`** 선택 (스냅샷 저장소 과금 방지)
> 3. **모니터링 가능성(Ops Agent):** **설치 체크 해제** (`e2-micro`/`e2-small` RAM 절약 + Cloud Monitoring 과금 방지)

---

## 2. 사전 준비: 관리자 SSH 공개키 등록

1. Mac에 SSH 키가 없다면 생성:
   ```bash
   ssh-keygen -t ed25519 -C "<SSH_USER>" -f ~/.ssh/id_ed25519
   cat ~/.ssh/id_ed25519.pub
   ```
2. **GCP 콘솔 → Compute Engine → 메타데이터 → SSH 키 → 수정**에서 공개키 등록
   - 공개키 맨 끝의 주석(`<SSH_USER>`)이 VM의 Linux 계정명이 됩니다.
   - _(배포 전용 키는 메타데이터가 아닌 `tripmate-app` 단독으로 등록 — [02-ssh-and-db-access.md](./02-ssh-and-db-access.md) 참고)_

---

## 3. `tripmate-bastion` 생성

1. **Compute Engine → VM 인스턴스 → 인스턴스 만들기**
2. 이름: `tripmate-bastion` / 리전: `us-central1` / 영역: `us-central1-a`
3. 머신 유형: `e2-micro`
4. OS 및 스토리지: `Ubuntu 24.04 LTS Minimal`, **20GB 표준 영구 디스크**
5. 데이터 보호: **백업 없음** / 모니터링 가능성: **Ops Agent 해제**
6. 네트워킹 → 네트워크 태그: `bastion` (HTTP/HTTPS 체크 해제)
7. 생성 완료 후 접속 확인:
   ```bash
   ssh <SSH_USER>@<BASTION_IP>
   ```

---

## 4. `tripmate-db` 생성 및 PostgreSQL 16 격리 세팅

Private DB는 최종적으로 **External IP: None**으로 운영하지만, 초기 `apt install postgresql`을 위해 **임시 외부 IP로 생성 → 설치 완료 → 외부 IP 즉시 제거** 순서로 진행합니다. (NAT Gateway 비용 절감)

### 4-1. VM 생성 (임시 외부 IP 사용)

- 이름: `tripmate-db` / `us-central1-a` / `e2-micro`
- 디스크: **10GB 표준 영구 디스크** (Bastion 20GB + DB 10GB = 30GB 무료 한도)
- 백업 없음 / Ops Agent 해제 / 네트워크 태그: `private-db`

### 4-2. PostgreSQL 16 설치 및 내부망 허용

`tripmate-db`에 SSH 접속한 뒤 순서대로 실행합니다.

```bash
sudo apt update && sudo apt install -y postgresql
```

DB 사용자 및 데이터베이스 생성 _(비밀번호에 `!`를 넣으면 bash history 확장이 터지므로 영문+숫자 16자 이상 권장)_:

```bash
PW='<STRONG_DB_PASSWORD>'
sudo -u postgres psql -c "CREATE USER tripmate WITH PASSWORD '$PW';"
sudo -u postgres psql -c "CREATE DATABASE tripmate OWNER tripmate;"
```

VPC 내부망(`10.128.0.0/20`) 접속 허용 및 재시작:

```bash
cd /etc/postgresql/16/main
sudo sed -i "s/#listen_addresses = 'localhost'/listen_addresses = '*'/" postgresql.conf
P="host all all 10.128.0.0/20 scram-sha-256"
echo "$P" | sudo tee -a pg_hba.conf
sudo systemctl restart postgresql
sudo ss -tlnp | grep 5432
```

`0.0.0.0:5432` LISTEN 출력이 확인되면 접속을 종료합니다.

### 4-3. 외부 IP 제거 (Private DB 전환)

1. **GCP 콘솔 → VM 인스턴스 → `tripmate-db` → [수정]**
2. **네트워크 인터페이스(`nic0`)** 펼치기 → **외부 IPv4 주소**를 **`없음(None)`**으로 변경 → **[저장]**
3. VM 목록에서 `tripmate-db`의 **외부 IP가 비어 있음**을 확인하고 **내부 IP(`<DB_PRIVATE_IP>`, 예: `10.128.0.4`)**를 메모합니다.

---

## 5. `tripmate-app` 생성, Swap 2GB 및 Docker 세팅

### 5-1. VM 생성

- 이름: `tripmate-app` / `us-central1-a` / `e2-small` (vCPU 2, RAM 2GB)
- OS 및 스토리지: `Ubuntu 24.04 LTS Minimal`, **20GB 표준 영구 디스크**
- 백업 없음 / Ops Agent 해제
- 네트워킹: **HTTP 트래픽 허용**, **HTTPS 트래픽 허용** 체크 + 네트워크 태그: `http-server`, `https-server`, `app`

### 5-2. Swap 2GB 영구 등록 (`e2-small` OOM 방어)

`tripmate-app` 접속 후 실행:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

`Swap: 2.0Gi`가 보이면 완료입니다.

### 5-3. Docker Engine & Compose 플러그인 설치

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
```

SSH를 **끊었다가 다시 접속**해 그룹 권한을 적용한 뒤 `docker ps`가 `sudo` 없이 동작하는지 확인합니다.

### 5-4. 저장소 클론 및 `.env` 작성

```bash
git clone https://github.com/<GITHUB_OWNER>/tripmate-ai.git ~/tripmate-ai
cd ~/tripmate-ai
cp .env.gcp.example .env
nano .env
```

`.env`에 실제 값 입력 (`DB_HOST=<DB_PRIVATE_IP>`, `DB_PASSWORD=<STRONG_DB_PASSWORD>`, `GEMINI_API_KEY=<KEY>`):

- 저장 후 소유자만 읽을 수 있도록 권한 잠금:
  ```bash
  chmod 600 ~/tripmate-ai/.env
  ```

### 5-5. 최초 기동 및 검증

- **CI/CD 구성 후:** GitHub Actions가 GHCR에서 이미지를 `pull`해 자동 기동합니다([03-cicd-deploy-and-rollback.md](./03-cicd-deploy-and-rollback.md)).
- **수동 초기 기동 시 (OOM 방지를 위해 순차 빌드):**
  ```bash
  cd ~/tripmate-ai
  docker compose -f docker-compose.gcp.yml --env-file .env build api
  docker compose -f docker-compose.gcp.yml --env-file .env build agent
  docker compose -f docker-compose.gcp.yml --env-file .env build web
  docker compose -f docker-compose.gcp.yml --env-file .env up -d
  ```
- 검증:
  ```bash
  docker compose -f docker-compose.gcp.yml ps
  curl -fsS http://127.0.0.1/agent/health
  ```
  브라우저에서 `http://<APP_IP>` 접속 및 Private DB에 `trips`·`schedule_items` 테이블 생성 여부를 확인합니다.
