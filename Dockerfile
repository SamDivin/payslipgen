FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm run typecheck && mkdir -p .local-data && chown -R node:node .local-data
ENV PORT=4016
EXPOSE 4016
USER node
CMD ["npm","start"]
