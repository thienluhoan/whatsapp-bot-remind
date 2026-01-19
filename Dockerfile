FROM node:20-alpine

WORKDIR /app

COPY package*.json ./

RUN apk add --no-cache python3 make g++
RUN npm ci --only=production
RUN npm cache clean --force
RUN apk del python3 make g++

COPY index.js join_reminder_data.json test-reminder.js ./

RUN mkdir -p /app/auth_info_baileys

ENV TZ=Asia/Ho_Chi_Minh NODE_ENV=production

CMD ["node", "index.js"]
