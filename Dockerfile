# Build: everything needed to make dist/, none of which ends up in the final image.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
COPY server ./server
# The host's bubbles show the text of the recording script.
COPY scripts/audio/lines.json ./scripts/audio/lines.json
RUN npm run build

# Run: Node and dist/, nothing else. The server bundle needs no node_modules.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json ./
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s CMD wget -qO- http://127.0.0.1:$PORT/healthz || exit 1
# The heap limit leaves room for sockets and Node itself on a 256 MB machine. Started directly, not through npm,
# so the stop signal arrives and players are told to reconnect.
CMD ["node", "--max-old-space-size=160", "dist/server/main.js"]
