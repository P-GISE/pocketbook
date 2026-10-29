# Application runtime image checks

The frontend build and final backend use the same pinned Node24 Alpine3.24 image. Both refresh Alpine security packages and install OpenSSL/CA certificates. The final stage removes global npm/npx/yarn/corepack only after installing production dependencies. The application still starts with Node, keeps its non-root user, port and health check, and serves the same frontend/backend paths.

CI preserves the frontend build, backend tests, same-origin HTTP checks and restart smoke. It then scans the exact immutable image ID for OS plus Node libraries, requiring both inventories. High/Critical findings, scanner errors or missing coverage block image export. All severity counts remain visible without suppressing findings or uploading raw scanner/config/runtime logs. Disposable CI containers are still cleaned up on failure.

This repository is private. Confirm remaining included Actions allowance and the existing zero-dollar spending limit before creating a PR or otherwise triggering these jobs. Do not copy private source or images into a public test repository. No paid runner or new paid resource is required by this change.

Actual musl frontend compilation and runtime smoke remain CI requirements; source configuration checks alone do not prove compatibility. The pinned OpenCV asset preparation, dependency locks, application behavior and operating branch remain unchanged. Development-tool work on the default branch is separate.

A reviewed application rollback restores the previous immutable image and its image environment value. It does not remove volumes, application data, DNS, access policies or management Tailscale. The deployer's protected-source guard remains in place.
