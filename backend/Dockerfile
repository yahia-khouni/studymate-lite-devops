FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# Install only production dependencies (layer cached until package*.json changes)
COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

# Run as the non-root "node" user
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:5000/api/info >/dev/null || exit 1
CMD ["node", "src/server.js"]
