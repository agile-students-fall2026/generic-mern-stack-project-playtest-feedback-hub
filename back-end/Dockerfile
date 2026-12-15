FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund \
    && npm cache clean --force \
    && install -d -o node -g node /app/uploads
COPY app.js db.js env.js server.js ./
COPY data/ ./data/
COPY models/ ./models/
COPY routes/ ./routes/
USER node
EXPOSE 3000
CMD ["node", "server.js"]
