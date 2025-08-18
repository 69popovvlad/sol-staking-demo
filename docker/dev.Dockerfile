# =======================================
# Anchor Builder Stage (Ubuntu-based)
# =======================================
FROM ubuntu:22.04 AS anchor-builder

ARG DEBIAN_FRONTEND=noninteractive
ARG SOLANA_VERSION="v2.1.20"
ARG ANCHOR_VERSION="v0.31.1"

ENV HOME="/root"
ENV PATH="${HOME}/.cargo/bin:${PATH}"
ENV PATH="${HOME}/.local/share/solana/install/active_release/bin:${PATH}"

# Install system dependencies
RUN apt-get update && apt-get install -y \
    build-essential \
    git \
    curl \
    wget \
    pkg-config \
    libssl-dev \
    libudev-dev \
    && rm -rf /var/lib/apt/lists/*

# Install Rust
RUN curl "https://sh.rustup.rs" -sfo rustup.sh && \
    sh rustup.sh -y && \
    rustup component add rustfmt clippy

# Install Solana CLI
RUN sh -c "$(curl -sSfL https://release.anza.xyz/${SOLANA_VERSION}/install)"

# Install Anchor CLI
RUN cargo install --git https://github.com/coral-xyz/anchor --tag ${ANCHOR_VERSION} anchor-cli --locked

WORKDIR /workspace

# Copy chain package and build
COPY packages/chain ./packages/chain
RUN rm -rf packages/chain/local-ledger

WORKDIR /workspace/packages/chain
RUN anchor build

# =======================================
# Node.js Builder Stage
# =======================================
FROM node:22-alpine AS node-builder

RUN apk add --no-cache python3 make g++ libusb-dev eudev-dev

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

WORKDIR /app

# Copy workspace configuration
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/db/package.json ./packages/db/
COPY packages/chain/package.json ./packages/chain/
COPY packages/web/package.json ./packages/web/

# Install dependencies
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

# Build db package
COPY packages/db/src ./packages/db/src
COPY packages/db/drizzle.config.ts ./packages/db/
COPY packages/db/tsconfig.json ./packages/db/
COPY packages/db/drizzle ./packages/db/drizzle
RUN cd packages/db && pnpm build

# Copy chain source and Anchor build artifacts
COPY packages/chain/src ./packages/chain/src
COPY packages/chain/tsconfig.json ./packages/chain/
COPY --from=anchor-builder /workspace/packages/chain/target/idl ./packages/chain/target/idl
COPY --from=anchor-builder /workspace/packages/chain/target/types ./packages/chain/target/types
COPY --from=anchor-builder /workspace/packages/chain/target/deploy ./packages/chain/target/deploy

# Build chain TypeScript package
RUN cd packages/chain && pnpm build

# Copy and build web package
COPY packages/web ./packages/web
RUN rm -rf packages/web/local-ledger

ARG POSTGRES_URL
ENV POSTGRES_URL=${POSTGRES_URL}
ARG NEXT_PUBLIC_ANCHOR_PROVIDER_URL
ENV NEXT_PUBLIC_ANCHOR_PROVIDER_URL=${NEXT_PUBLIC_ANCHOR_PROVIDER_URL}
ARG NEXT_PUBLIC_ENABLE_ADMIN
ENV NEXT_PUBLIC_ENABLE_ADMIN=${NEXT_PUBLIC_ENABLE_ADMIN}
ARG NEXT_PUBLIC_API_BASE
ENV NEXT_PUBLIC_API_BASE=${NEXT_PUBLIC_API_BASE}
RUN cd packages/web && pnpm build

# =======================================
# DB Migrations Stage
# =======================================
FROM node:22-alpine AS migrations

WORKDIR /app

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

RUN pnpm install drizzle-orm postgres

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001
USER nextjs

COPY --from=node-builder --chown=nextjs:nodejs /app/packages/db/dist ./dist
COPY --from=node-builder --chown=nextjs:nodejs /app/packages/db/drizzle ./drizzle

CMD ["node", "dist/migrate.js"]

# =======================================
# Production Stage
# =======================================
FROM node:22-alpine AS production

WORKDIR /app

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001
USER nextjs

# Copy entire standalone directory structure
COPY --from=node-builder --chown=nextjs:nodejs /app/packages/web/.next/standalone ./

# Copy static files and public
COPY --from=node-builder --chown=nextjs:nodejs /app/packages/web/.next/static ./packages/web/.next/static
COPY --from=node-builder --chown=nextjs:nodejs /app/packages/web/public ./packages/web/public

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "./packages/web/server.js"]