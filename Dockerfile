# Stage 1: Build React Frontend (native build platform)
FROM --platform=$BUILDPLATFORM node:22-alpine AS frontend-builder
WORKDIR /app
COPY shared ./shared
COPY frontend/package*.json ./frontend/
RUN npm --prefix frontend install --no-audit --no-fund
COPY frontend ./frontend
RUN npm --prefix frontend run build

# Stage 2: Build TypeScript Backend (native build platform)
FROM --platform=$BUILDPLATFORM node:22-alpine AS backend-builder
WORKDIR /app
COPY shared ./shared
COPY backend/package*.json ./backend/
RUN npm --prefix backend install --no-audit --no-fund
COPY backend ./backend
RUN npm --prefix backend run build

# Stage 3: Production Runtime (Single lightweight container)
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV CHARTARR_PORT=8787
ENV CHARTARR_DATA_DIR=/app/data
ENV HOST_CONFIGS_DIR=/host-configs

COPY shared ./shared
COPY backend/package*.json ./backend/
RUN npm --prefix backend install --omit=dev --no-audit --no-fund --ignore-scripts
COPY --from=backend-builder /app/backend/dist ./backend/dist
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

RUN mkdir -p /app/data
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8787/api/health || exit 1

CMD ["node", "backend/dist/backend/src/index.js"]
