# Multi-evidence Recognition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 이름·번호·HP·본문·아이콘 근거와 사진 방향/품질 보정을 종합해 한일영 카드 후보를 찾고 근거와 한계를 표시한다.

**Architecture:** 기존 단일 OCR·descriptor·reference cache를 재사용한다. 빠른 경로 후 제한된 추가 증거와 비교용 변형을 사용하며 DB 저장 형식과 원본은 보존한다.

**Tech Stack:** 기존 Node24/Sharp/Tesseract/OpenCV/Vue, 새 의존성 없음.

**Spec:** [승인된 요청의 설계](2026-11-10-recognition-evidence-design.md).

## Global Constraints

- 기존 서버에서만 앱 테스트·빌드·DB 검증, 로컬 설치/앱 실행·다른 프로젝트 DB 변경 금지.
- 최신 f0ac854 디자인 보존, 전체60초·원천3페이지/24개·이미지128개·직렬 OCR1개·준비2개 유지.
- 원본/개인 사진·기존 계정과 데이터·성공 one-shot 마커 보존, 임계값을 무조건 낮추지 않는다.

## Review Focus

- HP/속성·공통 기술만 맞는 다른 판본은 명확한 번호/세트 충돌을 덮지 못한다.
- 낮은 OCR 신뢰도·원천 누락·첫 참조 캐시·예산 소진은 오확정 대신 제한/직접 확인을 표시한다.
- 반전/회전 후 OCR·색상·윤곽은 같은 버퍼를 사용하고 원본은 바뀌지 않는다.
- 어둠/픽셀/줄무늬 보정이 허위 글자를 만들거나 심한 손상을 자동 확정하지 않는다.
- 취소·늦은 추론·UI 상태 변경은 다른 사진/계정 자료에 적용되지 않는다.

### Task 1: 구조화된 OCR 증거

**Files:** backend/lib/card-ocr.js, backend/lib/ocr-evidence.js 또는 작은 전용 text-evidence 모듈, backend/tests/card-ocr-*.test.cjs 및 새 증거 테스트.

- [x] HP·번호/세트·본문의 신뢰도/누락/공통 문구/취소 RED 회귀를 작성하고 기존 서버에서 실패 확인.
- [x] 기존 기본 읽기를 보존하고 재시도 없는 선택적 상세 읽기와 영역별 신뢰도를 구현.
- [x] 기존 서버에서 관련/전체 회귀 GREEN 확인.

### Task 2: 방향·품질·참조 단서 종합

**Files:** backend/lib/recognition.js, backend/lib/photo-catalog.js, 새 제한된 photo-variants/evidence-cache 모듈, 해당 recognition/photo 테스트.

- [x] 밝기·반전·90/180도·흐림·줄무늬 및 번호 충돌/보조 증거만 일치/캐시 제한/예산 종료 RED 작성·서버 확인.
- [x] 동일 버퍼의 OCR/영상 비교, 상위2개 참조의 bounded 증거 캐시, 충돌 우선·누락 중립 종합과 설명 필드를 연결.
- [x] 원천 전체 저장 없이 캐시128·60초·취소·요청 간 격리 GREEN 확인.

### Task 3: 외곽 및 사용자 안내

**Files:** front/src/lib/cardScan.js, front/src/lib/cardVision.js, front/src/lib/cardCatalog.js, CardRegistration.vue/CatalogView.vue 및 해당 테스트.

- [x] 잘못된 큰 윤곽이 정상 외곽을 가리는 RED 및 손상·미완료·방향 근거 전달 RED 작성·서버 확인.
- [x] 외곽 선택에 기존 검증을 연결하고 근거/보정/직접 확인·재촬영 안내를 기존 UI에 표시.
- [x] 수동 보정·원본·취소 및 한일영 실제 업로드·등록·서버 저장·새로고침 회귀 확인.

### Task 4: 검증·배포·가이드

- [x] 자원 preflight·부정 대조군 포함 언어별 원본/변형 표본·시간/오확정/근거 기록.
- [x] PR CI·기존 서버의 정확 소스/이미지·보안·계정 격리·백업 실제 복원·독립 검토 후 새 고유 단계로 배포.
- [x] Aside 실사이트 검증·소유 자료 정리·기존 자료 보존·사후 최종 복원 완료. [결과 문서](../../recognition-evidence-validation-20261110.md)에서 확인.
- [x] 프로젝트 가이드의 실제 결과·남은 한계·운영 SHA 반영 및 기존 서버 문서 검사 완료. main 미러 통합은 별도 문서 PR로 추적.
