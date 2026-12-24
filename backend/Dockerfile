FROM node:22-slim AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
COPY shared/package.json shared/package.json
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN npm ci --workspace=@sproutscout/shared --workspace=@sproutscout/backend || npm install --workspace=@sproutscout/shared --workspace=@sproutscout/backend

COPY tsconfig.base.json ./
COPY shared/ shared/
COPY backend/ backend/

RUN npm run build --workspace=@sproutscout/shared
RUN npm run prisma:generate --workspace=@sproutscout/backend
RUN npm run build --workspace=@sproutscout/backend

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/backend/package.json ./backend/package.json
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/prisma ./backend/prisma

RUN mkdir -p /data/uploads

EXPOSE 3000

CMD ["sh", "-c", "npx --workspace=@sproutscout/backend prisma migrate deploy && node backend/dist/main.js"]
