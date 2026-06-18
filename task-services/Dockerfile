FROM node:22-alpine

WORKDIR /app/task-services

COPY package*.json ./

RUN npm install

COPY . .

EXPOSE 3002

CMD ["node", "index.js"]
