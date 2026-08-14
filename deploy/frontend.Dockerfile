FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY frontend frontend
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build --workspace frontend

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
# Comprueba solo lo que este contenedor es responsable de servir: el shell de
# la SPA desde disco local. No pasa por /api/ a proposito -- si el backend
# cae, ese es su propio healthcheck, y "web" seguiria pudiendo servir la
# aplicacion (el error de red lo veria el navegador, no Nginx).
HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=5 \
  CMD curl -fsS http://127.0.0.1/ -o /dev/null || exit 1
