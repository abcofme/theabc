# Сборка фронтенда
FROM node:22-alpine AS build-stage
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN sha256sum -c telegram-web-app.sha256 && npm run build
RUN npx --no-install vite build dasha && gzip -9c dasha/dist/toys.glb > dasha/dist/toys.glb.gz

# Раздаёт Caddy (конфиг монтируется из deploy/Caddyfile)
FROM caddy:2-alpine
COPY --from=build-stage /app/dist /srv
COPY --from=build-stage /app/dasha/dist /dasha
