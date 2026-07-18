# =============================================================================
# Dockerfile — Steins;Gate: Reading Steiner
# Multi-stage build: deps → builder → runner
# Optimized for Next.js standalone output + Prisma client generation.
# El Psy Kongroo.
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1 — deps
# Install production + dev dependencies (cached layer)
# -----------------------------------------------------------------------------
FROM node:20-slim AS deps

# Install OpenSSL for Prisma (required on slim images)
RUN apt-get update -y && \
    apt-get install -y --no-install-recommends openssl ca-certificates && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package manifests first (better layer caching)
COPY package.json package-lock.json* ./
COPY prisma ./prisma/

# Install all dependencies (including dev — needed for Prisma generate + build)
RUN npm ci --ignore-scripts

# Generate Prisma client
RUN npx prisma generate

# -----------------------------------------------------------------------------
# Stage 2 — builder
# Build the Next.js application
# -----------------------------------------------------------------------------
FROM node:20-slim AS builder

RUN apt-get update -y && \
    apt-get install -y --no-install-recommends openssl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma       ./prisma

# Copy source code
COPY . .

# Build-time environment variables
# These are baked into the Next.js static bundle
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_APP_VERSION
ARG NEXT_PUBLIC_LAB_CODENAME
ARG NEXT_PUBLIC_SOCKET_URL
ARG NEXT_PUBLIC_INITIAL_DIVERGENCE
ARG NEXT_PUBLIC_STEINS_GATE_DIVERGENCE
ARG NEXT_PUBLIC_ATTRACTOR_THRESHOLD
ARG NEXT_PUBLIC_DIVERGENCE_STEP
ARG NEXT_PUBLIC_FEATURE_DMAIL
ARG NEXT_PUBLIC_FEATURE_WORLDLINES
ARG NEXT_PUBLIC_FEATURE_CHAT
ARG NEXT_PUBLIC_FEATURE_MICROWAVE
ARG NEXT_PUBLIC_FEATURE_TERMINAL
ARG NEXT_PUBLIC_FEATURE_TIMELINE
ARG NEXT_PUBLIC_FEATURE_SOUND
ARG NEXT_PUBLIC_FEATURE_CRT_EFFECTS

ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
ENV NEXT_PUBLIC_APP_VERSION=${NEXT_PUBLIC_APP_VERSION}
ENV NEXT_PUBLIC_LAB_CODENAME=${NEXT_PUBLIC_LAB_CODENAME}
ENV NEXT_PUBLIC_SOCKET_URL=${NEXT_PUBLIC_SOCKET_URL}
ENV NEXT_PUBLIC_INITIAL_DIVERGENCE=${NEXT_PUBLIC_INITIAL_DIVERGENCE}
ENV NEXT_PUBLIC_STEINS_GATE_DIVERGENCE=${NEXT_PUBLIC_STEINS_GATE_DIVERGENCE}
ENV NEXT_PUBLIC_ATTRACTOR_THRESHOLD=${NEXT_PUBLIC_ATTRACTOR_THRESHOLD}
ENV NEXT_PUBLIC_DIVERGENCE_STEP=${NEXT_PUBLIC_DIVERGENCE_STEP}
ENV NEXT_PUBLIC_FEATURE_DMAIL=${NEXT_PUBLIC_FEATURE_DMAIL}
ENV NEXT_PUBLIC_FEATURE_WORLDLINES=${NEXT_PUBLIC_FEATURE_WORLDLINES}
ENV NEXT_PUBLIC_FEATURE_CHAT=${NEXT_PUBLIC_FEATURE_CHAT}
ENV NEXT_PUBLIC_FEATURE_MICROWAVE=${NEXT_PUBLIC_FEATURE_MICROWAVE}
ENV NEXT_PUBLIC_FEATURE_TERMINAL=${NEXT_PUBLIC_FEATURE_TERMINAL}
ENV NEXT_PUBLIC_FEATURE_TIMELINE=${NEXT_PUBLIC_FEATURE_TIMELINE}
ENV NEXT_PUBLIC_FEATURE_SOUND=${NEXT_PUBLIC_FEATURE_SOUND}
ENV NEXT_PUBLIC_FEATURE_CRT_EFFECTS=${NEXT_PUBLIC_FEATURE_CRT_EFFECTS}

# Disable Next.js telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1

# Build Next.js (standalone output configured in next.config.ts)
RUN npm run build

# -----------------------------------------------------------------------------
# Stage 3 — runner
# Minimal production image — only standalone output
# -----------------------------------------------------------------------------
FROM node:20-slim AS runner

# Install OpenSSL + curl (healthcheck)
RUN apt-get update -y && \
    apt-get install -y --no-install-recommends openssl ca-certificates curl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Security — run as non-root user
RUN groupadd --system --gid 1001 nodejs && \
    useradd  --system --uid 1001 --gid nodejs nextjs

# Copy only what's needed to run
COPY --from=builder --chown=nextjs:nodejs /app/public            ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone  ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static      ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/prisma            ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma

# Copy Socket.io server entry point
COPY --from=builder --chown=nextjs:nodejs /app/src/server ./src/server

# Runtime environment
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Expose ports
# 3000 — Next.js HTTP
# 3001 — Socket.io WebSocket server
EXPOSE 3000 3001

USER nextjs

# Healthcheck — verify Next.js is responding
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:3000/api/status || exit 1

# Start command
CMD ["node", "server.js"]