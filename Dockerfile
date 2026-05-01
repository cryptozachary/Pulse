FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Vendor self-hosted frontend deps (ethers, Sentry browser) before
# stripping devDependencies. Output goes to public/vendor/.
COPY scripts ./scripts
COPY public ./public
RUN node scripts/vendor-frontend-deps.js
RUN npm prune --omit=dev

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/public ./public
COPY package.json package-lock.json ./
COPY server ./server
EXPOSE 4000
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --quiet --spider http://localhost:4000/health || exit 1
CMD ["node", "server/index.js"]
