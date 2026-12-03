FROM node:24-alpine3.24@sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53 AS frontend
RUN apk upgrade --no-cache && apk add --no-cache openssl ca-certificates
WORKDIR /app/front
COPY front/package.json front/package-lock.json front/.npmrc ./
RUN npm ci --no-audit --no-fund
COPY front/ ./
RUN npm run build && node scripts/compress-assets.cjs

FROM node:24-alpine3.24@sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53 AS runtime
ARG REVISION_SHA
RUN apk upgrade --no-cache && apk add --no-cache openssl ca-certificates
LABEL org.opencontainers.image.revision=$REVISION_SHA
ENV NODE_ENV=production PORT=3000
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY backend/scripts/prepare-ocr-data.cjs ./scripts/prepare-ocr-data.cjs
RUN node scripts/prepare-ocr-data.cjs
ENV OCR_LANGUAGES=eng+kor+jpn OCR_LANG_PATH=/app/backend/ocr-data
RUN rm -rf /usr/local/lib/node_modules /opt/yarn-* /root/.npm \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/corepack
COPY backend/app.js ./
COPY backend/bin/ ./bin/
COPY backend/routes/ ./routes/
COPY backend/lib/ ./lib/
COPY backend/data/pokewallet-source-names.json ./data/pokewallet-source-names.json
COPY backend/scripts/ ./scripts/
COPY backend/sql/ ./sql/
COPY scripts/market/pokewallet-collect.cjs scripts/market/pokewallet-ingest-demand.cjs /app/scripts/market/
COPY --from=frontend /app/front/dist /app/front/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "bin/www"]
