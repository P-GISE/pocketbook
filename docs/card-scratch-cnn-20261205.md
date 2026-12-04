# 자체 GPU 스크래치 분류 학습 — 2026-12-05

## 실제 수행 범위

두 번째 Roboflow 데이터셋의 [전수 감사·CPU 실험](card-second-training-20261204.md)과 **동일한 분할·중복 제외·정답 영역**을 사용했다. 사용자 소유 RTX5060 Laptop에서 처음부터 학습했으며 외부 AI API나 사전학습 가중치를 사용하지 않았다. 운영 감정·시세 모델은 변경하지 않았다.

원본 ZIP은 CC BY4.0 표시의 [Hansraj Kumar / Pokemon Card Defect Detection v5](https://universe.roboflow.com/hansraj-kumar/pokemon-card-defect-detection/dataset/5), SHA256 `af15c69e41d38fea1544fc8b5f86492abee4ee218d447e02d82fa5de6c2eb79b`다. 원저작자 귀속·라이선스·가공 기록은 앞선 감사와 함께 보관한다. 게시자 허가 표시가 개별 사진 권리 전체의 독립 인증은 아니다. 사진·가중치는 공개 저장소에 올리지 않는다.

전수 감사 결과 4,075장 모두 네 파티션의 COCO에 연결된다. 이전의 export1,680장 미라벨 판정은 정정했다. 원본 크기/좌표 불일치0, 중복·상이 라벨578장 제외, 앞뒤면 후보 ID·파일·픽셀·유사 해시를 묶은 분할이다. 실제 사용 이미지 train2,598/validation868/test31; 영역24,649/8,422/252. 테스트는11개 연결 그룹뿐이며 실제 물리 카드 독립성을 보장하지 않는다.

## 사전 설정과 학습

CPU 테스트 결과를 보기 전에 계획에 CNN 설정을 기록했다. 입력64×64RGB, conv16/32/64, 평균 풀링, 단일 logit; weighted BCE, AdamW0.001/weightDecay0.0001, batch64,12epochs, seed1337, threshold0.5다. 학습 영역만 optimizer에 사용하며 양성 가중치도 train에서만 계산한다. validation F1 최고 checkpoint를 선택하고 동률이면 먼저 나온 epoch를 유지한다. 최종 선택·가중치 해시를 저장한 다음 test를 한 번 평가했다.

첫 실행은 최초 역전파에서 CUDA의 deterministic adaptive-average-pool 미지원으로 중단됐다. optimizer step과 validation/test 평가 전에 실패했다. 고정64픽셀 입력의16×16중간 특징에는 kernel4 평균 풀링이 같은4×4출력을 만들므로 이를 사용했다. 재현성을 해제하지 않았으며 실제 CUDA 역전파 회귀의 실패→통과를 확인했다. 이것은 테스트 성능에 따른 모델 조정이 아니다.

선택 epoch10, 학습·검사·ONNX 내보내기 총50.203초. PyTorch2.9.1+cu128,CUDA12.8, 전용 venv 사용. CPU 스레드2, CUDA allocator2GiB 제한; 실제 peak allocated142,987,776바이트/reserved169,869,312바이트. 이 통계는 CUDA 컨텍스트 등 전체 VRAM을 포함하지 않는다. 별도 nvidia-smi 관측은344MiB였다. 기존 도구 환경과 서버 서비스는 바꾸지 않았다.

## 동일 테스트의 결과

| 지표 | CPU RGB 선형 기준선 | 64×64 CNN |
|---|---:|---:|
| TP / FN / FP / TN |15 /80 /12 /145|56 /39 /15 /142|
| 스크래치 정밀도 |55.56%|78.87%|
| 스크래치 재현율 |15.79%|58.95%|
| F1 |0.2459|0.6747|
| 전체 정확도 |63.49%|78.57%|

같은 영역·라벨의 분류 지표는 개선됐다. 이전 첫 데이터셋의3종 분류37.38%재현율과 직접 비교하지 않는다. 박스 모양만의 진단 F1 0.5354보다 높지만, 크롭 모양·인쇄 무늬·촬영 편향을 배제했다는 증거는 아니다. 특히 crease7/11,dent3/3을 스크래치로 오인했고, 일부 종류는 테스트 표본이0이다. 스크래치도95영역 중39개를 놓쳤다.

이는 **제공된 영역에서 scratch와 다른 라벨 부위를 구분하는 연구**다. `perfect corner/edge`는 정상 표면 전체의 음성 정답이 아니다. 사진 전체의 손상 탐지, 건강한 카드 식별, 심각도/PB등급 판정, 가격 보정 결과가 아니다. 매우 작은 원본 영역을 확대해도 실제 흠집 정보가 새로 생기지 않는다. 점수를 보정된 확률이나 감정 신뢰도로 표시하지 않는다.

## 자체 QA CPU 재검증

ONNX opset17로 동일 가중치를 내보냈다. 자체 QA의 별도 CPU 연구 이미지에서 네트워크를 차단하고 CPUExecutionProvider만 지정해 동일한252개 입력을 실제 재검증했다. 모델·입력·정답 파일의 바이트 수와 SHA256을 전수 확인했다. GPU와 혼동행렬이 동일하고 판단 차이0건, 최대 logit 차이0.0000114441(허용0.0001)이었다. 별도 root 재실행도 통과했고 CPU 추론은252영역에0.300초였다. 영역 입력을 이미 준비한 뒤의 모델 추론 시간이며 전체 사진 처리 지연은 아니다. 운영 활성화 근거로 삼지 않는다.

QA 실행 이미지는 `sha256:ba18d52c2adce6c5400c7051713d77fed9b2d3e652986d4fb4d8005a77f627e5`, onnxruntime1.23.2/numpy2.3.5/Pillow12.0.0이다. CPU0.5, RAM768MiB, 네트워크 없음, 읽기 전용·비루트·capabilities 제거·권한 상승 금지로 실행했다. 검증기 `backend/scripts/verify-card-scratch-onnx.py`와 네이티브 CPU 검사22건도 자체 QA에서 통과했다. CI에서는 외부 패키지 없이 실행되는 경계 검사만 자동 실행하고 GPU/ORT 검사는 명시적으로 제외한다.

## 재현·근거

- 학습기: `backend/scripts/train-card-scratch-cnn.py`. 전용 GPU Python으로 `RAW_ROOT BASELINE_ARTIFACT_DIRECTORY NEW_OUTPUT --device cuda` 실행. 일반 앱의 의존성이나 시작 경로에는 연결하지 않는다.
- 전용 환경: 공식 PyTorch index의 torch2.9.1+cu128, numpy2.3.5/Pillow12.0.0/onnx1.19.1. 설치 보고서·공식 문서·라이선스·freeze는 `.omo/operations/card-scratch-gpu-20261205/`에 보관한다.
- `backend/tests/test_card_scratch_cnn.py`: 경로·그룹 누수·이미지 변조·중복 제외·export COCO·미라벨 음성 금지·COCO라벨 변조·실제 fixture학습/ONNX·CUDA backward 검사6건 통과. 소프트웨어 fixture 결과를 실물 성능으로 세지 않는다.
- 실제 산출물: `.omo/operations/card-scratch-gpu-20261205/run-002/`. `best.pt`, `model.onnx`, `selection-before-test.json`, `samples.json`, `run.json`, 테스트 입력·예측·전송 해시. 실패 run001도 별도 보관한다.
- 학습 소스 SHA256: `a132e0d5f5a26ec0544fa4fedf928ecf44f7b4221a41e4b55bc116f56c7a3063`.
- 원본 분할 manifest SHA256: `572db6da95cb7231b58df15d6adc260ccb408b853839829f8205b228bd64de85`.
- 선택 checkpoint SHA256: `eb240aa59cd465f6c4e4cfbfb4f6ed640ca0777b3d83dbf0365ab60cddef16d7`.
- ONNX SHA256: `d7381b68bf3208b4ea428070832f1b9145229843b8c5bd1ebba5dfd5f62b6c67`.

최종 코드 검토에서 이미지 해시 외에 COCO 라벨·박스 해시도 기준 실험에 고정하도록 보강했다. 새 CPU 보고서는 `annotationHashes`를 기록하고 CNN은 이를 먼저 확인한다. 기존 run004는 보고서를 고치지 않고 별도 `annotation-hashes.json`을 사용한다. 원본 ZIP의 네 COCO가 실제 입력과 바이트 단위로 동일하고, 보강된 결합기로 재구성한33,323개 전체 샘플이 기존 CNN `samples.json`과 완전히 같음을 확인했다. 보충 근거 `input-provenance-supplement.json`과 독립 검토 `cnn-source-join-review.json`을 보관한다. 이미 노출된 test를 새 시험으로 세거나 가중치를 재선택하지 않았다. 위 학습 소스 해시는 실제 실행 버전이며, 이후의 입력 검증 보강과 구분한다.

별도 [등급·시세 데이터 조사](card-grade-price-data-20261204.md)에서 독립 PB등급·결제 확인 거래 정답은 확보하지 못했다. 새로 확보한 공개 가격 관찰12건을 검증 실거래로 바꾸지 않았다. `releaseReady=false`, `inferenceReady=false`, `physicalAccuracyValidated=false`, `grade=null`, `pricing=null`을 유지한다. 실제 PB 등급·시세의 완성은 여전히 독립 상태 정답과 연결된 실거래 검증이 필요하다.
