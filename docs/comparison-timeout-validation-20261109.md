# 자동 이미지 비교 시간 초과 · CHK-051

문서 상태: 확인한 표본 범위 완료 · 기준일: 2026-11-09 한국 시간. TASK-039의1차 배포 후 Aside에서 문제가 남아2차 보완을 실제 배포했다. 한일영 표본3장의 등록·저장·재로그인, 소유 시험 계정 정리·다른 자료 보존과 최종 사후 백업 실제 복원을 확인했다. 자동 보정 실패·실휴대폰 정확도까지 완료한 것은 아니다.

## 범위와 최초 재현

FR-001/002/003/010/011·FLOW-001/002·UI-002의 기존 사진 비교 경로를 보완한다. 기존 운영 `a84d5b5e/cf57cdb1`의 Aside 합성 표본에서 모델 manifest와 두 weight 요청이 HTTP200으로 완료된 뒤 후보 이미지를 순차적으로 내려받다가 공통15초 제한에 도달했다. 모델 준비뿐 아니라 이미지 다운로드·비교에도 같은 시간 초과 문구가 사용됐다. 영어 Pineco 원천 이미지에서도 추가 비교 시간이 초과되어 서버 이미지·윤곽 후보로 대체됐다.

## 1차 수정·배포와 남은 실패

[PR #88](https://github.com/P-GISE/pocketbook/pull/88)은 공용 rankImages의 후보를 최대3개 동시에 처리하도록 바꿨다. baseline a84에 새 회귀를 적용하면24개 중23통과/1실패이며 시작한 요청 수 actual1/expected3으로 재현됐다. 첫 전체 GREEN은 runner의 `legacy-catalog-keys.json` fixture mount 누락으로181개 중1실패했고, 별도 green2에서181/181을 통과했다.

[PR CI42611464201](https://github.com/P-GISE/pocketbook/actions/runs/42611464201) 성공과 독립 PREDEPLOY 검토·실제 백업 복원을 거쳐 `dc84700a3d355d7dbd71b75c1912ec8af97e61dc`/`sha256:189c4a679ca49bfd1f6b4c2a55c7dea9250519f465ded5ec2ce6db3c8f5d74ed`를 **21:02:43 한국 시간**에 배포했다. 출처는 `reviewed-server-image`, `run_id:null`이며 CI 참고값은 서버 이미지 출처로 사용하지 않았다. 성공한1차 one-shot 단계는 보존한다.

배포 전20:55:24의 실제 백업 복원은 fullRestoreHashMatched·임시 schema 정리를 통과했다. 백업은 `catalog-20261109T115515571748845Z.sql.gz`, SHA256 `9b08c71204c1761c8298e7feaac91ef608239286a9136671707bf9fe86777186`이다. 이 배포·복원 성공을 사용자 흐름 완료로 집계하지 않는다.

| 1차 배포 후 실제 Aside | 관측 결과 | 판단 |
|---|---|---|
| 새 문서의 합성 사진 비교 |19.285초 후 준비 시간 초과. POST4.207초 뒤 TensorFlow 청크가17.079초 동안270,459바이트를 전송해 기존 준비/비교 통합15초를 넘김 | 후보 다운로드에 도달하기 전 초기 로딩에서도 실패 |
| 영어 Pineco sv05-002 |21.304초 후 추가 비교 시간 초과·서버 후보 대체. 서버32개 후보 중 정답 visual0.967059/edge0.946430/ocr0.33 | 이미 강한 서버 근거가 있어도 선택적 신경망과 여러 후보를 기다림 |

`v1-resource-history.json`은 같은 문서의 Resource Timing 기록을 보존한 것이다. 기록 시점의 준비 완료 상태를 최초 실패 순간의 상태로 오인하지 않으며 브라우저의 추정 연결 정보를 강제 네트워크 제한 설정이라고 주장하지 않는다.1차 배포는 성공했지만 시간 초과 해결은 미완료로 판정했다.

## 2차 보완

[PR #89](https://github.com/P-GISE/pocketbook/pull/89)를 `feature/cardbook@bddcdac6c175c38e52dc32ee979aeebcbe4c0432`에 통합했다. head `dee5053020de2f6274e2244340f5192541cfc083`의 [CI42616020480](https://github.com/P-GISE/pocketbook/actions/runs/42616020480)은 security/scan·verify 모두 성공했다. 운영 이미지와 최종 사용자 흐름 검증은 별도다.

- `cardCatalog.matchCatalog()`는 기존의 유한 이미지 점수0.9~1·윤곽0.75~1을 만족한 서버 후보를 선택적 신경망 전에 표시한다. `visual+edges`·직접 확인 경고·`needsReview:true`를 유지하며 점수 완화나 자동 정답 확정은 하지 않는다.
- `rankImages()`는 TensorFlow·MobileNet 준비를 최대45초로 제한한 뒤 새15초 비교 제한을 시작한다. 최대3개 동시 처리는 유지한다. 사진 테두리 보정의 기존15초 제한은 별도다.
- 비교가 일부 완료된 뒤 시간 초과라면 실제 추론을 끝낸 유한 점수 후보만 `comparisonIncomplete`와 함께 반환한다. 카탈로그 및 직접 웹 검색 호출자는 비교 장수/전체 후보 수와 미완료 경고를 표시한다. 완료0개·일반 오류는 실패를 유지하고 취소·오래된 요청은 후보를 적용하지 않는다.
- 모델·기하·인식 임계값, API·백엔드·DB 스키마는 변경하지 않았다. API 원천 전체를 재적재하지 않으며 기존 개인 저장·필요 이미지 캐시를 사용한다.

## 기존 서버 회귀

| 2차 실행 | 실제 결과 |
|---|---|
| 이전 구현 + 새 핵심 회귀 |30개 중26통과/4실패. 서버 강한 후보 우선·준비/비교 분리·완료 후보 보존의 실패 재현 |
| 이전 구현 + 직접 웹 경고 회귀 |17개 중16통과/1실패. 부분 비교 경고 누락 재현 |
| 전체 GREEN |188/188 통과·exit0 |
| 소규모 코드 정리 뒤 새 green2 |188/188 통과·exit0. 취소·늦은 decode·0개 완료·부분 결과·경고·자원 정리 포함 |

기존 서버의384MiB·CPU0.5·readonly·network-none 임시 컨테이너에서 `node --test --test-concurrency=1 --test-timeout=30000`으로 실행하고 시험 컨테이너를 정리했다. 최종7파일의 줄바꿈 정규화 SHA를 실행 소스와 Git 양쪽에서 대조했고 CardRegistration.vue의 원래 CRLF bytes도 일치했다. `green2-source-provenance.json`은 이 일치를 기록한다. 로컬 앱 설정·실행으로 얻은 결과가 아니다.

## 실제 Aside 한일영 등록·저장

| 언어 | 공개 원천 표본 | 실제 보정·인식 경로 | 2차 등록·저장 |
|---|---|---|---|
| 한국어 | 나로테 SVAM005/023 | 중립 여백 표본의 네 모서리를 수동 적용한 뒤 OCR 후보,8.238초 | 올바른 ID·언어·번호로 등록,1쪽 포켓2 배치 |
| 일본어 | ロズレイド SV5K002/071 |390px 화면에서 네 모서리를 수동 적용한 뒤 엄격한 서버 이미지·윤곽 후보,10.323초 | 올바른 ID·언어·번호로 등록,1쪽 포켓3 배치 |
| 영어 | Pineco sv05-002/162 | 테두리 미검출 후 이미 직사각형인 원본 유지, 서버 이미지·윤곽 후보8.226초 | 올바른 ID·언어·번호로 등록,1쪽 포켓1 배치 |

시간은 정보 입력 단계 진입부터 최종 인식 안내까지 API 대기를 포함한 관측값이며 업로드부터 저장까지의 전체 시간이나 성능 보장이 아니다. 영어 표본에서는 TensorFlow·MobileNet 신경망 요청이 관찰되지 않아 강한 서버 후보가 선택적 모델 대기를 건너뛰는 경로를 확인했다. 한국어는 일부 원천 검색 실패 및 기존 인식 캐시 확인 경고와 함께 올바른 후보를 반환했다. 이를 모든 원천 조회 성공으로 기록하지 않는다.

세 카드 모두 편집 사진(`imageChoice:scan`)을 선택했고 canonical catalogId·언어·번호가 맞았다. 서버 저장값과 새로고침(revision9), 로그아웃→재로그인(revision11)의 scan/original SHA256·ID·언어·번호가 동일했고1쪽의 세 배치도 유지됐다. 실제 공개 UI 등록과 저장·재로그인 복원을 확인한 범위다.

영어 인식 화면은 원본과 올바른 기준 이미지가 함께 렌더된 것을 확인했다. 일본어 즉시 캡처는 기준 이미지가 아직 로딩 중이므로 그 화면에서 렌더 완료를 주장하지 않는다. 후속 공개 이미지 decode는 영어600×825·한국어868×1212·일본어600×825의3/3 완료를 별도 확인했다.

공개 원천 이미지와 중립 여백 표본이며 실휴대폰 촬영은 아니다. 영어 원본과 한일 여백 표본의 자동 테두리 추출은 실패했고, 한국어·일본어는 수동 모서리 조절로 복구했다. 자동 보정 전체 성공을 주장하지 않으며 이 기하 검출 문제는 **TASK-040(P1)**으로 남긴다. HTTP 사진 캐시도 지우지 않았으므로 완전한 콜드 네트워크 성능 시험은 아니다. 한국어 시세 조회 오류와 영·일 참고값 표시가 관찰됐으나, 이번에 시세의 정확성·갱신 계약까지 검증한 것은 아니다.

### 준비 시간 초과 재현과 부분 비교

새 문서에서 모델이 초기화되지 않은 합성 비카드 표본은24.444초 뒤 `18/32장만 비교했습니다` 경고에 도달했고 기존 준비 시간 초과는 나타나지 않았다. 신뢰할 후보가 없어 등록 버튼은 비활성화됐으며 취소 후 기존3장만 남았다. 실제 비교 완료 후보 수와 미완료 상태를 보존한 비카드 표본이다. 이 결과만으로 부분 비교의 정답 정확도를 입증하지 않으며 긍정 후보 보존·점수·취소 방어는 서버 회귀와 구분한다.

## 2차 배포·보존과 정리

2차 독립 PREDEPLOY 검토 APPROVE/WATCH와 승인 manifest SHA256 `fc71c7da73f76f1873ed63a8a57d6e6427f0efd3c2906908a6fca7dfefc85524`를 거쳐 **21:40:01 한국 시간**에 실제 배포했다. 운영 소스는 `bddcdac6c175c38e52dc32ee979aeebcbe4c0432`, 이미지는 `sha256:114be052551807ccf727db4a44704150a83983dca3e2a416bf766a03951487a1`이다. 출처는 `reviewed-server-image`, `run_id:null`이며 성공 PR CI42616020480은 참고값이다.1·2차 고유 단계와 성공 마커를 보존한다.

21:53:09 한국 시간에 본 작업의 시험 계정1개를 실제 마이페이지 탈퇴 UI에서 비밀번호·정확한 확인 이메일을 제출해 삭제했다. 이후 인증 응답 user=null·본인 로컬 임시 자료 제거를 확인했다.21:53:38 서버 읽기 검사는 소유 계정의 users/sessions/collections가 모두0이고 다른3사용자·3컬렉션의 행/내용 해시가 그대로임을 확인했다. 서버 스크립트가 삭제한 것이 아니다. TASK-038의 실제 탈퇴 성공 UI는 이 소유1계정 범위에서 확인했으며 이메일·비밀번호 변경 성공 UI는 여전히 미검증이다.

21:54:00 사후 읽기 감사에서 실제 source/image 일치·앱 healthy/restarts0/OOMfalse·전용 DB의 추가 OOM0, 기존8개 테이블/68건·계정 권한·다른17컨테이너·cloudflared 보존을 확인했다.

사후 복원 자원 가드가 전용 DB의 사용량541,126,656바이트 때문에 실행을 보류했다. 정확한 Pocketbook MySQL cgroup에만21:59:28에32MiB·swappiness0 회수를1회 실행해506,920,960바이트로 낮췄고 익명 메모리는427,343,872바이트로 동일했다. SQL·전역 drop_caches·다른 cgroup·재시작·설정/상한 변경은 없었으며 pressure/OOM 이벤트도 같았다. 이는 이번 파일 캐시 회수 관측이며 일반적인 안전 보장이 아니다. 사용한 인터페이스는 [Linux cgroup v2 memory.reclaim 문서](https://docs.kernel.org/admin-guide/cgroup-v2.html#memory-interface-files)를 확인했다.

**21:59:47 한국 시간**에 `/bin/bash /etc/pocketbook-catalog/backup.sh --restore-check`가 exit0으로 실제 백업·격리 복원을 통과했다. 백업 `catalog-20261109T125938905343371Z.sql.gz`는31,996,005바이트, SHA256 `058c0f1ea935b72ca4d7e5694992071e67640da9626e601de9349c6404dbbcd4`다. `fullRestoreHashMatched=true`, `temporaryOwnedSchemaRemoved=true`, 같은 DB PID/재시작 횟수·추가 OOM0을 확인했다.

22:01:21 최종 감사에서도 운영 source/image 일치·healthy/restarts0/OOMfalse와 보존 항목을 재확인했다. DB 최종569,470,976바이트·최대594,071,552바이트는640MiB 상한 아래이며 추가 OOM은0이다. 소유 시험 컨테이너·자격증명 사본·복구 마커는 없고 성공 마커는 보존됐다. 사용자3·세션5·컬렉션3과 다른 계정의 내용 해시도 유지됐다.

통합 후 push42616590087은 attempt1에서 외부 검사 도구 다운로드의 HTTP403으로 실패했고, attempt2는 검사·빌드·runtime 검증 후 artifact 업로드의 저장 용량 한도로 실패했다. 이 실패한 push를 배포 출처나 정상 event 배포 성공으로 사용하지 않는다. GitHub 용량 문제는 남아 있다.

## 열린 PR 검토

2026-11-09 최종 재조회에서 아래6개는 열림·`feature/cardbook` 대상이며 `MERGEABLE/CLEAN`, 조회된 마지막 security/scan·verify 검사는 성공이다. 기준 브랜치에 이번 수정이 추가됐으므로 실제 병합 전에는 최신 통합 상태에서 검사를 다시 확인해야 한다. 이번 오류 수정과 별도로 검토했으며 병합하지 않았다.

| 우선 검토 순서 | PR | 남은 확인 |
|---|---|---|
| 1 | [#15 Actions](https://github.com/P-GISE/pocketbook/pull/15) | push 전용 artifact 업로드 경로는 PR 검사로 입증되지 않음 |
| 2 | [#12 debug](https://github.com/P-GISE/pocketbook/pull/12) | 서버 시작·로그 호환성 |
| 3 | [#87 frontend 묶음](https://github.com/P-GISE/pocketbook/pull/87) | ONNX1.23.2→1.31.1의 WASM 복사와 실제 브라우저 인식 |
| 4 | [#27 Node26](https://github.com/P-GISE/pocketbook/pull/27) | Node26에서 전체 백엔드 회귀 |
| 5 | [#13 router5](https://github.com/P-GISE/pocketbook/pull/13) | 로그인 가드·직접 URL·새로고침 |
| 6 | [#11 Express5](https://github.com/P-GISE/pocketbook/pull/11) | 인증·쿼리·오류·정적 파일 공통 처리 |

검사 성공은 실제 배포나 저장소 보안 알림0개의 증거가 아니다. TASK-014의 의존성 업데이트·별도 검증은 남는다.

## 증거와 한계

1차 서버 원문은 `.omo/evidence/comparison-timeout-20261109/`의 회귀·`execution.json`·`backup-restore.json`·`manifest-review.md`에 있다. 같은 폴더의 `aside/`에 `before-timeout.json`, `before-ko-recognition.json`, `before-ja-recognition.json`, `before-en-recognition.json`, `after-v1-cold-synthetic.json`, `after-v1-en-original.json`, `after-v1-en-scores.json`, `v1-resource-history.json`을 보존했다.

2차 원문은 `.omo/evidence/comparison-timeout-followup-20261109/`에 있다. 회귀·소스는 `unit-red.json`, `unit-red-web.json`, `unit-green.json`, `unit-green2.json`, `green2-source-provenance.json`; 배포·감사·정리는 `execution.json`, `post-deploy.json`, `public-ui-cleanup.json`, `final-state.json`; 회수·복원은 `final-db-cache-reclaim.json`, `post-deploy-backup-restore.json`이다. `aside/`에는34파일(실제 PNG11장·JPG표본3장·JSON20개)을 보존했다. 인식·등록은 언어별 `after-v2-*-save.json`, 저장 동일성은 `after-v2-server-persisted.json`, `after-v2-server-after-reload.json`, `after-v2-server-after-relogin.json`, 비카드 표본은 `after-v2-cold-synthetic.json`·`after-v2-partial-state.json`, 기준 이미지 decode는 `after-v2-reference-availability.json`, 실제 탈퇴는 `after-v2-ui-cleanup.json`에 기록했다.

기존 Python으로 `python -X utf8 -B scripts/check-docs.py`를 실행해12문서·375개 로컬 링크·작업 참조·상태/완료 절·AGENTS 진입점 검사를 통과했다. 문서 전용 검사이며 앱 로컬 설정·실행은 하지 않았다. 원문은 `.omo/evidence/comparison-timeout-20261109/docs-check-final.txt`, 검토 기록은 같은 폴더 `guide-plan.md`다.

모델 준비45초와 실제 비교15초를 초과한 경우는 실패 또는 명시된 부분 결과·대체 흐름을 사용한다. 이 제한은 동기 CPU 계산이나 업로드부터 저장까지의 전체 시간 보장이 아니다. 강한 서버 후보도 사용자가 판본을 확인해야 하며, 부분 완료를 전체 후보 비교나 신경망 정답으로 표시하지 않는다. 사진 보정·TASK-013/021/026과 TASK-038의 별도 미완료 범위는 유지한다. GitHub artifact 용량 한도 해제·정상 event 배포는 검토된 직접 서버 이미지 배포와 구분한다.
