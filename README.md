# 🚀 Guía de Inicio Rápido

Instrucciones simples para levantar el sistema completo en 5 minutos.

---

## Prerrequisitos

- **Node.js** 20.x o superior
- **Docker** y **Docker Compose**
- **Git**

---

## 1. Instalar Dependencias

```bash
cd io-v2
npm install
```

**Nota:** Este comando instala las dependencias de **todos los workspaces** (`apps/*`, `packages/*`) automáticamente gracias a la configuración de NPM Workspaces. No necesitas ejecutar `npm install` en cada carpeta por separado.

---

## 2. Levantar Infraestructura (Docker Compose)

```bash
# Levantar PostgreSQL, Kafka, Prometheus, Grafana
npm run docker:up

# Verificar que todos los servicios estén corriendo
docker-compose ps
```

**Servicios disponibles:**
- PostgreSQL: `localhost:5434` (puerto 5434 para evitar conflicto con PostgreSQL local)
- Kafka: `localhost:9092`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3002` (usuario: `admin`, password: `admin`)

---

## 3. Verificar Base de Datos y Kafka

### 3.1 Verificar Tablas de Base de Datos

```bash
# Verificar que las tablas existan
npm run migrate
```

**Respuesta esperada:** Debería listar las tablas `card_requests` e `issued_cards`.

```bash
# Verificar detalles de las tablas
docker exec io-postgres psql -U iouser -d io_cards -c "\dt"
```

**Nota:** Las migraciones se aplican automáticamente al iniciar PostgreSQL mediante el script de entrada en `migrations/*.sql`.

### 3.2 Crear Topics de Kafka

```bash
# Verificar topics existentes
npm run kafka:topics
```

**Si no existen, crearlos:**
```bash
npm run kafka:create-topics
```

**Topics requeridos:**
- `io.card.requested.v1` (3 partitions)
- `io.cards.issued.v1` (3 partitions)
- `io.card.requested.v1.dlq` (3 partitions)

---

## 4. Levantar Servicios

### Opción A: Con Docker (Recomendado)

```bash
# Build de las imágenes
npm run docker:build

# Levantar todo el stack (incluye infraestructura + servicios)
npm run docker:up

# Ver logs de todos los servicios
npm run docker:logs
```

### Opción B: Modo Desarrollo (Local)

**Terminal 1 - card-issuer:**
```bash
npm run dev:issuer
```

**Terminal 2 - card-processor:**
```bash
npm run dev:processor
```

---

## 5. Verificar que Todo Funciona

### Health Checks

```bash
# card-issuer
curl http://localhost:3000/health
curl http://localhost:3000/ready

# card-processor
curl http://localhost:3001/health
curl http://localhost:3001/ready
```

**Respuesta esperada:** `{"status":"ok"}` o `{"status":"ready",...}`

---

## 6. Probar el Flujo Completo

### 6.1 Happy Path: Emisión Exitosa

```bash
curl -X POST http://localhost:3000/cards/issue \
  -H "Content-Type: application/json" \
  -d '{
    "customer": {
      "documentType": "DNI",
      "documentNumber": "12345678",
      "fullName": "Juan Pérez",
      "age": 30,
      "email": "juan@example.com"
    },
    "product": {
      "type": "VISA",
      "currency": "PEN"
    }
  }'
```

**Respuesta esperada:**
```json
{
  "requestId": "req-abc-123-def",
  "status": "PENDING",
  "message": "Card request received and will be processed"
}
```

**Esperar ~500ms y verificar emisión:**
```bash
# Consultar base de datos
docker exec -it io-v2-postgres-1 psql -U postgres -d cardsdb -c \
  "SELECT request_id, status FROM card_requests WHERE document_number='12345678';"

docker exec -it io-v2-postgres-1 psql -U postgres -d cardsdb -c \
  "SELECT card_number, expiration_date FROM issued_cards WHERE request_id='<REQUEST_ID>';"
```

---

### 6.2 Duplicate Customer (HTTP 409)

```bash
# Intentar crear segunda tarjeta para mismo cliente
curl -X POST http://localhost:3000/cards/issue \
  -H "Content-Type: application/json" \
  -d '{
    "customer": {
      "documentType": "DNI",
      "documentNumber": "12345678",
      "fullName": "Juan Pérez",
      "age": 30,
      "email": "juan@example.com"
    },
    "product": {
      "type": "VISA",
      "currency": "USD"
    }
  }'
```

**Respuesta esperada:**
```json
{
  "error": "DUPLICATE_CUSTOMER",
  "message": "El cliente ya tiene una solicitud de tarjeta",
  "statusCode": 409
}
```

---

### 6.3 Forzar Error y DLQ

```bash
curl -X POST http://localhost:3000/cards/issue \
  -H "Content-Type: application/json" \
  -d '{
    "customer": {
      "documentType": "DNI",
      "documentNumber": "87654321",
      "fullName": "Ana Gómez",
      "age": 25,
      "email": "ana@example.com"
    },
    "product": {
      "type": "VISA",
      "currency": "USD"
    },
    "forceError": true
  }'
```

**Esperar ~7 segundos (3 retries con backoff) y verificar DLQ:**
```bash
docker exec -it io-v2-kafka-1 kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic io.card.requested.v1.dlq \
  --from-beginning \
  --max-messages 1
```

---

## 7. Pruebas de Carga (k6)

> **✅ Novedad**: k6 ahora corre automáticamente en Docker - ¡no necesitas instalarlo localmente!

### Ejecutar Tests

```bash
# Smoke Test (10 VUs, 1 minuto) - corre en contenedor Docker
npm run test:smoke

# Load Test (0→100 VUs, 5 minutos) - corre en contenedor Docker
npm run test:load

# Stress Test (0→500 VUs, spike) - corre en contenedor Docker
npm run test:stress
```

**Beneficios:**
- ✅ No requiere instalación local de k6
- ✅ Versión consistente en todos los entornos
- ✅ Se conecta automáticamente a la red Docker de los servicios
- ✅ Funciona en Windows, macOS y Linux sin configuración adicional

---

## 8. Monitoreo (Grafana)

1. Abrir Grafana: **http://localhost:3002**
2. Login: `admin` / `admin`
3. Ir a **Dashboards** → **IO Cards System**

**Paneles disponibles:**
- Request Rate
- Response Times (p50, p95, p99)
- Cards Issued
- DLQ Events
- Processing Attempts Distribution
- Success vs Failure Rate

---

## 9. Verificar Métricas (Prometheus)

### card-issuer Metrics
```bash
curl http://localhost:3000/metrics
```

**Métricas clave:**
- `http_requests_total`
- `card_requests_created_total`
- `card_requests_duplicate_total`
- `kafka_producer_send_total`

### card-processor Metrics
```bash
curl http://localhost:3001/metrics
```

**Métricas clave:**
- `kafka_consumer_messages_total`
- `card_processing_success_total`
- `card_processing_failure_total`
- `cards_issued_total`
- `dlq_published_total`

---

## 10. Ver Eventos en Kafka

### Topic: io.card.requested.v1
```bash
docker exec -it io-v2-kafka-1 kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic io.card.requested.v1 \
  --from-beginning \
  --max-messages 5
```

### Topic: io.cards.issued.v1
```bash
docker exec -it io-v2-kafka-1 kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic io.cards.issued.v1 \
  --from-beginning \
  --max-messages 5
```

### Topic: io.card.requested.v1.dlq
```bash
docker exec -it io-v2-kafka-1 kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic io.card.requested.v1.dlq \
  --from-beginning
```

---

## 11. Detener Todo

```bash
# Detener servicios
npm run docker:down

# Detener y eliminar volúmenes (limpia DB, Kafka)
docker-compose down -v
```

---

## 🆘 Troubleshooting

### Error: "Cannot connect to Kafka"

```bash
# Verificar que Kafka esté corriendo
docker-compose ps kafka

# Ver logs
npm run docker:logs

# Reiniciar servicios
npm run docker:restart
```

### Error: "Database connection failed"

```bash
# Verificar PostgreSQL
docker-compose ps postgres

# Revisar logs
npm run docker:logs

# Re-aplicar migraciones
npm run migrate
```

### Error: "Port already in use"

```bash
# Cambiar puertos en docker-compose.yml
# O detener proceso que usa el puerto:
# Windows: netstat -ano | findstr :3000
# Linux/Mac: lsof -i :3000
```

### Reinicio Limpio

```bash
npm run docker:down
docker-compose down -v  # Eliminar volúmenes
npm run docker:up
npm run migrate
npm run docker:restart
```

---

## 📚 Documentación Adicional

### Guías del Sistema

- **📖 README Completo**: [`README.md`](README.md) - Documentación completa del proyecto con arquitectura, flujos, y ejemplos detallados
- **🧪 Guía de Testing**: [`TESTING_GUIDE.md`](TESTING_GUIDE.md) - Tests unitarios, E2E, y pruebas de carga con k6
- **📊 Notas de Observabilidad**: [`OBSERVABILITY_NOTES.md`](OBSERVABILITY_NOTES.md) - Métricas, dashboards de Grafana, y monitoreo

### Guías de Load Testing

- **📦 Load Testing README**: [`load-testing/README.md`](load-testing/README.md) - Configuración y uso de k6 para pruebas de carga

---

## ✅ Checklist de Verificación

### Infraestructura Base
- [ ] Dependencias instaladas (`npm install`)
- [ ] Infraestructura levantada (`npm run docker:up`)
- [ ] Todos los contenedores saludables (`docker-compose ps`)

### Base de Datos
- [ ] Tablas creadas automáticamente (`npm run migrate`)
- [ ] Tabla `card_requests` existe
- [ ] Tabla `issued_cards` existe

### Kafka
- [ ] Topics de Kafka creados (`npm run kafka:topics`)
- [ ] Topic `io.card.requested.v1` existe (3 partitions)
- [ ] Topic `io.cards.issued.v1` existe (3 partitions)
- [ ] Topic `io.card.requested.v1.dlq` existe (3 partitions)

### Servicios
- [ ] card-issuer corriendo (puerto 3000)
- [ ] card-processor corriendo (puerto 3001)
- [ ] Health checks respondiendo:
  - [ ] `GET http://localhost:3000/health` → `{"status":"ok"}`
  - [ ] `GET http://localhost:3001/health` → `{"status":"ok"}`
- [ ] Readiness checks respondiendo:
  - [ ] `GET http://localhost:3000/ready` → Database y Kafka conectados
  - [ ] `GET http://localhost:3001/ready` → Database y Kafka conectados

### Flujos de Negocio
- [ ] Solicitud exitosa (POST `/cards/issue` → HTTP 202)
- [ ] Tarjeta emitida (verificar en DB tras ~500ms)
- [ ] Duplicate rejection (segunda solicitud → HTTP 409)
- [ ] DLQ funciona (forceError → evento en DLQ tras ~7s)

### Observabilidad
- [ ] Grafana accesible (http://localhost:3002)
- [ ] Dashboard "IO Cards System" visible
- [ ] Prometheus scraping (http://localhost:9090)
- [ ] Métricas expuestas:
  - [ ] `GET http://localhost:3000/metrics`
  - [ ] `GET http://localhost:3001/metrics`

**¡Todo funcionando!** 🎉

---

## 📦 Scripts NPM Disponibles

```bash
# Build
npm run build                  # Compilar todos los workspaces

# Testing
npm run test                   # Ejecutar todos los tests
npm run test:unit             # Tests unitarios
npm run test:integration      # Tests de integración
npm run test:e2e              # Tests end-to-end
npm run test:coverage         # Con cobertura

# Code Quality
npm run lint                  # ESLint
npm run format                # Prettier (auto-fix)
npm run format:check          # Prettier (check only)

# Desarrollo Local
npm run dev:issuer            # card-issuer en modo dev
npm run dev:processor         # card-processor en modo dev

# Producción Local
npm run start:issuer          # card-issuer compilado
npm run start:processor       # card-processor compilado

# Docker
npm run docker:up             # Levantar stack completo
npm run docker:down           # Detener stack
npm run docker:logs           # Ver logs en tiempo real
npm run docker:build          # Build de imágenes
npm run docker:restart        # Reiniciar servicios

# Database
npm run migrate               # Aplicar migraciones SQL
```

---

## 📐 Diagramas de Secuencia del Sistema

### Flujo 1: Emisión Exitosa (Happy Path)

```mermaid
sequenceDiagram
    participant Client as Cliente/k6 Test
    participant Issuer as card-issuer<br/>(HTTP API)
    participant DB as PostgreSQL
    participant Kafka as Apache Kafka
    participant Processor as card-processor<br/>(Kafka Consumer)
    
    Note over Client,Processor: 1. Solicitud de Tarjeta
    Client->>+Issuer: POST /cards/issue<br/>{customer, product}
    
    Note over Issuer: Validar payload
    Issuer->>DB: INSERT card_requests<br/>status=PENDING
    DB-->>Issuer: OK
    
    Issuer->>Kafka: Publish io.card.requested.v1<br/>{requestId, customer, product}
    Kafka-->>Issuer: ACK
    
    Issuer-->>-Client: 202 Accepted<br/>{requestId, status: PENDING}
    
    Note over Client,Processor: 2. Procesamiento Asíncrono
    Kafka->>+Processor: Consume io.card.requested.v1
    
    Note over Processor: Check idempotency
    Processor->>DB: SELECT issued_cards<br/>WHERE request_id=?
    DB-->>Processor: Not exists
    
    Note over Processor: Simulate processing<br/>(200-500ms)
    Processor->>Processor: generate card data<br/>{cardNumber, CVV, expiry}
    
    Processor->>DB: INSERT issued_cards<br/>UPDATE card_requests<br/>status=ISSUED
    DB-->>Processor: OK
    
    Processor->>Kafka: Publish io.cards.issued.v1<br/>{requestId, card}
    Kafka-->>Processor: ACK
    
    Note over Processor: Metrics++
    Processor->>Processor: card_processing_success_total++<br/>cards_issued_total++
    
    Processor-->>-Kafka: Commit offset
    
    Note over Client,Processor: 3. Consulta de Estado (Opcional)
    Client->>+Issuer: GET /cards/status/{requestId}
    Issuer->>DB: SELECT card_requests<br/>WHERE request_id=?
    DB-->>Issuer: {status: ISSUED, attempts: 1}
    Issuer-->>-Client: 200 OK<br/>{requestId, status: ISSUED}
```

---

### Flujo 2: Reintentos y DLQ (Error Forzado)

```mermaid
sequenceDiagram
    participant Client as Cliente/k6 Test
    participant Issuer as card-issuer
    participant Kafka as Apache Kafka
    participant Processor as card-processor
    participant DB as PostgreSQL
    participant DLQ as DLQ Topic<br/>(io.card.requested.v1.dlq)
    
    Client->>+Issuer: POST /cards/issue<br/>{forceError: true}
    Issuer->>DB: INSERT card_requests
    Issuer->>Kafka: Publish io.card.requested.v1
    Issuer-->>-Client: 202 Accepted
    
    Kafka->>+Processor: Consume event
    
    Note over Processor: Attempt 1
    Processor->>Processor: Simulate processing<br/>❌ FAIL (forceError=true)
    Note over Processor: Wait 1000ms (backoff)
    
    Note over Processor: Attempt 2
    Processor->>Processor: Simulate processing<br/>❌ FAIL
    Note over Processor: Wait 2000ms (backoff)
    
    Note over Processor: Attempt 3 (final)
    Processor->>Processor: Simulate processing<br/>❌ FAIL
    
    Note over Processor: All retries exhausted
    
    Processor->>DB: UPDATE card_requests<br/>status=FAILED<br/>attempts=3<br/>last_error='...'
    DB-->>Processor: OK
    
    Processor->>DLQ: Publish io.card.requested.v1.dlq<br/>{originalEvent, reason, attempts}
    DLQ-->>Processor: ACK
    
    Note over Processor: Metrics++
    Processor->>Processor: card_processing_failure_total++<br/>dlq_published_total++
    
    Processor-->>-Kafka: Commit offset
    
    Client->>Issuer: GET /cards/status/{requestId}
    Issuer->>DB: SELECT card_requests
    DB-->>Issuer: {status: FAILED, attempts: 3}
    Issuer-->>Client: 200 OK<br/>{status: FAILED, lastError: '...'}
```

---

### Flujo 3: Manejo de Duplicados (Idempotencia)

```mermaid
sequenceDiagram
    participant Client as Cliente/k6 Test
    participant Issuer as card-issuer
    participant DB as PostgreSQL
    participant Kafka as Apache Kafka
    participant Processor as card-processor
    
    Note over Client,Processor: Primera Solicitud
    Client->>+Issuer: POST /cards/issue<br/>{DNI: 12345678}
    Issuer->>DB: SELECT card_requests<br/>WHERE document_number='12345678'
    DB-->>Issuer: Not exists
    Issuer->>DB: INSERT card_requests
    Issuer->>Kafka: Publish event
    Issuer-->>-Client: 202 Accepted
    
    Kafka->>+Processor: Consume event
    Processor->>DB: Check idempotency
    DB-->>Processor: Not issued yet
    Processor->>DB: INSERT issued_cards<br/>UPDATE status=ISSUED
    Processor->>Kafka: Publish io.cards.issued.v1
    Processor-->>-Kafka: Commit offset
    
    Note over Client,Processor: Segunda Solicitud (Duplicado HTTP)
    Client->>+Issuer: POST /cards/issue<br/>{DNI: 12345678}
    Issuer->>DB: SELECT card_requests<br/>WHERE document_number='12345678'
    DB-->>Issuer: ✓ Already exists
    
    Note over Issuer: Reject at HTTP level
    Issuer-->>-Client: ❌ 409 Conflict<br/>{error: DUPLICATE_CUSTOMER}
    
    Note over Client,Processor: Duplicado Kafka (replay/redelivery)
    Kafka->>+Processor: Consume same event again
    Processor->>DB: Check idempotency<br/>SELECT issued_cards<br/>WHERE request_id=?
    DB-->>Processor: ✓ Already issued
    
    Note over Processor: Skip processing (idempotent)
    Processor->>Processor: kafka_consumer_messages_total++<br/>{status: duplicate}
    Processor-->>-Kafka: Commit offset
```

---

### Arquitectura Event-Driven: Puntos Clave

#### ✅ Ventajas del Diseño Actual

1. **Desacoplamiento**: card-issuer y card-processor son independientes
2. **Asíncrono**: El cliente no espera el procesamiento completo
3. **Escalabilidad**: Múltiples consumers pueden procesar en paralelo (3 partitions)
4. **Resiliencia**: Reintentos automáticos con backoff exponencial
5. **Idempotencia**: Manejo de duplicados en ambos niveles (HTTP y Kafka)
6. **Observabilidad**: Métricas en cada paso del flujo

#### 🔄 Flujo de Datos

```
HTTP POST → card-issuer → Kafka → card-processor → Kafka → (consumers)
              ↓                       ↓
           PostgreSQL             PostgreSQL
           (PENDING)              (ISSUED/FAILED)
```

#### ⏱️ Tiempos Típicos

- **HTTP Response:** ~5-10ms (solo acepta la solicitud)
- **Procesamiento completo:** ~200-500ms (normal)
- **Con reintentos (DLQ):** ~7 segundos (1s + 2s + 4s delays)
- **Consulta de estado:** ~5ms (query a DB)

#### 📊 Métricas Disponibles

**card-issuer:**
- `http_requests_total` - Total de requests HTTP
- `card_requests_created_total` - Solicitudes creadas
- `card_requests_duplicate_total` - Rechazos por duplicado
- `kafka_producer_send_total` - Eventos publicados a Kafka

**card-processor:**
- `kafka_consumer_messages_total{status}` - Mensajes consumidos (success/failed/duplicate)
- `card_processing_success_total` - Tarjetas emitidas exitosamente
- `card_processing_failure_total` - Fallos después de reintentos
- `cards_issued_total{currency}` - Tarjetas por moneda
- `dlq_published_total` - Eventos enviados a DLQ
- `card_processing_attempts_total{attempt}` - Distribución de intentos
- `retry_scheduled_total{attempt}` - Reintentos programados

---

## 🎯 Conclusión

Este sistema implementa un **patrón Event-Driven con Event Sourcing parcial**, donde:

- Los eventos son la fuente de verdad
- Los servicios se comunican asíncronamente vía Kafka
- La base de datos es para queries y estado final
- Todo es observable, escalable y resiliente

Decisiones técnicas
- [`TESTING_GUIDE.md`](TESTING_GUIDE.md) - Estrategia de testing
```
