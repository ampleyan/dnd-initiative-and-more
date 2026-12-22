# Stage 1: Install all dependencies (cached unless package.json changes)
FROM node:26-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package*.json ./

FROM deps AS prod-deps
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit

# Stage 3: Build frontend (only re-runs when source changes)
FROM deps AS build
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit
COPY . .
RUN npm run build

# Stage 4: Final runtime image
FROM node:26-slim AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl ffmpeg && \
    rm -rf /var/lib/apt/lists/*
RUN case "$(dpkg --print-architecture)" in \
      arm64) yt_dlp=yt-dlp_linux_aarch64 ;; \
      amd64) yt_dlp=yt-dlp_linux ;; \
      *) exit 1 ;; \
    esac && \
    curl -fsSL "https://github.com/yt-dlp/yt-dlp/releases/latest/download/$yt_dlp" -o /usr/local/bin/yt-dlp && \
    chmod a+rx /usr/local/bin/yt-dlp && \
    echo '--js-runtimes nodejs' > /etc/yt-dlp.conf
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/server.ts ./
COPY --from=build /app/package.json ./
COPY --from=build /app/tsconfig.json ./
COPY --from=build /app/db ./db
COPY --from=build /app/routes ./routes
COPY --from=build /app/src/lib/combatantUtils.ts ./src/lib/combatantUtils.ts
COPY --from=build /app/src/lib/fiveToolsEncounters.ts ./src/lib/fiveToolsEncounters.ts
COPY --from=build /app/src/lib/liveEncounterDraft.ts ./src/lib/liveEncounterDraft.ts
COPY --from=build /app/src/lib/playerLog.ts ./src/lib/playerLog.ts
COPY --from=build /app/src/lib/playerViewSettings.ts ./src/lib/playerViewSettings.ts
COPY --from=build /app/scripts/update-monsters.ts ./scripts/update-monsters.ts
COPY --from=build /app/scripts/monster-update-db.ts ./scripts/monster-update-db.ts

EXPOSE 3000
ENV NODE_ENV=production
CMD ["npx", "tsx", "server.ts"]
