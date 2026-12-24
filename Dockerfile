# syntax=docker/dockerfile:1

# --- deps: install node_modules from lockfile ---------------------------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# --- builder: compile the standalone server -----------------------------
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# No env is needed at build time: every config value (Supabase URL/keys, site
# URL) is read at runtime server-side, so this image is generic. Provide the
# values with `docker run -e ...` / an env_file at container start.
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# --- runner: minimal runtime image --------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# Standalone output bundles only the files the server needs.
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

# Runtime-only secrets (SUPABASE_SERVICE_ROLE_KEY) are passed with -e / env_file.
CMD ["node", "server.js"]
