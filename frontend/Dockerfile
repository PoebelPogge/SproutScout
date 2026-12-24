FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY shared/package.json shared/package.json
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN npm ci --workspace=@sproutscout/shared --workspace=@sproutscout/frontend || npm install --workspace=@sproutscout/shared --workspace=@sproutscout/frontend

COPY tsconfig.base.json ./
COPY shared/ shared/
COPY frontend/ frontend/

RUN npm run build --workspace=@sproutscout/shared
RUN npm run build --workspace=@sproutscout/frontend

FROM nginx:1.27-alpine AS runner
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/frontend/dist/sproutscout/browser /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
