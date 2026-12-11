FROM node:22.16-bookworm-slim

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

RUN npx prisma generate --schema=prisma/schema.prisma \
    && npx prisma db push --schema=prisma/schema.prisma --skip-generate \
    && npm run build

RUN mkdir -p /data \
    && mv prisma/dev.db /data/dev.db \
    && ln -s /data/dev.db prisma/dev.db \
    && chown -R node:node /data /app/.next

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0

EXPOSE 3000

USER node

CMD ["npm", "run", "start"]
