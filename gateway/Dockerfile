FROM node:22-alpine

WORKDIR /app/gateway

COPY package*.json ./

RUN npm install

COPY . .

EXPOSE 3000

CMD ["node", "index.js"]
