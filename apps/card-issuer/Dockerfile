# Multi-stage Dockerfile for Card Issuer Service
# Stage 1: Build
FROM node:20.12.1-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY apps/card-issuer/package*.json ./apps/card-issuer/
COPY packages/shared/package*.json ./packages/shared/

# Install dependencies
RUN npm ci --workspaces --if-present

# Copy source code
COPY tsconfig.base.json ./
COPY apps/card-issuer/ ./apps/card-issuer/
COPY packages/shared/ ./packages/shared/

# Build shared package first
RUN npm run build -w packages/shared

# Build card-issuer
RUN npm run build -w apps/card-issuer

# Stage 2: Production
FROM node:20.12.1-alpine

# Install wget for healthcheck
RUN apk add --no-cache wget

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY apps/card-issuer/package*.json ./apps/card-issuer/
COPY packages/shared/package*.json ./packages/shared/

# Install production dependencies only
RUN npm ci --workspaces --if-present --only=production

# Copy built artifacts from builder
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/card-issuer/dist ./apps/card-issuer/dist

# Change ownership to non-root user
RUN chown -R nodejs:nodejs /app

# Switch to non-root user
USER nodejs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --spider -q http://localhost:3000/health || exit 1

# Start the service
CMD ["node", "apps/card-issuer/dist/server.js"]
