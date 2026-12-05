# syntax=docker/dockerfile:1

ARG NODE_VERSION=26.14

FROM node:${NODE_VERSION}-slim AS base
WORKDIR /app
# Node.js 26 no longer ships Corepack. The version comes from packageManager.
COPY package.json ./
RUN npm install --global "$(node -p "require('./package.json').packageManager")"

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store
COPY . .
RUN pnpm build

FROM base AS prod-deps
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
# Lifecycle scripts are skipped: "prepare" runs husky, a dev dependency
RUN --mount=type=cache,id=pnpm,target=/pnpm-store \
    pnpm install --frozen-lockfile --prod --ignore-scripts --store-dir /pnpm-store

FROM base
ENV NODE_ENV=production
# The CodeEditor writes persistentState.json in the working directory
RUN chown node:node /app
# API files (src/**/*.api.ts) are loaded from sources at runtime through tsx
COPY --chown=node:node . .
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "server/server.ts"]
