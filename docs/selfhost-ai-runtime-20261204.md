# 자체 서버 시각 모델 실행 검증 (2026-12-04)

## 500M 후보: 실행 성공, 품질 기준 미달

QA 서버에서 공식 Apache-2.0 SmolVLM-500M-Instruct GGUF 가중치 2개를 내려받아 파일 크기와 SHA256을 검증했다. 외부 AI API를 호출하지 않고 CPU llama.cpp에서 실행했다. 평가용 이미지는 스크립트가 만든 240×336 PNG이며, 실제 카드 손상 평가나 학습 데이터가 아니다.

| 시나리오 | 시간 | JSON 형식 | 관찰 품질 |
|---|---:|---|---|
| 합성 이미지 1장 | 22.374초 | 통과 | 설명이 `0`으로 출력되어 부적합 |
| 합성 이미지 4장 | 44.765초 | 통과 | 설명이 `front`/`back`뿐이며 불확실성을 설명하지 못해 부적합 |

두 요청 모두 손상을 0으로 출력했다. 이것은 정확도 증거가 아니며 이 후보를 등급 판정 모델로 승인하지 않는다. 500M 실행 컨테이너는 비교 증거를 저장한 뒤 중지·제거했다. 가중치는 재현을 위해 남겼다.

실행 중 cgroup 최고 메모리는 1,165,606,912바이트였다. 3GiB 메모리, 1.5 CPU 제한; 읽기 전용 파일시스템·모델; 비루트 UID1000; capabilities 전부 제거; 권한 상승 방지; loopback `127.0.0.1:48080`만 게시했다. 기존 9개 컨테이너의 ID·이미지·시작 시각·재시작 수가 그대로임을 확인했다. 기존 `qa-market-c-combined`의 unhealthy 상태는 작업 이전부터 존재했다.

## 재현과 증거

작업 스크립트: `.omo/operations/selfhost-ai-20261204/{prepare,benchmark,verify}.py`.
실제 실행 명령: QA에서 `python3 /home/ubuntu/pb-selfhost-ai-prepare-20261204.py`, `python3 /home/ubuntu/pb-selfhost-ai-20261204/benchmark.py`, `python3 /home/ubuntu/pb-selfhost-ai-20261204/verify.py`.

증거: `.omo/evidence/selfhost-ai-runtime-20261204/`의 `weights.json`, `runtime-image.json`, `create-command.json`, `benchmark-{1,4}-request.json`, `benchmark-{1,4}-result.json`, `verification.json`. 명령별 입력·응답·처리 시간과 바이너리 관찰 결과를 보존한다.

모델 revision: `72e986006ef53e37cdd3f6d4241c90b0f01df376`.
텍스트 가중치 SHA256: `9d4612de6a42214499e301494a3ecc2be0abdd9de44e663bda63f1152fad1bf4`.
projector SHA256: `4b2fca922e549e9b9608f4ba56f93565dd5220e935ba5570a2a864a0fcc988a6`.
llama.cpp b12973 이미지: `ghcr.io/ggml-org/llama.cpp@sha256:1fbc0cbb5e9b5cf96e5ff47b61ff0667909b9ccb3e3379b940697ed0b9a93d02`.
QA 모델 디렉터리에 공식 모델 카드, Apache-2.0 LICENSE, 출처 표기를 보관했다. 모델 라이선스는 제3자 카드 이미지 학습 권리를 보장하지 않는다.

## SmolVLM-Instruct 2.2B 후보: 호환성 실패

공식 revision `e75618fdae83145c487f1b4d8115bb02a5b58ecc` Q4_K_M+f16 projector를 해시 확인 후 실행했다. health는 성공했으나 이미지 요청은 HTTP400 `Invalid token`으로 실패했다. [공식 이슈 27190](https://github.com/ggml-org/llama.cpp/issues/27190)의 기존 SmolVLM 이미지 토큰 문제와 일치한다. 이 후보 역시 중지·제거했으며 `smolvlm2b/error-response.json`에 실패를 남겼다.

## SmolVLM2-2.2B-Instruct 비교 검증

공식 `ggml-org/SmolVLM2-2.2B-Instruct-GGUF` revision `1bc3c9f74ceafd4c8d4411cc9cf188bba3798f91` 및 원본 `HuggingFaceTB/SmolVLM2-2.2B-Instruct` revision `be92141c8d0ceb98596a923c308ac2bbb4a7c466`의 API 메타데이터에서 Apache-2.0, 공개·ungated 상태를 확인했다.

| 파일 | 바이트 | SHA256 |
|---|---:|---|
| SmolVLM2-2.2B-Instruct-Q4_K_M.gguf | 1,112,602,656 | `0cf76814555b8665149075b74ab6b5c1d428ea1d3d01c1918c12012e8d7c9f58` |
| mmproj-SmolVLM2-2.2B-Instruct-f16.gguf | 872,303,680 | `db9a3a1648cab1ebc3af4a2b0c8145dd8faebf6f7dd7b16e7dc1842229f14ac4` |

QA `/home/ubuntu/pb-selfhost-ai-20261204/smolvlm2/models`에 보관하며 `pocketbook-grading-ai`가 읽기 전용 마운트한다. 메모리 제한 3.5GiB, CPU 제한 1.5코어. 나머지 격리 옵션과 고정 llama.cpp 이미지 버전은 앞과 같다. 호스트 게시 주소는 `127.0.0.1:48080`; QA 앱 검증을 위해 `pb-ai-grading-qa-20261204` 내부 네트워크에 같은 이름의 alias로 연결했다. 외부 AI 서비스는 사용하지 않는다.

공개 앱에서 이미 제공하는 [Charizard 기준 이미지](https://pocketbook.pigs0516.com/api/cards/catalog/remote/tcgdex%3Aen%3Apl4-1/image)를 최대384px JPEG로 줄여 추론했다. 이 이미지는 저작권 학습 허가나 실제 손상 정답이 있는 자료가 아니며, 이번 사용은 이미 제공되는 공개 이미지의 추론 연결 시험에 한정했다.

| 시나리오 | 호출 | 관찰 및 판정 | 증거 |
|---|---|---|---|
| 공식 가중치 검증·서비스 시작 | `python3 /home/ubuntu/pb-selfhost-ai-prepare-smolvlm2-20261204.py` | 두 해시·크기 일치, 실행 성공 | `smolvlm2/weights.json`, `create-command.json`, `runtime-image.json` |
| 공개 카드 1장 자유 설명 | `python3 .../smolvlm2/freeform-smolvlm2.py` | 59.062초, Charizard 식별; 근거 없는 부가 주장도 포함 | `smolvlm2/freeform-{request,result}.json` |
| 흰색 이미지 1장 자유 설명 | `python3 .../smolvlm2/blank-freeform.py` | 41.636초, 흰색을 trading card라고 잘못 설명: 비카드 판별 실패 | `smolvlm2/blank-freeform-{request,result}.json` |
| 흰색 이미지, 중립 질문·캐시 비활성 | `python3 .../smolvlm2/blank-neutral.py` | 40.992초, cached_tokens=0, 사람 얼굴이라고 잘못 설명: 질문 유도·기존 캐시 없이도 환각 | `smolvlm2/blank-neutral-{request,result}.json` |
| 기존 서비스·격리 검증 | `python3 .../smolvlm2/verify-smolvlm2.py` | 원래 9개 컨테이너 ID·이미지·시작 시각·재시작 수 불변, 앱 및 모델 health ok | `smolvlm2/verification.json` |

**이 모델은 사진 설명을 생성할 수 있지만 비카드 판별과 손상 판정의 신뢰성을 통과하지 못했다.** 형식 검증이나 빈 이미지 차단만으로 일반적인 환각 문제가 해결되지는 않는다. 확정 등급·실제 거래 승인·확정 시세의 자동 근거로 사용하면 안 된다. 실제 손상 정답 데이터가 없으므로 정확도 검증 또는 학습 완료를 주장하지 않는다. QA 담당자의 4장 앱 요청은 자유 JSON 프롬프트에서 181.269초 후 실패했고, JSON Schema를 적용한 요청은 205.698초 후 analyzed로 전이했다. 이는 연결·응답 형식 증거이며 손상 정확도 증거가 아니다. 후속 Qwen 검증을 위해 Smol 컨테이너는 중지·제거하고 가중치와 실행 recipe를 보존했다.

## Qwen3-VL-2B-Instruct 검증

공식 GGUF revision `ea6a11058182570be6436b9a2e4ee7f7b49f908d`, 원본 revision `89644892e4d85e24eaac8bacfd4f463576704203`을 고정했다. 공식 메타데이터의 Apache-2.0 및 공개·ungated 상태를 증거 폴더 `qwen3vl/`에 보관했다. 텍스트 Q8_0는 1,834,427,296바이트, SHA256 `b7802e29f71a9e5b5e3f83f613df898a2204342dcea71a231ea501d481813c39`; projector Q8_0는 445,053,056바이트, SHA256 `69066c8f279ec85ff48ab4059f6ebba0d2932ca57667f2bbdac7d9805bca9e7b`이다.

같은 고정 llama.cpp 이미지·격리 옵션으로 context2048, CPU1.5, 메모리3.5GiB를 사용한다. 다운로드·검증·실행 스크립트는 `prepare-qwen3vl.py`, 중립적인 물리 상태 질문은 `freeform-qwen3vl.py`, 상태 검증은 `verify-qwen3vl.py`다. 가중치 경로는 `/home/ubuntu/pb-selfhost-ai-20261204/qwen3vl/models`다.

현재 실행 모델은 Qwen3-VL-2B-Instruct이며 `/models/Qwen3-VL-2B-Instruct-Q8_0.gguf`가 모델 ID다. 버전은 위 GGUF revision, 앱에 기록할 가중치 SHA256은 위 텍스트 모델 해시다. 컨테이너 이름·loopback 포트·QA 내부 alias는 이전과 동일하다. 모델 원본 README, Apache 라이선스, 출처 표기를 모델 폴더에 보관한다.

| 시나리오 | 호출 | 바이너리 관찰 및 한계 | 증거 (`.omo/evidence/selfhost-ai-runtime-20261204/qwen3vl/`) |
|---|---|---|---|
| 다운로드·검증·실행 | `python3 /home/ubuntu/pb-selfhost-ai-prepare-qwen3vl-20261204.py` | 두 가중치의 크기·SHA256 일치 후 정상 실행 | `weights.json`, `create-command.json`, `runtime-image.json` |
| 공개 이미지 1장, 중립 물리 상태 질문 | `python3 /home/ubuntu/pb-selfhost-ai-20261204/qwen3vl/freeform-qwen3vl.py` | 43.881초, HTTP 성공·정상 종료, 80토큰; Charizard 그림을 식별하고 눈에 띄는 물리 손상은 없다고 설명 | `freeform-request.json`, `freeform-result.json` |
| 격리·기존 서비스 보존 | `python3 /home/ubuntu/pb-selfhost-ai-20261204/qwen3vl/verify-qwen3vl.py` | 모델·원래 앱 health ok, 원래 9개 컨테이너 ID·이미지·시작 시각·재시작 수 불변, OOM false, 1장 시험 후 cgroup peak 1,432,227,840바이트 | `verification.json`, `runtime.log` |

공개 카탈로그 이미지에는 실제 손상 정답이 없으므로 이 결과는 정확도나 등급 검증이 아니다. Qwen도 **실험적 사진 관찰** 용도로만 선택했다. 사진 4장 앱 연동 및 물리 상태 근거가 부족한 응답의 점수 억제는 별도 QA 담당자가 검증하고 그 증거를 보관한다. 4장 요청의 시간·최고 메모리는 이 1장 측정값으로 대체하지 않는다. 최종 등급·확정 시세·거래 진위를 승인하는 모델로 검증한 것은 아니다.
