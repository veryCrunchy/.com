# Build stage: installs everything and builds the Nuxt server bundle.
FROM node:24-slim AS build
WORKDIR /app

# Same pnpm as package.json's packageManager; installed directly instead of via Corepack.
RUN npm install -g pnpm@12.6.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . .

# Read by nuxt.config at build time (image domains, preconnect). Not a secret.
ARG NUXT_PUBLIC_DIRECTUS_URL
ENV NUXT_PUBLIC_DIRECTUS_URL=$NUXT_PUBLIC_DIRECTUS_URL

RUN pnpm build

# Runtime stage: only the self-contained .output bundle, no sources, no build args.
FROM node:24-slim
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=build /app/.output ./.output

EXPOSE 3000
USER node
CMD ["node", ".output/server/index.mjs"]
