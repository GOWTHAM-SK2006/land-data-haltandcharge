# =============================================================================
# Stage 1: Build Express.js backend (TypeScript -> dist/)
# =============================================================================
FROM node:22-slim AS backend-builder
WORKDIR /app/backend

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --include=dev

COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build && npm prune --omit=dev

# =============================================================================
# Stage 2: Build Next.js frontend (App Router -> .next/)
# =============================================================================
FROM node:22-slim AS frontend-builder
WORKDIR /app/frontend

ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_API_URL=/api

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=dev

COPY frontend/next.config.mjs frontend/tsconfig.json frontend/postcss.config.mjs frontend/tailwind.config.ts ./
COPY frontend/app ./app
COPY frontend/components ./components
COPY frontend/lib ./lib
COPY frontend/public ./public
RUN npm run build && npm prune --omit=dev

# =============================================================================
# Stage 3: Single-service production runtime (Next.js + Express on one port)
# =============================================================================
FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOST=0.0.0.0
ENV PORT=3000

COPY --chown=node:node package.json ./

COPY --chown=node:node backend/package.json ./backend/package.json
COPY --chown=node:node backend/assets ./backend/assets
COPY --chown=node:node --from=backend-builder /app/backend/node_modules ./backend/node_modules
COPY --chown=node:node --from=backend-builder /app/backend/dist ./backend/dist

COPY --chown=node:node frontend/package.json frontend/next.config.mjs ./frontend/
COPY --chown=node:node --from=frontend-builder /app/frontend/node_modules ./frontend/node_modules
COPY --chown=node:node --from=frontend-builder /app/frontend/.next ./frontend/.next
COPY --chown=node:node --from=frontend-builder /app/frontend/public ./frontend/public

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "backend/dist/server.js"]
