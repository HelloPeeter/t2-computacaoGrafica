FROM node:22-alpine AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM nginx:alpine
COPY index.html /usr/share/nginx/html/
COPY src /usr/share/nginx/html/src
COPY --from=dependencias /app/node_modules/three /usr/share/nginx/html/node_modules/three
