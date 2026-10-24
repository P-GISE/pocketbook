FROM node:22-bookworm-slim AS frontend
WORKDIR /app/front
COPY front/package.json front/package-lock.json front/.npmrc ./
RUN npm ci --no-audit --no-fund
COPY front/ ./
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ARG REVISION_SHA
LABEL org.opencontainers.image.revision=$REVISION_SHA
ENV NODE_ENV=production PORT=3000
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY backend/app.js ./
COPY backend/bin/ ./bin/
COPY backend/routes/ ./routes/
COPY backend/lib/ ./lib/
COPY --from=frontend /app/front/dist /app/front/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "bin/www"]
