# Multi-stage Dockerfile for HesabYar Admin (Vite React + Express)
# Optimized for Back4app Containers. Lockfile is bun.lock; production starts with Node.

# -----------------------------------------------------------------------------
# Stage 1: Install dependencies and compile frontend + bundled Express server
# -----------------------------------------------------------------------------
FROM oven/bun:1-alpine AS builder

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .

# Same-origin API: leave VITE_API_BASE_URL empty so the SPA calls this Express server.
ENV VITE_API_BASE_URL=
RUN bun run build

# -----------------------------------------------------------------------------
# Stage 2: Production Node dependencies only
# -----------------------------------------------------------------------------
FROM oven/bun:1-alpine AS deps

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# -----------------------------------------------------------------------------
# Stage 3: Lean Node.js runtime
# -----------------------------------------------------------------------------
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.js ./server.js
COPY package.json ./

# Official Node image provides an unprivileged `node` user
USER node

# Back4app injects PORT dynamically; 3000 is the default fallback
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
