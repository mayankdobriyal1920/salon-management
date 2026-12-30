# SalonStudio backend — Node.js + Express + PostgreSQL
FROM node:20-alpine

WORKDIR /app

# Install production dependencies first (better layer caching)
COPY package*.json ./
RUN npm ci --omit=dev

# Copy application source (node_modules / .env excluded via .dockerignore)
COPY . .

# Run as the non-root user provided by the image
USER node

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000

EXPOSE 4000

# Default command. docker-compose overrides this to run migrations first.
CMD ["node", "index.js"]