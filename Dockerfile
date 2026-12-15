# Etapa 1: Compilar frontend React + Vite
FROM node:22-bookworm-slim AS client-builder
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Etapa 2: Instalar solo dependencias de producción del servidor (omite Electron)
FROM node:22-bookworm AS server-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Etapa 3: Imagen final liviana para producción en Railway
FROM node:22-bookworm-slim AS production
WORKDIR /app

ENV NODE_ENV=production

COPY package.json ./
COPY --from=server-deps /app/node_modules ./node_modules
COPY server/ ./server/
COPY --from=client-builder /app/client/dist ./client/dist

# Directorio de datos por defecto (si montás un Railway Volume en /data, se usa automáticamente)
RUN mkdir -p /app/data/uploads/blueprints /app/data/uploads/photos /app/data/uploads/receipts

EXPOSE 3001

CMD ["node", "server/index.js"]
