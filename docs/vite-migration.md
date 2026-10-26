# Pocketbook Vite migration

This source follows security PR6 at31f02dac2d71d9e3f97856dab00e359cef980578 in a separate branch/worktree. It preserves Vue3.5.42, VueRouter4.6.4, Vuex4.1.0, Vuetify3.13.4 and TensorFlow.js4.22.0. No card feature, API, domain, data format or backend/runtime configuration is added.

## Build contract

Vite8.3.5, @vitejs/plugin-vue6.0.10 and vite-plugin-vuetify2.1.3 replace the unsupported VueCLI/webpack development chain. The Vue plugin precedes Vuetify autoImport. Absolute @ alias and existing scoped CSS imports remain supported. The new root index.html retains the app mount, title/favicon and viewport. The two runtime BASE_URL references use import.meta.env.BASE_URL. Obsolete VueCLI/Babel/public HTML templates are removed and peer checks are restored.

Production output is still front/dist and base/. Existing /, /cards, /cards/reference.png, /vendor/opencv-4.13.0.js and /api paths remain. Dockerfile and backend app code are unchanged. Development keeps port8080 and /api→127.0.0.1:3000; the development listener binds to loopback. The existing OpenCV fixed-hash preparation remains before build and now also before dev startup. Vite targets ES2020 rather than consuming the old Browserslist file. Historical browsers outside this target have not been certified.

Vite's Node requirement is ^20.19 or>=22.12; the project's build image and CI use Node22. Linux CI must confirm the resolved version and fresh install/build. Runtime application behavior continues to depend on the existing Node22 backend image contract.

## Verified before browser QA

- Baseline frontend full npm audit:22 entries (High6/Moderate16), scanner exit1.
- New frontend clean install:143 packages installed/144 audited, full npm audit0. Backend audit0 unchanged.
- Cached Trivy0.76.1 --include-dev-deps:0 in both package locks.
- Production build succeeds with retained lazy TensorFlow/font chunks. The existing large TensorFlow chunk warning remains; thresholds were not raised to hide it.
- Backend9 synthetic regressions pass. They retrieve the real generated module entry, lazy chunks, CSS, sample reference image and exact OpenCV SHA384 bytes over HTTP. They preserve / and/cards routing, JSON API failures, proxy/cap gates and old collection records.
- A legacy single-binder record under the actual pocketbook-v1 key retains card identity, image/memo, binder identity and placement after serialization/reload through the real storage reader. The actual browser UI save/reload and OpenCV initialization are still pending and must be recorded before release.

No production service, DNS, access policy, DB, .github workflow or existing source PR6 is changed by this branch. Local test HTTP servers bind only to127.0.0.1 and hold no production database.

## Required browser QA

Compare the prior VueCLI build and the Vite build at1440x900 and390x844 using synthetic local data. Check Vuetify rendering, scoped layout, root/cards navigation, legacy-card display, UI card/binder save and reload, and horizontal overflow. Upload a synthetic PNG and initialize actual OpenCV through the straighten action; check SRI/network/console errors and cv.Mat. No real camera, private photo, provider search or production data is needed. Browser QA is pending; build/HTTP tests alone do not certify it.

## Rollback

Keep the current reviewed image digest before deployment. If a runtime/browser regression appears, restore that prior image using the existing app-only deployment rollback process. Keep domains, DB, browser storage and localStorage key unchanged; there is no data migration to reverse. Reverting to VueCLI reintroduces its vulnerable development-chain dependencies, so a forward fix is preferable. Neither this PR nor its validation approves merging or performing a production restart; the root task owns review and deployment.
