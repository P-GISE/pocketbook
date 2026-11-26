# PR #79 중복 정리와 흰색 바인더 디자인 반영 점검

문서 상태: 앱 중복·남은 설정 보존 확인, PR #79는 재병합 없이 중복 종료한다. 기준은 2026-11-08(한국 시간)의 main `8bfa2f1beddedd94849d69a12346394333b5a940`, 운영/PR #79 head `6e8a0e47285d17a935a7fefeaadd973aec18edef`다. 이번 정리는 운영 재배포나 DB 변경을 포함하지 않는다.

## 비교 방법과 판정

[PR #79](https://github.com/P-GISE/pocketbook/pull/79)는 `feature/cardbook` 전체를 main으로 병합하는 PR이다. 오래된 merge-base 때문에 다수의 커밋·변경이 표시되지만 [PR #83](https://github.com/P-GISE/pocketbook/pull/83)이 최종 운영 앱을 main에 이미 동기화했다. Git 커밋 번호나 PR의 변경 파일 수만으로 미반영을 판단하지 않고 최신 양쪽 tree/blob/mode와 전체 경로 차이를 비교했다.

| 범위 | 확인 결과 |
| --- | --- |
| front 전체 | tree `295c3bbd352d59f7eeb962c41263761121bddd99`, 양쪽 동일 |
| backend 전체 | tree `c5e0ed1528fbe276a78d2ecc183c71bf13240ac7`, 양쪽 동일 |
| 배포·보안 scripts | `scripts/deploy`, `scripts/security` 전체 동일 |
| 실행·빌드 설정 | Dockerfile, Compose, .dockerignore, 루트 환경 예제 동일 |
| 테스트·SQL·의존성/lockfile | 각 front/backend 전체 tree 비교에 포함, 누락 없음 |
| feature에만 있는 새 파일 | 없음 |
| 문서·도구 | main의 최신 가이드·검증 결과·개발 도구와 feature의 과거 기록 차이. main을 과거 내용으로 덮어쓰지 않음 |

앱 구현은 중복이다. 다만 저장소 전체가 바이트 단위로 같다는 뜻은 아니다. main에 빠진 `backend/data/` Git 제외 규칙을 추가하고, 운영 브랜치에서 이미 검증한 `.github/workflows/ci.yml`의 일회용 MySQL·실제 계정 격리 시험·배포 계약 시험 설정을 main에 보존한다. MySQL은 GitHub CI의 loopback 전용 임시 서비스이며 운영 DB 권한·네트워크는 변경하지 않는다. CI 파일은 운영 브랜치와 같은 바이트를 사용하며 `feature/cardbook` 대상 이벤트·권한을 확장하지 않는다. main 전용 `event-contract-only.yml`과 배포·보안 workflow는 보존한다. 나머지 main 전용 ignore 항목·도구·최신 문서도 유지한다.

따라서 #79 전체를 다시 병합하지 않는다. 필요한 앱·설정은 보존하고, 작성자의 과거 문서 원문과 커밋은 feature 브랜치 이력에 남긴 채 중복 PR만 닫는다. 브랜치는 삭제하지 않는다. README의 계정 도입 전 로컬 저장·시세 미연결 설명과 오래된 진행 링크도 현재 가이드로 정정하며 기존 작성자의 수정 희망 원문은 보존한다.

## PR #77·#78 디자인 반영

[PR #77](https://github.com/P-GISE/pocketbook/pull/77)의 작성 커밋 `776fcee`와 main 병합 `3d2c6b8`, [PR #78](https://github.com/P-GISE/pocketbook/pull/78)의 작성 커밋 `1c925bf`와 운영 병합 `d469f1f`를 대조했다. 흰색 surface·중성 북마크·도구 그룹·북마크 편집창·바인더 크기 조정은 현재 양쪽 프런트에 포함된다. 이후 #80/#81의 가로 이동·공통1920px 폭·모바일 서랍 전체폭·44px 페이지 버튼 보완도 같다. 전체 frontend 동일성에 테마·사용자 이미지 보존 로직도 포함된다.

기존 서버를 읽기 전용으로 재확인한 시각은 2026-11-08 23:54:49 한국 시간이다. 실제 앱은 source `6e8a0e47285d17a935a7fefeaadd973aec18edef`, image `sha256:e2a665d31a3725b84fdc74af138a1e5d7322afba012aefdfc2ff7a82dfd5affc`, healthy·재시작0·OOMfalse였다. 공개 HTTPS의 health200과 CSS/JS5개 HTTP200을 확인하고 서버 배포 파일과 크기·SHA256을 대조했다. 흰색 바인더 스타일을 포함한 `/assets/index-BDL_fwWY.css`는613,061바이트, SHA256 `f74096e99c0c03457e930c269ae27d3e62de1305523fd68e95d87692fcc5e712`다.

이번 공개 탭은 로그인 화면이므로 인증된 바인더를 새로 열어 시각 검증했다고 주장하지 않는다. 같은 불변 이미지의 직전 실제 공개 바인더·모바일·대화상자 검증과72개 캡처는 [계정·반응형 최종 결과](account-management-responsive-20261108.md)를 따른다. 현재 이미지·공개 자산의 동일성까지 다시 확인했으므로 #77/#78은 소스에만 남은 미배포 디자인이 아니다. 기존 사용자 테마를 강제로 초기화하지 않는다.

## 검증 기록과 남은 작업

원문은 `.omo/evidence/pr79-cleanup-20261108/`의 `independent-audit.md`, `live-design.json`, `public-design-assets.json`, `content-audit.json`이다. 첫 원격 읽기 스크립트는 별도 PocketbookView CSS chunk를 가정해 assertion이 실패했고, 실제 빌드가 index CSS에 합쳐진 구조임을 확인해 모든 CSS와 진입 JS를 읽도록 정정했다. 첫 CDP 단일 대기는 시간 제한이 났지만 이후 완료 결과와 공개 자산 해시를 별도로 수집해 대조했다. 앱·서버 장애로 집계하지 않는다.

CHK-049는 중복 PR 정리·설정/문서 보존·운영 디자인 자산 대조 범위다. TASK-037 디자인 표본 완료와 TASK-038의 실제 브라우저 이메일·비밀번호 변경/탈퇴 성공 제출 미실행을 유지한다. 실제 휴대폰·터치·전체 인식 정확도·외부 백업은 계속 별도다. 로컬 앱·의존성 설치/실행, 서버 재배포와 어떤 프로젝트의 DB 변경도 하지 않았다.

[프로젝트 가이드](00_문서_가이드.md) · [점검 기록](10_파일_점검_현황.md) · [남은 작업](99_해야할일..md)
