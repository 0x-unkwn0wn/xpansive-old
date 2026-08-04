FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY backend backend
RUN npm run build --workspace backend

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/backend/dist backend/dist
# config.ts resolves the repository root relative to its compiled location.
COPY db backend/db
RUN mkdir -p /app/var/content && chown -R node:node /app/var

USER node
EXPOSE 3001
CMD ["node", "backend/dist/src/api/server.js"]
