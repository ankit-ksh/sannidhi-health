# Build the Expo web app, then serve it with Caddy (which also proxies /api to the API).
# Build context: repository root.
FROM node:24-slim AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/app/package.json apps/app/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile --filter app...
COPY packages packages
COPY apps/app apps/app
RUN pnpm --filter app exec expo export --platform web --output-dir dist

FROM caddy:2-alpine
COPY apps/app/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/app/dist /srv
EXPOSE 80
