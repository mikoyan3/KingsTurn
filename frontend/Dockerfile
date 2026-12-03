# syntax=docker/dockerfile:1
# KingsTurn frontend image.
#   target "dev"     -> Vite dev server with hot reload (compose.yaml)
#   target "runtime" -> static build served by unprivileged nginx (default), which also
#                       reverse-proxies /api to $API_UPSTREAM. Deployed to Azure Container Apps.

ARG NODE_VERSION=26

# ---------- deps ----------
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    --mount=type=secret,id=npmrc,target=/root/.npmrc,required=false \
    npm ci

# ---------- dev ----------
FROM deps AS dev
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev"]

# ---------- build ----------
FROM deps AS build
COPY . .
RUN npm run build

# ---------- runtime ----------
FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
# Default suits docker compose; Azure sets API_UPSTREAM on the container app.
ENV API_UPSTREAM=http://api:8000
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
