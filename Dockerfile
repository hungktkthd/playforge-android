FROM node:22-alpine
WORKDIR /workspace

COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev

COPY app/package*.json ./app/
RUN cd app && npm ci

COPY app ./app
RUN cd app && npm run build

COPY server ./server

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

CMD ["node", "server/src/index.js"]
