FROM node:22-alpine

WORKDIR /app/notification-services

COPY package*.json ./

RUN npm install

COPY . .

EXPOSE 3003

CMD ["node", "index.js"]
