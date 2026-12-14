# ---- Etapa 1: dependencias y compilación ----
FROM node:20-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm config set fetch-retries 5 && npm config set fetch-retry-maxtimeout 120000 && \
    npm ci --no-audit --no-fund
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ---- Etapa 2: ejecución ----
FROM node:20-alpine
RUN apk add --no-cache openssl wget
ENV NODE_ENV=production PORT=3001
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --chown=node:node package.json ./
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=10 \
  CMD wget -qO- http://127.0.0.1:3001/api/cotizacion/health || exit 1
# Aplica migraciones, siembra datos (idempotente) y arranca
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/infrastructure/prisma/seed.js && node dist/main.js"]
