FROM node:22-alpine AS base
WORKDIR /app

COPY package.json ./
COPY apps/web/package.json ./apps/web/
COPY packages ./packages

RUN npm install

COPY apps/web ./apps/web
RUN npm run build --workspace=apps/web

EXPOSE 3000
CMD ["npm", "run", "start", "--workspace=apps/web"]
