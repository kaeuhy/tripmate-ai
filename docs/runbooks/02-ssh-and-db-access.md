# 02. SSH 키 격리 · Bastion 2-hop 터널링 · DB 접속

Private DB(`External IP: None`)를 외부에 노출하지 않고 안전하게 관리하며, GitHub Actions 배포 키를 최소 권한으로 격리하는 매뉴얼입니다.

---

## 1. SSH 보안 핵심 원칙 3가지

1. **Bastion 서버에 개인키(`id_ed25519`)를 절대 복사하지 않는다.**
   - Bastion이 침해되더라도 내부 DB로 확산되지 않도록, 개인키는 **로컬 Mac에만 보관**하고 OpenSSH `ProxyJump`(`ssh -J`)로 2-hop 경유합니다.
2. **관리자 키와 CI/CD 배포 키를 분리한다.**
   - 관리자 키(`~/.ssh/id_ed25519`): 프로젝트 메타데이터 등록 (Bastion · DB · App 관리용)
   - 배포 전용 키(`~/.ssh/tripmate_deploy`): **`tripmate-app` 인스턴스에만 단독 등록** → GitHub Actions 키가 유출되더라도 `tripmate-bastion`과 `tripmate-db` 접근 차단
3. **비밀번호 SSH 로그인은 비활성화(키 인증 전용)를 유지한다.**
   - GCP Ubuntu 기본값이 `PasswordAuthentication no`이므로 별도 Linux 계정 비밀번호를 설정할 필요가 없습니다.

---

## 2. Private DB 2-hop 접속 (`ssh -J`)

```text
[로컬 Mac (개인키 보유)]
    │  1st hop (SSH)
    ▼
[tripmate-bastion (<BASTION_IP>)]   ← 개인키 없음, 단순 암호화 중계
    │  2nd hop (VPC 내부 SSH)
    ▼
[tripmate-db (<DB_PRIVATE_IP>)]     ← External IP: None
```

Mac 터미널에서 실행:

```bash
ssh -J <SSH_USER>@<BASTION_IP> <SSH_USER>@<DB_PRIVATE_IP>
```

> **주의:** `tripmate-bastion` 안에 먼저 들어가서 `ssh <SSH_USER>@<DB_PRIVATE_IP>`를 치면 `Permission denied (publickey)`가 나는 것이 **정상**입니다(Bastion에 개인키가 없기 때문). 반드시 로컬 Mac에서 `ssh -J`로 실행하세요.

---

## 3. DataGrip에서 Private DB 연결하기

DataGrip은 자체 2-hop SSH 터널링 기능을 제공하므로 터미널을 따로 띄워둘 필요가 없습니다.

1. DataGrip → `+` → **Data Source → PostgreSQL**
2. **SSH/SSL 탭**
   - `Use SSH tunnel` 체크
   - **Host:** `<BASTION_IP>` (`tripmate-bastion` 외부 IP)
   - **Port:** `22`
   - **User:** `<SSH_USER>`
   - **Authentication type:** `Key pair (OpenSSH or PuTTY)`
   - **Private key file:** `~/.ssh/id_ed25519`
3. **General 탭**
   - **Host:** `<DB_PRIVATE_IP>` (예: `10.128.0.4` — Bastion 기준 내부 IP)
   - **Port:** `5432`
   - **Authentication:** `User & Password`
   - **User:** `tripmate`
   - **Password:** `<STRONG_DB_PASSWORD>`
   - **Database:** `tripmate`
4. **Test Connection** 클릭 → 성공 확인 후 `tripmate → public → tables`에서 `trips`, `schedule_items` 확인

---

## 4. GitHub Actions 배포 전용 SSH 키 생성 및 격리 등록

### 4-1. 키 생성 (Mac)

> **`-C "<SSH_USER>"` 필수:** GCP는 공개키 맨 끝 주석을 Linux 사용자 이름으로 인식합니다. 주석이 다르면 엉뚱한 계정이 생성되어 `Permission denied`가 발생합니다.

```bash
ssh-keygen -t ed25519 -C "<SSH_USER>" \
  -f ~/.ssh/tripmate_deploy -N ""
pbcopy < ~/.ssh/tripmate_deploy.pub
```

### 4-2. `tripmate-app` 인스턴스에만 등록 (GCP 콘솔)

1. **Compute Engine → VM 인스턴스 → `tripmate-app` → [수정]**
2. **보안 및 액세스 → SSH 키 → [+ 항목 추가]** → 붙여넣기
3. 사용자 이름이 `<SSH_USER>`로 자동 인식되는지 확인 → **[저장]**

### 4-3. 로컬 접속 사전 검증 (Mac)

```bash
ssh -i ~/.ssh/tripmate_deploy <SSH_USER>@<APP_IP>
```

비밀번호 프롬프트 없이 접속되면 `docker ps && exit`로 Docker 그룹 권한까지 확인합니다.

---

## 5. DB 비밀번호 교체 절차 (무중단 최소화)

임시 비밀번호를 강력 비밀번호로 교체하거나 정기 로테이션할 때 아래 순서를 따릅니다.

1. **Private DB 비밀번호 변경 (`tripmate-db` 접속 후):**
   ```bash
   PW='<NEW_STRONG_PASSWORD>'
   sudo -u postgres psql -c "ALTER USER tripmate PASSWORD '$PW';"
   ```
2. **`tripmate-app` 환경변수 갱신 및 API 컨테이너만 재기동:**
   ```bash
   cd ~/tripmate-ai
   nano .env          # DB_PASSWORD 값을 새 비밀번호로 수정
   chmod 600 .env
   docker compose -f docker-compose.gcp.yml --env-file .env up -d --force-recreate api
   docker logs --tail 30 tripmate-gcp-api
   ```
3. **DataGrip** 데이터 소스의 Password도 동일하게 갱신 후 `Test Connection` 확인
