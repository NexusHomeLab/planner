# The result is plain JavaScript, the same for every processor, so it's built once on the builder's own.
FROM --platform=$BUILDPLATFORM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && mkdir /data

FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e
LABEL org.opencontainers.image.source=https://github.com/NexusHomeLab/planner
LABEL org.opencontainers.image.licenses=MIT
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/planner.db
WORKDIR /app
# The commands for people and backups run from src.
COPY package.json ./
COPY src ./src
COPY --from=build /app/build ./build
# The MCP package needs this one, and SvelteKit never includes it in the build.
COPY --from=build /app/node_modules/@opentelemetry ./node_modules/@opentelemetry
COPY --from=build --chown=node:node /data /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=1s \
	CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "build"]
