FROM node:22-alpine AS frontend

WORKDIR /frontend
COPY package*.json /frontend/
RUN npm ci

COPY . /frontend
RUN npm run build

FROM nginx:alpine
COPY --from=frontend /frontend/dist/ /usr/share/nginx/html
EXPOSE 80
