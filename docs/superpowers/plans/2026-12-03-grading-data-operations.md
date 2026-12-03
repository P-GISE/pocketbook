# Grading Data and Operations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 실제 감정 자료를 안전하게 반입·검수할 도구를 제공하고, 배포된 거래 흐름과 자동배포의 남은 운영 조건을 검증한다.
**Architecture:** 기존 Node 도구와 사진 라이브러리를 사용한 오프라인 검수. 제품 API·DB·손상 모델은 데이터 검증 전 확장하지 않는다. 운영 시험은 고유한 합성 계정만 사용하고 정상 탈퇴 API로 정리한다.
**Tech Stack:** Node.js, 기존 sharp, node:test, PostgreSQL 기반 기존 서비스, SSH/MCP.
**Spec:** `docs/superpowers/specs/2026-12-03-grading-community-design.md`, `docs/grading-dataset-guide-20261203.md`, `docs/self-hosted-grading-readiness-20261203.md`; 사용자의 후속 작업 진행 승인.

## Global Constraints

- 자체 서버 모델만 사용하며 외부 AI로 사진을 보내지 않는다.
- 데이터가 없는 현재 단계에서 자동 등급·임의 할인율·자체 추정가를 생성하지 않는다.
- 양측 완료 확인은 결제·배송 검증이 아니다. 합성 시험 자료는 공식 시세 자료가 아니다.
- 기존 시장 시세·인식·테마·공유·채팅과 운영 마운트·비밀을 보존한다.
- 사진은 명시적인 자료 폴더 안에서 읽으며 경로 이탈·심볼릭 링크와 분할 누수를 거부한다.

## Review Focus

- 같은 실물과 같은 사진이 다른 학습 분할에 들어가는 경우.
- 손상이 보이지 않는 것과 촬영 때문에 관측할 수 없는 것의 혼동.
- 원본 해상도·해시·영역 좌표·사용 권리가 잘못되거나 누락된 경우.
- 운영 시험이 실패했을 때 합성 계정·거래·쿠키가 남는 경우.
- 자동배포 기준선 변경으로 최신 수동 배포 기능이나 시장 데이터 연결이 사라지는 경우.

## Task 1: 감정 데이터 반입 도구

**Owner:** grading_dataset_tools. **Files:** backend/scripts/grading-dataset.cjs, backend/test/grading-dataset.test.js, 기존 수집 기준 문서.

- [ ] 빈 명시 경로에 사진 없는 draft 계약을 생성한다.
- [ ] 실제 사진 SHA/해상도 조회와 읽기 전용 계약 검증을 구현한다.
- [ ] 권리·판정·면별 자료·영역·실물 분할·중복 사진·경로 경계에 대한 실패 사례를 테스트한다.
- [ ] 합성 테스트 파일과 실제 학습 자료가 없다는 사실을 구분해 기록한다.

## Task 2: 자체 시세 자료 계약

**Owner:** root. **Files:** docs/own-price-evidence-contract-20261203.md.

- [ ] 판본/언어/변형/통화, 외부 호가/당사자 확인/검증 거래를 구분한다.
- [ ] 검토자·가격 근거·중복 제거·상태 근거 및 기간별 평가 기준을 명시한다.
- [ ] 검증 전 수치·출시 기준을 확정한 것으로 표현하지 않고 보류 사유를 구체화한다.

## Task 3: 운영 거래 최종 점검

**Owner:** production_trade_qa. **Files:** ignored .omo 운영 증거만.

- [ ] 합성 계정 두 개로 공유→문의→메시지→예약→한쪽 확인→양측 완료→철회를 검증한다.
- [ ] 비로그인 접근 제한과 철회 후 공개 차단, 중복 메시지 등을 확인한다.
- [ ] 정상 탈퇴 및 관련 자료 정리를 검증하고 기존 앱 이미지/상태/재시작 수를 대조한다.

## Task 4: 자동배포 정리

**Owner:** autodeploy_audit 읽기 전용 조사, root 검토·실행.

- [ ] 현재 배포 소스·허용 브랜치·신뢰 파일 해시·실패 원인을 확인한다.
- [ ] 원본 PR 병합과 실제 배포 포함 여부를 구분한다.
- [ ] 기존 보안 검증과 최신 운영 기능을 보존할 수 있는 변경만 수행하고, 범위를 벗어나는 소스 전환은 먼저 구체적으로 기록한다.

## Task 5: 검증·통합

- [ ] CLI 테스트와 실제 빈 자료·실제 이미지 형식의 테스트 fixture를 검증한다.
- [ ] 실행 결과와 남은 실제 사진/판정자/모델/가격 근거의 의존성을 문서화한다.
- [ ] 한 명의 독립 검토자에게 도구·운영 증거를 검토받고 필요한 수정 후 커밋·푸시한다.
