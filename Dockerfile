# Build stage: install, build, then drop the dev dependencies.
FROM node:22-slim AS build
WORKDIR /app
# better-sqlite3 compiles when no prebuilt binary matches this Node version.
# The build tools stay in this stage and do not reach the final image.
RUN apt-get update \
	&& apt-get install -y --no-install-recommends python3 make g++ \
	&& rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# Run stage
FROM node:22-slim
# fonts and fontconfig: the contact sheet draws text. sqlite3: for backups.
RUN apt-get update \
	&& apt-get install -y --no-install-recommends fonts-dejavu-core fontconfig sqlite3 \
	&& rm -rf /var/lib/apt/lists/* \
	&& mkdir /data && chown node:node /data
WORKDIR /app
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/drizzle ./drizzle
ENV NODE_ENV=production \
	PORT=3000 \
	DATABASE_PATH=/data/fitcheck.db \
	PHOTOS_DIR=/data/photos \
	MIGRATIONS_DIR=/app/drizzle \
	BODY_SIZE_LIMIT=30M
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
	CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# The app applies the database migrations when it starts.
CMD ["node", "build"]
