# Pocketbook resource and script boundaries

The public /api/cards routes have process-local limits: 300 requests/minute globally, 60/minute per client, at most4096 client counters, and at most4 concurrent upstream operations. Excess work returns429 with Retry-After; there is no unbounded waiting queue. Health/static routes are outside the limiter. Counters reset on process restart and are not shared across replicas; introduce shared state before scaling.

Search HTML is bounded to2MiB and images to3MiB while reading the stream, not after buffering the complete response. Declared oversized bodies are rejected early. Both fetches reject redirects, use timeouts (search15s/image10s), abort on disconnected clients, cancel unread bodies and release concurrency on every exit. Existing Bing-only image-host/path validation remains. These limits bound the application work; they do not claim that external providers or the shared server can never fail.

## Proxy identity

POCKETBOOK_TRUSTED_PROXY_ADDRESSES defaults to empty. Socket peers are used directly. Only a configured exact immediate peer may supply one numeric CF-Connecting-IP; raw XFF is ignored and Express trust proxy is not enabled. Metadata currently shows gateway172.24.0.1 and localhost127.0.0.1:3505→3000. Actual TCP peer observation is still unconfirmed. Before enabling that exact gateway, confirm the socket peer and that only the local Cloudflare connector reaches this origin with provider-overwritten headers. No production env, DNS, access or DB change is made here. In the default configuration the shared gateway intentionally shares the client budget.

## Pinned executable assets

OpenCV's previous4.x URL redirects to4.13.0. The official release response lacks CORS headers, so attaching cross-origin SRI directly would break loading. The frontend build instead downloads the fixed4.13.0 artifact, caps it at12MiB/30s, verifies its SHA384 from src/lib/vision-assets.json, and serves the verified bytes locally at /vendor/opencv-4.13.0.js. The generated JS is ignored by Git; its approved pin and downloader are tracked. Changed bytes fail the build until explicitly reviewed. The OpenCV4.13.0 Apache license is included under public/vendor.

The browser applies SRI and anonymous crossorigin before appending either script. MobileNet remains fixed at2.1.1 on the existing CORS-enabled CDN and now has SHA384 verification. An existing unverified matching script is rejected. Card images and existing localStorage data are not migrated or uploaded by this change. Real camera/vision accuracy and external model-provider availability remain outside the synthetic checks.

## Dependency scope and remaining work

The backend moves within Express4/Morgan1 and passes npm audit including development dependencies with0 findings. Frontend compatible lock fixes remove its Critical findings; npm audit --omit=dev is0. Its full latest VueCLI5.0.9 development chain still reports22 npm audit entries (High6/Moderate16), including node-forge with no published fix and legacy PostCSS/parser/dev-server/serializer packages. Trivy's cached DB with --include-dev-deps reports High5/Medium12/Low1 in the frontend lock; counts use different advisory/parent-package semantics and must not be added. The ordinary runtime-lock scan is0 for both locks. Do not report full-development scanning as0.

A separately reviewed VueCLI/build-chain migration is needed to remove the unsupported development paths. The production image contains the compiled frontend and backend dependencies, not VueCLI or its development server. Keep development servers private and CI credentials absent from untrusted PR jobs. This does not prove all residual issues are harmless.

## Verification and rollout

Actual HTTP route regressions first reproduced oversized-body cancellation failure and unbounded fifth concurrent request (RED2); the patched tests pass. The suite also checks exact proxy identity, independent clients, global budget reset, pinned script attributes, existing localStorage persistence, route behavior and the served OpenCV artifact digest. External search, Discord, real users and provider accounts are not exercised.

Run npm ci/build in front, then npm ci/test in backend. Existing Linux deployment CI must pass before release. Roll back to the prior verified app image if needed; DB and browser collection formats do not change. Old-image rollback restores the previous resource/script/dependency risks. No new paid resource or service restart is performed by this source change.
