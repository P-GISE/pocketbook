# 의존성·보안 분류 (2026-11-03)

GitHub의 열린 PR·검사·Dependabot API와 실제 잠금 파일/Dockerfile을 읽기 전용으로 대조했다. 설치·잠금 갱신·병합·취약점 악용 검증은 하지 않았다. 이 목록은 조사 시점이며 향후 경고 수는 달라질 수 있다.

## 경고의 위치와 운영 경계

열린 경고48개(critical5/high15/medium20/low8) 중47개와 critical/high20개 전부가 `tools/node/package-lock.json`에 있다. 나머지medium1개는 backend 개발 전용 minimatch10.2.6이다. 현재 Dockerfile은 front 빌드 산출물과 backend production 의존성만 포함하며 tools/node를 운영 이미지로 복사하지 않는다. 따라서 경고48개를 운영 앱의 동일한 노출48개로 해석하지 않는다. 도구가 실행되는 환경의 위험까지 없다는 뜻도 아니다.

## PR별 남은 검증

| PR | 변경 | 처리 방향 |
| --- | --- | --- |
| [12](https://github.com/P-GISE/pocketbook/pull/12) | backend debug2→4 | 좁은 후보지만 백엔드 요청·로그 회귀와 정확한 런타임 이미지 검사 후 별도 통합 |
| [28](https://github.com/P-GISE/pocketbook/pull/28) | axios/core-js/Vue/ONNX 묶음 | ONNX1.23.2→1.31.1이 포함되어 WASM 로딩·실제 촬영 검증 없이 호환 패치로 일괄 처리하지 않음 |
| [15](https://github.com/P-GISE/pocketbook/pull/15) | Actions4종v7 | 러너·아티팩트·기존 배포 증명 흐름을 별도 검증 |
| [11](https://github.com/P-GISE/pocketbook/pull/11) | Express5 | 라우트·오류 처리·히스토리 경로·취소 검증 |
| [13](https://github.com/P-GISE/pocketbook/pull/13) | Vue Router5 | 직접 진입/새로고침·이동 취소·상태 보존 검증 |
| [27](https://github.com/P-GISE/pocketbook/pull/27) | Node26 | sharp/OCR·빌드·보안 게이트·운영 컨테이너 호환 검증 |

6개 모두 운영 브랜치 대상이고 조사 시 head의 verify/security scan은 성공했다. 하지만 어느 PR도 경고가 집중된 tools/node를 수정하지 않는다. CI 성공만으로 기존 운영 분기와의 병합·실기기 호환을 완료 처리하지 않는다.

## tools/node 별도 후속

next16.3.5→16.4.1, dompurify3.4.8/3.4.16→3.4.17, seroval1.5.6→1.6.10 패치 기준을 확인했다. omniroute/monaco-editor/solid-js의 고정·제약을 먼저 조사해야 하므로 강제 override를 넣지 않았다. undici8.12.2/follow-redirects1.16.2/decode-uri-component0.5.1/body-parser2.4.0/zod4.6.6 등 나머지 high도 사용 도구와 상위 호환 확인이 남는다. 사용자 로컬 설정·도구 설치를 변경하지 않는 범위에서 이번에는 분류까지만 완료했다.

근거: [저장소 경고](https://github.com/P-GISE/pocketbook/security/dependabot), [Next 경고24](https://github.com/P-GISE/pocketbook/security/dependabot/24), [DOMPurify 경고23](https://github.com/P-GISE/pocketbook/security/dependabot/23), [seroval 경고7](https://github.com/P-GISE/pocketbook/security/dependabot/7), `Dockerfile` 및 세 잠금 파일. 보안 경고 접근은 저장소 권한이 필요할 수 있다.
