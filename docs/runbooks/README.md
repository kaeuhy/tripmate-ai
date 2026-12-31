# TripMate AI — 운영 · 유지보수 매뉴얼 (Runbooks)

TripMate AI를 GCP 3-티어 환경에 처음부터 구축하고, 안전하게 배포·운영·트러블슈팅할 수 있도록 실제 구축 경험을 바탕으로 정리한 운영 매뉴얼입니다.

> **보안 원칙:** 이 디렉터리는 공개 Git 저장소에 함께 버전 관리됩니다(Docs-as-Code). 실제 공인 IP, 프로젝트 ID, 비밀번호, SSH 개인키, API 키는 절대 기록하지 않고 `<PLACEHOLDER>`로만 표기합니다.

---

## 현재 인프라 토폴로지 요약 (`us-central1`)

```text
[Browser] ── HTTP :80 ──▶ [tripmate-app (e2-small, Swap 2GB)]
                               │  Docker Compose: web(Nginx) · api(NestJS) · agent(Flue)
                               │  VPC 내부 IP (10.128.0.0/20, Egress $0)
                               ▼
                          [tripmate-db (e2-micro, External IP: None)]
                               ▲  PostgreSQL 16 (5432, 내부망 전용)
                               │
[Admin Mac / DataGrip] ── ssh -J (2-hop) ──▶ [tripmate-bastion (e2-micro, Always Free)]

[GitHub Push (main)] ──▶ [GitHub Actions (Verify · GHCR Build)] ──▶ SSH pull & up -d ──▶ [tripmate-app]
```

---

## 매뉴얼 목차

| 문서                                                                      | 대상 상황                                                                       |
| :------------------------------------------------------------------------ | :------------------------------------------------------------------------------ |
| [01. GCP 3-티어 인프라 구축](./01-gcp-infra-setup.md)                     | VM 3대(`bastion`·`db`·`app`) 신규 생성, 과금 함정 방지, PostgreSQL 16·Swap 2GB  |
| [02. SSH 키 격리 · Bastion · DB 접속](./02-ssh-and-db-access.md)          | `ssh -J` 2-hop 접속, 배포 전용 SSH 키 격리, DataGrip 터널링, DB 비밀번호 교체   |
| [03. GitHub Actions · GHCR 배포 & 롤백](./03-cicd-deploy-and-rollback.md) | 자동 배포 파이프라인 구조, GitHub Secrets 세팅, 커밋 SHA 10초 롤백, 디스크 정리 |
| [04. 장애 대응 & 트러블슈팅 치트시트](./04-troubleshooting-runbook.md)    | 컨테이너 다운·OOM·DB 연결·Nginx 502/SSE·SSH·CI 클린 빌드 실패 1분 진단          |
| [05. 비용 통제 & 보안 체크리스트](./05-cost-and-security-checklist.md)    | 월 과금 구조, 크레딧/예산 알림, 정기 보안 점검표                                |

---

## 빠른 운영 명령어 치트시트 (Mac 터미널)

```bash
# 1) App 서버 접속 (개인 SSH 키 또는 배포 키)
ssh <SSH_USER>@<APP_IP>

# 2) Private DB 서버 접속 (Bastion 경유 2-hop — Bastion에 개인키 저장 금지)
ssh -J <SSH_USER>@<BASTION_IP> <SSH_USER>@<DB_PRIVATE_IP>

# 3) 로컬 포트로 Private DB 터널링 (로컬 5432 -> Bastion -> DB 5432)
ssh -N -L 5432:<DB_PRIVATE_IP>:5432 <SSH_USER>@<BASTION_IP>
```
