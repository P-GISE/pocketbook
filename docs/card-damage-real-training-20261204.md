# 실제 카드 이미지 학습·검증 실행 기록

## 확보·권리·원본 감사

사용자가 Roboflow 무료 계정을 직접 생성·로그인하고, 다운로드 단계의 추가 Terms/Privacy 동의도 명시적으로 승인했다. 정상 COCO ZIP 다운로드를 사용했다. 외부 AI 추론·Roboflow 클라우드 모델 학습은 호출하지 않았다.

- 원본: [Card Grader — Group 6 Major Project v5](https://universe.roboflow.com/group-6-major-project/card-grader/dataset/5).
- 수신 ZIP:50,288,116바이트, SHA256 `3088c73835c7e05eec3ed9200fd358e4d5b7b0798624be69058c35e1c8e20c21`.
- 실제 회수:2026-12-04T14:06:42Z. ZIP 내부의2023-02-10 export 표기는 원본 공급자의 과거 생성 시각이며 이번 회수 시각이 아니다.
- README.dataset.txt와 COCO licenses 모두 [CC BY4.0](https://creativecommons.org/licenses/by/4.0/)을 명시한다. 제공자 표기와 별도로 개별 촬영자의 권리 이력은 확인되지 않았다. 이번 사용은 비공개 연구이며 사진이나 가중치를 제품 감정 모델로 공개하지 않는다.
- 귀속: Card Grader — Group 6 Major Project, dataset version5, distributed via Roboflow Universe under CC BY4.0, 원본 URL/라이선스 링크 유지. 아래의 변경을 고지한다.

안내는1510장이지만 실제 ZIP에는1504장이 있다: train1311/valid122/test71. COCO 박스는11421개이며 Corner Wear2939/Edge Wear3870/Scratch3109/Card1503이다. 선언된 별도 상위 분류 Cards는 실제 박스가 없어 연구용 복사본에서 그 선언만 제거했다. 원본 ZIP·COCO는 보존했다.

전체1504장이 실제 JPEG로 디코딩됐다. 바이트 동일 중복·잘못된 박스는0건이지만, `.rf.` 앞 원본 파일명443그룹 중61그룹이 기존 split 양쪽에 있었다. 같은 파일명 원본·증강본이 한 분할에만 가도록 고정 SHA256 그룹 규칙으로 다시 분리했다. 이것은 실제 실물 카드의 독립성을 증명하지 않는다. 같은 카드의 다른 이름 사진·다른 촬영이 남을 수 있다.

첫 실제 실행은 `image_dimensions_mismatch`로 중단됐다. 전수 디코딩 결과 모든 이미지의 실제 너비가 COCO보다2픽셀 작고 높이는 같았다. 원본을 덮어쓰거나 검사기를 느슨하게 하지 않았다. 별도 연구용 복사본에서 COCO 좌표계를 실제 픽셀 크기에 선형 대응하고 박스를 바깥 정수 경계로 반올림했다. 실제 이미지 바이트1504개는 모두 그대로임을 해시로 확인했다. 이것은 **선형 대응 가정**이며 원본의 크롭/좌표 생성 이력이 독립적으로 입증된 것은 아니다. 따라서 이 결과를 제품용 정확도로 간주할 수 없다.

## 자체 서버 학습

기존 CPU 파일럿의 디코딩·전처리·softmax SGD를 재사용하는 `backend/scripts/benchmark-card-damage.cjs`를 추가했다. 원본 파일명 그룹의 split 중복을 거부하며 train만 최적화한다. valid/test는 가중치 학습에 사용하지 않는다. 기존 `train-card-damage-pilot.cjs`의 기본 all-splits-training-only 동작은 바꾸지 않았다.

| 항목 | 실제 실행 |
|---|---|
| 그룹 | train320 / valid69 / test54; 실물 그룹 확인 아님 |
| 이미지 | train1151 / valid204 / test149 |
| 손상 박스 크롭 | train7723 / valid1274 / test921 |
| 알고리즘 | 16×16 RGB,3종 선형 softmax,처음부터 SGD,20epochs,고정seed1337 |
| 최적화 |154460steps,학습 손실1.098612→0.755026 |
| 검증 크롭 |정확도73.47%,macroF1 0.7199,다수 클래스 기준선37.05% |
| 테스트 크롭 |정확도70.47%,macroF1 0.6913,다수 클래스 기준선38.44% |
| 테스트 클래스 재현율 |Scratch37.38%,Corner Wear80.53%,Edge Wear91.53% |
| 시간 |학습·검사71.607초,전체자식실행71.890초 |
| 메모리 |cgroup peak142790656바이트,제한768MiB |
| 격리 |자체 QA CPU0.75,network none,읽기 전용,비루트,capabilities 제거,권한 상승 금지 |
| 가중치 SHA256 |`7fe83ec80eb8b3682c3343e33f7170a4b0a44b8f97951e37f9a191f94f6399b2` |

정답 박스로 잘라준 **손상 크롭의 종류 분류**다. 사진 전체에서 손상을 찾는 탐지기나 정상/손상 이진 분류기, 손상 심각도·PB등급 모델이 아니다. 정답 박스를 입력으로 쓰므로 실제 사용자 사진의 종단간 성능으로 해석하면 안 된다. 제공 라벨·촬영·코너/에지 크롭 모양의 편향도 남아 있다. 스크래치를 많이 놓쳐 현재 성능은 최종 등급 근거로 부적합하다. `physicalAccuracyValidated=false`, `releaseReady=false`, `inferenceReady=false`, `grade=null`, `pricing=null`이다.

## 추가 정상/손상 후보

**후속 전수 감사 정정:** 아래의 `export/` 1,680장 미라벨 판정은 train/valid/test만 읽은 당시의 얕은 감사 결과로 잘못됐다. 실제 ZIP의 `export/_annotations.coco.json`에 1,680장과 8,965개 주석이 별도로 존재한다. 전체 4개 원본 파티션을 검증하는 후속 실험에서 이를 함께 검사한다. 원본 train/valid/test 2,395장만을 전체 라벨 자료로 세면 안 된다. 후속 결과는 `card-second-training-20261204.md`를 참조한다.

추가 정상/손상 후보도 정상 다운로드로 확보했다: [Hansraj Pokemon Card Defect Detection v5](https://universe.roboflow.com/hansraj-kumar/pokemon-card-defect-detection/dataset/5), ZIP176350297바이트,SHA256 `af15c69e41d38fea1544fc8b5f86492abee4ee218d447e02d82fa5de6c2eb79b`. 내부 README는 CC BY4.0이다.전체4075이미지는 train2252/valid93/test50/export1680으로 구성된다. 최초 얕은 감사는 export의 별도 COCO를 놓쳤고, 후속 전수 검사에서 해당1680장에8965개 주석이 연결됨을 확인했다. 라벨11종은 손상 종류와 perfect corner/edge이며 심각도·PB등급이 아니다. 정상 박스는 train2741개지만 제공valid8개/test4개뿐이다. 이 보고서의 첫 데이터셋 학습에는 섞지 않았으며, 별도 후속 실험에서 전체 디코딩·그룹·좌표 감사를 진행한다. 미라벨 이미지를 정상으로 간주하거나 프로젝트명 grade-1을 PB정답으로 바꾸지 않는다. 별도 조인 감사 파일과 ZIP을 보관한다.

## 가격 자료

[CardTrack grading guide](https://cardtrack.com/data/grading-guide)의 정상 공개 CSV 다운로드를 확보했다. 페이지와 CSV에 CC-BY4.0 및 귀속 표시 조건이 있다.5033바이트,102집계행(전체14/시대43/PSA10가격구간45),SHA256 `bc243a1be2815f0a305a2e931250f7820b9127bd2a03b73c7cc3916317cb41a2`. 귀속: CardTrack, Pokémon card grading guide,4December2026,원본 URL.

이 자료는 외부 PSA/CGC/BGS 등급의 상대 가격 집계이며 카드별 원본 거래·결제 증빙·PB등급 정답이 아니다. 비교 연구용으로만 보관하고 PB등급에 비율을 곱하거나 자체 시세의 학습 정답으로 바꾸지 않았다. 현재 PB 판정에 연결된 검증 거래가 없어 실제 PB 가격 보정은 실행할 수 없다. 준비된 `calibrate-card-grading.cjs`의 기능 검사와 실제 거래 보정 완료는 구분한다.

## 검증과 보관

추가 benchmark 회귀는 기존5테스트가 통과하는 상태에서 먼저 실패했고, train만15회 최적화/별도 valid·test/그룹 누수 거부를 확인한 뒤 통과했다. 로컬 전체 관련 실행은28중27통과와 기존 Windows loopback `listen EFAULT`1건이다. 같은 소스를 자체 Linux 컨테이너에서 실행해 **28/28통과,0제외**를 확인했다. Windows 실행을 전체 통과로 부르지 않는다.

서버 `/home/ubuntu/pb-card-real-training-20261204/`에 ZIP,raw-v5,원본 감사,source-group-manifest,source-grouped-v1/v2,geometry-transform,실패run001 및 성공runs/source-grouped-run-002와 runtime-002.json을 보존한다. 로컬 `.omo/operations/card-real-training-20261204/`에 수신 해시·감사·학습 보고서·가중치와 작업 스크립트를 보존한다. 원본 이미지·연구 가중치는 Git에 커밋하지 않는다. 운영 Qwen 관찰 모델과 가격 보류 동작은 바꾸지 않았다.

남은 필수 자료는 정상/손상 음성 예제,독립적인 심각도·PB 기준 판정,실물 카드 ID와 촬영 조건,실제 PB판정에 연결된 결제·환불 확인 거래다. 런타임은 AI로 처리하되,같은 AI가 만든 라벨을 그 AI의 독립 검증 정답으로 쓰지 않는다.
