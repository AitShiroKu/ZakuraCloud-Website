# Multi-stage build for ZakuraCloud
FROM node:20-alpine AS builder

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies (use npm ci if package-lock.json exists, otherwise npm install)
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# Copy source files
COPY . .

# Build TypeScript (optional - can also run with ts-node)
RUN npm run build || true

# Production stage
FROM node:20-alpine

# Install all dependencies (including devDependencies for ts-node type definitions)
# and ts-node for runtime
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi && \
    npm install -g ts-node typescript

# Copy built files and source (for ts-node)
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/*.ts ./
COPY --from=builder /app/utils ./utils
COPY --from=builder /app/public ./public
COPY --from=builder /app/config.ts ./
COPY --from=builder /app/tsconfig.json ./

# Create directories for data and logs
RUN mkdir -p /app/data /app/logs

# Expose ports
EXPOSE 3022 3023

# Set environment variables
ENV NODE_ENV=production
ENV SERVER_MODE=ALL

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3022', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})" || exit 1

# Start the application
CMD ["npx", "ts-node", "app.ts"]

