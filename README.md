# 🏦 Sistema de Emisión de Tarjetas IO

> Sistema event-driven de emisión de tarjetas bancarias para IO, neobanco digital en Perú.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20-green.svg)](https://nodejs.org/)
[![Kafka](https://img.shields.io/badge/Kafka-4.0.2-black.svg)](https://kafka.apache.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-blue.svg)](https://docs.docker.com/compose/)

---

## 📋 Tabla de Contenidos

1. [Descripción General](#-descripción-general)
2. [Arquitectura](#-arquitectura)
3. [Regla de Negocio](#-regla-de-negocio)
4. [Estructura del Proyecto](#-estructura-del-proyecto)
5. [Tecnologías](#-tecnologías)
6. [Prerequisitos](#-prerequisitos)
7. [Instalación y Ejecución](#-instalación-y-ejecución)
8. [Uso de la API](#-uso-de-la-api)
9. [Observabilidad](#-observabilidad)
10. [Testing](#-testing)
11. [Load Testing](#-load-testing)
12. [Troubleshooting](#-troubleshooting)
13. [Decisiones de Arquitectura](#-decisiones-de-arquitectura)
14. [Trade-offs y Mejoras Futuras](#-trade-offs-y-mejoras-futuras)

---

## 🎯 Descripción General

Sistema de emisión de tarjetas basado en arquitectura orientada a eventos (Event-Driven Architecture) que permite a clientes de IO solicitar tarjetas de crédito/débito con procesamiento asíncrono, retry automático y manejo robusto de errores.

### Características Principales

✅ **Event-Driven**: Desacoplamiento total mediante Kafka  
✅ **Idempotencia**: Prevención de duplicados en toda la cadena  
✅ **Retry Inteligente**: Exponential backoff (1s, 2s, 4s)  
✅ **Dead Letter Queue**: Manejo de fallos permanentes  
✅ **Observabilidad**: Prometheus + Grafana + Structured Logging  
✅ **Type-Safe**: TypeScript strict mode end-to-end  
✅ **Production-Ready**: Docker, health checks, graceful shutdown  
✅ **Load Tested**: Scripts k6 para smoke, load y stress testing  

---

## 🏗️ Arquitectura

### Componentes

```
┌─────────────┐      ┌─────────────┐      ┌──────────────┐
│   Cliente   │──────│card-issuer  │──────│  PostgreSQL  │
│             │ HTTP │  (Fastify)  │      │              │
└─────────────┘      └──────┬──────┘      └──────────────┘
                            │
                            │ Kafka: io.card.requested.v1
                            ▼
                     ┌─────────────┐
                     │    Kafka    │
                     │   Cluster   │
                     └──────┬──────┘
                            │
                            │ Consumer
                            ▼
                    ┌───────────────┐     ┌──────────────┐
                    │card-processor │─────│  PostgreSQL  │
                    │  (Consumer)   │     │              │
                    └───────┬───────┘     └──────────────┘
                            │
         ┌──────────────────┼──────────────────┐
         │                  │                  │
         ▼                  ▼                  ▼
  io.cards.issued.v1  io.card.requested   Prometheus
                       .v1.dlq              Metrics
```

### Flujo de Procesamiento

#### 1️⃣ Happy Path - Emisión Exitosa

```mermaid
sequenceDiagram
    participant C as Cliente
    participant I as card-issuer
    participant K as Kafka
    participant P as card-processor
    participant DB as PostgreSQL

    C->>I: POST /cards/issue
    I->>I: Validar payload
    I->>DB: INSERT card_request (PENDING)
    I->>K: Publish io.card.requested.v1
    I-->>C: 202 {requestId, status: PENDING}
    
    K->>P: Consume event
    P->>P: Simulate processing (200-500ms)
    P->>DB: INSERT issued_card
    P->>DB: UPDATE card_request (ISSUED)
    P->>K: Publish io.cards.issued.v1
```

#### 2️⃣ Retry Then Success

```mermaid
sequenceDiagram
    participant K as Kafka
    participant P as card-processor
    
    K->>P: Consume event
    P->>P: Attempt 1 - FAIL
    P->>P: Wait 1s (exponential backoff)
    P->>P: Attempt 2 - FAIL
    P->>P: Wait 2s
    P->>P: Attempt 3 - SUCCESS ✓
    P->>K: Publish io.cards.issued.v1
```

#### 3️⃣ Retries Exhausted → DLQ

```mermaid
sequenceDiagram
    participant K as Kafka
    participant P as card-processor
    participant DB as PostgreSQL
    
    K->>P: Consume event
    P->>P: Attempt 1 - FAIL
    P->>P: Wait 1s
    P->>P: Attempt 2 - FAIL
    P->>P: Wait 2s
    P->>P: Attempt 3 - FAIL
    P->>DB: UPDATE card_request (FAILED)
    P->>K: Publish io.card.requested.v1.dlq
    Note over P,K: DLQ incluye: reason, attempts, originalPayload
```

#### 4️⃣ Duplicate Customer Rejected

```mermaid
sequenceDiagram
    participant C as Cliente
    participant I as card-issuer
    participant DB as PostgreSQL
    
    C->>I: POST /cards/issue (Cliente A)
    I->>DB: Check uniqueness
    DB-->>I: Cliente A ya existe
    I-->>C: 409 Conflict
    Note over C,I: No se publica evento, no se procesa
```

---

## 📊 Regla de Negocio

### Un Cliente = Una Tarjeta

**Enforcement en múltiples capas**:

1. **Aplicación (card-issuer)**:
   ```typescript
   const exists = await repository.existsByCustomer(documentType, documentNumber);
   if (exists) throw new DuplicateCustomerError();
   ```

2. **Base de Datos (PostgreSQL)**:
   ```sql
   CONSTRAINT unique_customer_card 
   UNIQUE (document_type, document_number)
   ```

3. **Manejo de Violación**:
   ```typescript
   catch (err) {
     if (err.code === '23505') { // Unique violation
       return 409 Conflict
     }
   }
   ```

**Resultado**: HTTP 409 Conflict con mensaje claro

---

## 📁 Estructura del Proyecto

```
io-v2/
├── apps/
│   ├── card-issuer/           # REST API (Fastify)
│   │   ├── src/
│   │   │   ├── application/   # Use cases
│   │   │   ├── domain/        # Repository interfaces
│   │   │   ├── infrastructure/# DB, Kafka, Metrics
│   │   │   ├── presentation/  # Routes, Plugins
│   │   │   └── server.ts
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   └── card-processor/        # Kafka Consumer
│       ├── src/
│       │   ├── application/   # Use cases
│       │   ├── domain/        # Repository interfaces
│       │   ├── infrastructure/# Consumer, Producer, DB
│       │   ├── presentation/  # Health server
│       │   └── server.ts
│       ├── Dockerfile
│       └── package.json
│
├── packages/
│   └── shared/                # Código compartido
│       ├── src/
│       │   ├── contracts/     # Events, DTOs
│       │   ├── validation/    # Zod schemas
│       │   ├── builders/      # Event builders
│       │   ├── errors/        # Error types
│       │   └── utils/         # Logger, ID generators
│       └── package.json
│
├── migrations/                # SQL migrations
│   ├── 001_create_card_requests.sql
│   └── 002_create_issued_cards.sql
│
├── observability/             # Monitoring configs
│   ├── grafana/
│   │   ├── dashboards/        # io-cards-system.json
│   │   └── provisioning/
│   └── prometheus/
│       └── prometheus.yml
│
├── load-testing/              # k6 scripts
│   ├── scenarios/
│   │   ├── smoke.js           # 10 VUs, 1 min
│   │   ├── load.js            # 100 VUs, 5 min
│   │   └── stress.js          # 500 VUs, 5 min
│   └── utils/
│       └── payload-generator.js
│
├── docker-compose.yml         # Stack completo
├── package.json               # Monorepo root
├── tsconfig.base.json
├── jest.config.js
├── ARCHITECTURE.md            # Documentación técnica detallada
└── README.md                  # Este archivo
```

---

## 🛠️ Tecnologías

### Core Stack

| Tecnología | Versión | Propósito |
|-----------|---------|-----------|
| **Node.js** | 20.12.1 | Runtime |
| **TypeScript** | 5.4.3 | Lenguaje (strict mode) |
| **Fastify** | 4.26.2 | HTTP framework |
| **KafkaJS** | 2.2.4 | Kafka client |
| **PostgreSQL** | 16.2 | Base de datos |
| **Kafka** | 4.0.2 | Message broker |
| **Prometheus** | 2.51.1 | Métricas |
| **Grafana** | 10.4.1 | Visualización |
| **Pino** | 9.0.0 | Logging |
| **Zod** | 3.22.4 | Validation |
| **Jest** | 29.7.0 | Testing |
| **k6** | latest | Load testing |

### Arquitectura & Patterns

- **Clean Architecture**: Separación domain/application/infrastructure/presentation
- **Domain-Driven Design**: Repository pattern, Use cases
- **Event-Driven Architecture**: CloudEvents-inspired envelope
- **CQRS**: Separación Command (issuer) / Query (processor)

---

## ✅ Prerequisitos

### Software Requerido

```bash
# Node.js >= 20
node --version  # v20.12.1

# npm >= 10
npm --version   # 10.5.0

# Docker & Docker Compose
docker --version          # Docker version 24.0+
docker-compose --version  # Docker Compose version 2.20+

# k6 (para load testing)
k6 version  # k6 v0.49+
```

### Instalación de Prerequisitos

#### macOS
```bash
brew install node@20
brew install docker
brew install k6
```

#### Linux (Ubuntu/Debian)
```bash
# Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Docker
sudo apt-get update
sudo apt-get install docker.io docker-compose

# k6
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg \
  --keyserver hkp://keyserver.ubuntu.com:80 \
  --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | \
  sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6
```

#### Windows
```bash
# Con Chocolatey
choco install nodejs-lts
choco install docker-desktop
choco install k6
```

---

## 🚀 Instalación y Ejecución

### Opción 1: Docker Compose (Recomendado)

```bash
# 1. Clonar repositorio
cd io-v2

# 2. Configurar variables de entorno
cp .env.example .env
# Editar .env si necesitas cambiar configuraciones

# 3. Construir e iniciar stack completo
docker-compose up -d

# 4. Verificar que todos los servicios estén healthy
docker-compose ps

# 5. Ver logs en tiempo real
docker-compose logs -f card-issuer card-processor

# Los servicios estarán disponibles en:
# - card-issuer:    http://localhost:3000
# - card-processor: http://localhost:3001 (solo health)
# - Grafana:        http://localhost:3002 (admin/admin)
# - Prometheus:     http://localhost:9090
```

### Opción 2: Desarrollo Local

```bash
# 1. Instalar dependencias
npm install

# 2. Build packages
npm run build

# 3. Iniciar solo infraestructura en Docker
docker-compose up -d postgres kafka prometheus grafana

# 4. Esperar a que servicios estén ready (~30s)
sleep 30

# 5. Ejecutar migraciones
npm run migrate

# 6. Iniciar servicios en desarrollo (en terminales separadas)
# Terminal 1
npm run dev:issuer

# Terminal 2
npm run dev:processor
```

### Scripts Disponibles

```bash
# Build
npm run build              # Build todos los packages
npm run build -w packages/shared
npm run build -w apps/card-issuer
npm run build -w apps/card-processor

# Desarrollo
npm run dev:issuer         # card-issuer con hot reload
npm run dev:processor      # card-processor con hot reload

# Testing
npm test                   # Todos los tests
npm run test:unit          # Solo unit tests
npm run test:integration   # Solo integration tests
npm run test:e2e           # End-to-end tests
npm run test:coverage      # Con coverage report

# Load Testing
npm run test:smoke         # Smoke test (10 VUs, 1min)
cd load-testing && k6 run scenarios/load.js    # Load test
cd load-testing && k6 run scenarios/stress.js  # Stress test

# Docker
npm run docker:up          # Iniciar stack
npm run docker:down        # Detener stack
npm run docker:logs        # Ver logs
npm run docker:build       # Rebuild images
npm run docker:restart     # Reiniciar servicios

# Database
npm run migrate            # Ejecutar migraciones

# Lint & Format
npm run lint               # ESLint
npm run format             # Prettier
npm run format:check       # Check formato
```

---

## 📡 Uso de la API

### POST /cards/issue - Solicitar Tarjeta

**Endpoint**: `POST http://localhost:3000/cards/issue`

**Request**:
```bash
curl -X POST http://localhost:3000/cards/issue \
  -H "Content-Type: application/json" \
  -d '{
    "customer": {
      "documentType": "DNI",
      "documentNumber": "12345678",
      "fullName": "Juan Pérez García",
      "age": 30,
      "email": "juan.perez@example.com"
    },
    "product": {
      "type": "VISA",
      "currency": "PEN"
    },
    "forceError": false
  }'
```

**Response Exitosa** (202 Accepted):
```json
{
  "requestId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "PENDING",
  "message": "Card request received and is being processed"
}
```

**Response Duplicada** (409 Conflict):
```json
{
  "statusCode": 409,
  "error": "DUPLICATE_CUSTOMER",
  "message": "Customer already has a card request"
}
```

**Response Validación** (400 Bad Request):
```json
{
  "statusCode": 400,
  "error": "VALIDATION_ERROR",
  "message": "Validation failed: customer.age: Age must be at least 18 years old"
}
```

### Validaciones

| Campo | Validación |
|-------|-----------|
| `documentType` | Debe ser `"DNI"` |
| `documentNumber` | 8 dígitos exactos |
| `fullName` | 1-255 caracteres |
| `age` | 18-100 años |
| `email` | Formato válido |
| `type` | Debe ser `"VISA"` |
| `currency` | `"PEN"` o `"USD"` |
| `forceError` | Boolean (default: false) |

### GET /health - Health Check

**Liveness probe** (indica si el proceso está vivo):

```bash
curl http://localhost:3000/health
```

**Response** (200 OK):
```json
{
  "status": "ok"
}
```

### GET /ready - Readiness Check

**Readiness probe** (indica si está listo para recibir tráfico):

```bash
curl http://localhost:3000/ready
```

**Response Ready** (200 OK):
```json
{
  "status": "ready",
  "checks": {
    "postgres": "ok",
    "kafka": "ok"
  }
}
```

**Response Not Ready** (503 Service Unavailable):
```json
{
  "status": "not ready",
  "checks": {
    "postgres": "ok",
    "kafka": "error"
  }
}
```

### GET /metrics - Prometheus Metrics

```bash
curl http://localhost:3000/metrics
```

**Response**: Métricas en formato Prometheus

---

## 📊 Observabilidad

### Métricas Prometheus

#### Card Issuer (port 3000)

```promql
# Request rate
rate(http_requests_total{service="card-issuer"}[1m])

# Response time percentiles
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[1m]))

# Card requests created
rate(card_requests_created_total[1m])

# Duplicate rejections
rate(card_requests_duplicate_total[1m])

# Kafka publish success/failure
rate(kafka_producer_send_total{status="success"}[1m])
```

#### Card Processor (port 3001)

```promql
# Processing attempts by attempt number
rate(card_processing_attempts_total[1m])

# Success vs failure
rate(card_processing_success_total[1m])
rate(card_processing_failure_total[1m])

# Cards issued
rate(cards_issued_total[1m])

# DLQ published
rate(dlq_published_total[1m])

# Retry rate
rate(retry_scheduled_total[1m])

# Consumer lag
kafka_consumer_messages_total
```

### Grafana Dashboard

**Acceder**: http://localhost:3002  
**Credenciales**: admin / admin

**Dashboard**: "IO Cards System - Overview"

**Paneles incluidos**:

1. **Card Issuer - Request Rate**: Requests/sec por método y path
2. **Card Issuer - Response Time**: Percentiles p50, p95, p99
3. **Card Requests Created**: Total último minuto
4. **Duplicate Requests Rejected**: Total último minuto
5. **Cards Issued**: Total último minuto
6. **DLQ Published**: Total último minuto
7. **Processing Attempts Distribution**: Por número de intento
8. **Success vs Failure Rate**: Éxitos vs fallos en tiempo real
9. **Processing Duration**: Percentiles del processor
10. **Consumer Messages by Status**: Por estado (success, failed, duplicate)

### Structured Logging

Todos los servicios usan **Pino** con formato estructurado JSON:

```json
{
  "level": "info",
  "time": 1712599200000,
  "service": "card-issuer",
  "requestId": "abc-123",
  "correlationId": "xyz-789",
  "msg": "Card request created",
  "documentNumber": "12345678",
  "status": "PENDING"
}
```

**Ver logs**:
```bash
# Logs en tiempo real
docker-compose logs -f card-issuer
docker-compose logs -f card-processor

# Filtrar por requestId
docker-compose logs card-issuer | grep "abc-123"

# Ver solo errores
docker-compose logs card-processor | grep '"level":"error"'
```

---

## 🧪 Testing

### Unit Tests

```bash
# Ejecutar todos los unit tests
npm run test:unit

# Con coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

**Tests incluidos**:
- Validation schemas (Zod)
- Event builders
- ID generators
- Error serializers

### Integration Tests

```bash
# Requiere infraestructura running
docker-compose up -d postgres kafka

# Ejecutar integration tests
npm run test:integration
```

**Tests incluidos**:
- POST /cards/issue → DB persistence
- POST /cards/issue → Kafka publish
- Retry policy execution
- DLQ publishing

### End-to-End Tests

```bash
# Requiere stack completo
docker-compose up -d

# Wait for services
sleep 30

# Ejecutar E2E tests
npm run test:e2e
```

**Escenarios E2E**:
1. Happy path: Solicitud → Procesamiento → Tarjeta emitida
2. Retry then success: Fallo inicial → Retry → Éxito
3. DLQ: 3 fallos → DLQ publicado
4. Duplicate customer: Segunda solicitud → HTTP 409
5. Health checks: /health y /ready funcionan

---

## 🔥 Load Testing

### Ejecutar Load Tests

```bash
# 1. Smoke test (verificación rápida)
cd load-testing
k6 run scenarios/smoke.js

# 2. Load test (carga normal)
k6 run scenarios/load.js

# 3. Stress test (encontrar límites)
k6 run scenarios/stress.js

# Con resultados en JSON
k6 run --out json=results.json scenarios/load.js

# Con URL custom
k6 run --env BASE_URL=http://production:3000 scenarios/load.js
```

### Escenarios

| Scenario | VUs | Duración | Propósito |
|----------|-----|----------|-----------|
| **Smoke** | 10 | 1 min | Verificación sin errores |
| **Load** | 0→100 | 5 min | Carga normal de producción |
| **Stress** | 0→500 | 5 min | Encontrar límites del sistema |

### Interpretar Resultados

✅ **Load Test Exitoso**:
```
http_req_duration..............: avg=245ms  p(95)=478ms  p(99)=892ms
http_reqs......................: 5000   83.33/s
http_req_failed................: 2.4%   ✓ Pass (<5%)
```

⚠️ **Requiere Atención**:
```
http_req_duration..............: avg=1.2s   p(95)=2.5s   p(99)=5s
http_req_failed................: 12%    ✗ Fail (>5%)
```

**Ver métricas durante load test**:
- Grafana: http://localhost:3002
- Prometheus: http://localhost:9090

---

## 🔧 Troubleshooting

### Kafka Connection Error

**Síntoma**: `Failed to connect to Kafka broker`

**Solución**:
```bash
# Verificar Kafka está running
docker-compose ps kafka

# Ver logs de Kafka
docker-compose logs kafka

# Reiniciar Kafka
docker-compose restart kafka

# Verificar conectividad
docker-compose exec card-issuer ping kafka
```

### PostgreSQL Connection Error

**Síntoma**: `Connection refused on port 5432`

**Solución**:
```bash
# Verificar PostgreSQL está running
docker-compose ps postgres

# Ver logs
docker-compose logs postgres

# Ejecutar migraciones
npm run migrate

# Conectarse manualmente para debug
docker-compose exec postgres psql -U iouser -d io_cards
```

### Card Processor No Consume Eventos

**Síntoma**: Eventos publicados pero no procesados

**Solución**:
```bash
# Verificar consumer group
docker-compose exec kafka kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe --group card-processor-group

# Ver logs del processor
docker-compose logs -f card-processor

# Verificar health
curl http://localhost:3001/ready

# Reiniciar processor
docker-compose restart card-processor
```

### Grafana No Muestra Datos

**Síntoma**: Dashboard vacío

**Solución**:
```bash
# Verificar Prometheus scraping
# Ir a: http://localhost:9090/targets
# Todos los targets deben estar "UP"

# Verificar métricas se están exportando
curl http://localhost:3000/metrics
curl http://localhost:3001/metrics

# Verificar datasource en Grafana
# Settings > Data Sources > Prometheus
# Test connection debe ser exitoso
```

### Alto Error Rate

**Síntoma**: Muchos errores en logs

**Solución**:
```bash
# Ver métricas de errores
curl http://localhost:3000/metrics | grep error
curl http://localhost:3001/metrics | grep failure

# Ver logs de errores
docker-compose logs card-issuer | grep '"level":"error"'
docker-compose logs card-processor | grep '"level":"error"'

# Verificar estado de dependencias
curl http://localhost:3000/ready
curl http://localhost:3001/ready

# Verificar recursos del sistema
docker stats
```

### Limpiar y Empezar de Cero

```bash
# Detener todo y eliminar volúmenes
docker-compose down -v

# Rebuild desde cero
docker-compose build --no-cache

# Iniciar
docker-compose up -d

# Esperar y verificar
sleep 30
curl http://localhost:3000/health
curl http://localhost:3001/health
```

---

## 🎯 Decisiones de Arquitectura

Ver [`ARCHITECTURE.md`](./ARCHITECTURE.md) para documentación técnica completa.

### Highlights

**1. PostgreSQL vs In-Memory**

**Decisión**: PostgreSQL con constraints

**Razones**:
- Durabilidad de datos
- Constraints a nivel DB (última línea de defensa)
- Auditoría y trazabilidad
- Production-ready

**2. Exponential Backoff (1s, 2s, 4s)**

**Decisión**: Delays progresivos, máximo 3 intentos

**Razones**:
- Evita sobrecarga del sistema
- Da tiempo a recuperación de fallos transitorios
- Cumple requerimientos del challenge
- Industry standard pattern

**3. CloudEvents-Inspired Envelope**

**Decisión**: Estructura estándar para todos los eventos

**Razones**:
- Metadata consistente (requestId, correlationId, timestamps)
- Facilita trazabilidad end-to-end
- Estándar de industria
- Extensible para futuros eventos

**4. Clean Architecture**

**Decisión**: Separación domain/application/infrastructure/presentation

**Razones**:
- Testabilidad (mock dependencies)
- Mantenibilidad (concerns separados)
- Escalabilidad (fácil agregar features)
- Cumple skills mandatorios

**5. Idempotency por requestId**

**Decisión**: Check antes de procesar, usar requestId como clave única

**Razones**:
- Previene duplicados en redelivery de Kafka
- Simple de implementar y razonar
- Performance (query rápido por index)
- Garantías at-least-once de Kafka

---

## 🔮 Trade-offs y Mejoras Futuras

### Trade-offs Actuales

#### 1. Persistence sin Transacciones Distribuidas

**Estado actual**: Operaciones DB separadas (issued_card + request status update)

**Riesgo**: Inconsistencia si falla entre operaciones

**Mitigación implementada**:
- Idempotency checks previenen duplicados
- Status updates son idempotentes
- Logs detallados para debugging

**Mejora futura**:
- Implementar 2-Phase Commit o Saga pattern
- Usar Outbox pattern para garantías transaccionales

#### 2. Randomness Configurable pero No Determinista en Prod

**Estado actual**: Random success/failure en development

**Riesgo**: Dificulta debugging de issues en producción

**Mitigación implementada**:
- Modo determinístico para tests (`PROCESSOR_DETERMINISTIC=true`)
- Metrics detalladas de fallos
- Structured logging con contexto completo

**Mejora futura**:
- Circuit breaker pattern
- Feature flags para controlar behavior
- Replay de eventos para debugging

#### 3. Single Kafka Broker

**Estado actual**: 1 broker, sin replicación

**Riesgo**: Single point of failure

**Mitigación implementada**:
- Adecuado para desarrollo y challenge
- Docker health checks y restart policies

**Mejora futura producción**:
- Cluster de 3+ brokers
- Replication factor >= 2
- Min ISR configurado
- Partitioning strategy optimizado

### Mejoras Futuras (Production)

#### Seguridad

- [ ] Encriptar datos sensibles en DB (card_number, cvv)
- [ ] TLS/SSL para todas las conexiones
- [ ] Autenticación JWT en endpoints
- [ ] Rate limiting por cliente
- [ ] CORS restrictivo
- [ ] Secrets management (Vault, AWS Secrets Manager)
- [ ] API key rotation
- [ ] Audit logs inmutables

#### Escalabilidad

- [ ] Horizontal scaling de servicios
- [ ] Kafka partitioning optimizado
- [ ] Read replicas de PostgreSQL
- [ ] Caching layer (Redis)
- [ ] Connection pooling tuning
- [ ] Async event processing paralelo
- [ ] Batch processing para high volume

#### Resilencia

- [ ] Circuit breaker (Hystrix, Resilience4j)
- [ ] Bulkhead pattern
- [ ] Timeout policies granulares
- [ ] Backpressure handling
- [ ] Graceful degradation
- [ ] Chaos engineering tests
- [ ] Disaster recovery plan

#### Observability

- [ ] Distributed tracing (Jaeger, Zipkin)
- [ ] APM (New Relic, DataDog)
- [ ] Alerting avanzado (PagerDuty)
- [ ] SLO/SLI definitions
- [ ] Error budgets
- [ ] Custom business metrics dashboards
- [ ] Log aggregation (ELK Stack)

#### Testing

- [ ] Property-based testing
- [ ] Contract testing (Pact)
- [ ] Mutation testing
- [ ] Performance regression tests
- [ ] Security scanning automatizado
- [ ] Dependency vulnerability checks
- [ ] Visual regression tests

#### DevOps

- [ ] CI/CD pipelines (GitHub Actions)
- [ ] Infrastructure as Code (Terraform)
- [ ] GitOps (ArgoCD, Flux)
- [ ] Kubernetes deployment
- [ ] Blue-green deployments
- [ ] Canary releases
- [ ] Automated rollbacks

---

## 📚 Referencias

- **Arquitectura Detallada**: [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- **Load Testing Guide**: [`load-testing/README.md`](./load-testing/README.md)
- **Fastify Docs**: https://www.fastify.io/
- **KafkaJS Docs**: https://kafka.js.org/
- **CloudEvents Spec**: https://cloudevents.io/
- **k6 Load Testing**: https://k6.io/docs/
- **Prometheus Query**: https://prometheus.io/docs/prometheus/latest/querying/basics/
- **Grafana Dashboards**: https://grafana.com/docs/grafana/latest/dashboards/

---

## 👥 Autor

**IO Backend Engineering Team**

Desarrollado como prueba técnica para posición de Backend Engineer en IO Bank.

---

## 📄 Licencia

Este proyecto es propietario de IO Bank - 2026

---

**Desarrollado con ❤️ para IO Bank**
