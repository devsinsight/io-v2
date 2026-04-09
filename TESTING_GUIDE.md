# Guía de Testing - Sistema IO Cards

> **⚠️ Nota Importante**: PostgreSQL Docker corre en el puerto **5434** para evitar conflictos con instalaciones locales de PostgreSQL.

Guía completa para ejecutar todos los tests en el Sistema IO Cards.

## Tabla de Contenidos

1. [Inicio Rápido](#inicio-rápido)
2. [Tipos de Tests](#tipos-de-tests)
3. [Ejecutar Tests](#ejecutar-tests)
4. [Solución de Problemas](#solución-de-problemas)

## Prerrequisitos

### Software Requerido

| Software | Versión | Propósito |
|----------|---------|-----------|
| **Node.js** | 20.0.0+ | Runtime para tests y servicios |
| **npm** | 10.0.0+ | Gestor de paquetes |
| **Docker** | 24.0.0+ | Runtime de contenedores |
| **Docker Compose** | 2.0.0+ | Orquestación multi-contenedor |

### Verificar Instalación

```bash
# Verificar versión de Node.js (debe ser >= 20.0.0)
node --version

# Verificar versión de npm (debe ser >= 10.0.0)
npm --version

# Verificar versión de Docker (debe ser >= 24.0.0)
docker --version

# Verificar versión de Docker Compose (debe ser >= 2.0.0)
docker-compose --version
```

### Instalar Dependencias del Proyecto

```bash
# Navegar al directorio del proyecto
cd io-v2

# Instalar todas las dependencias
npm install
```

## Inicio Rápido

### 1. Iniciar Infraestructura

```bash
# Iniciar todos los servicios con Docker Compose
npm run docker:up

# Verificar que todos los contenedores estén saludables
docker-compose ps
```

**Contenedores esperados:**
- `io-postgres` (Base de datos PostgreSQL - puerto 5434)
- `io-kafka` (Broker Kafka - puerto 9092)
- `io-card-issuer` (Servicio REST API - puerto 3000)
- `io-card-processor` (Servicio consumidor de eventos - puerto 3001)
- `io-prometheus` (Recolección de métricas - puerto 9090)
- `io-grafana` (Dashboard de monitoreo - puerto 3002)

### 2. Verificar Salud de Servicios

```bash
# Verificación rápida de salud para ambos servicios
npm run health:check

# O verificar cada servicio manualmente:
curl http://localhost:3000/health  # card-issuer
curl http://localhost:3001/health  # card-processor
```

### 3. Ejecutar Tests

```bash
# Todos los tests (unitarios + E2E)
npm run test:all

# Tests individuales
npm test              # Tests unitarios (45 tests)
npm run test:e2e      # Tests E2E (16 escenarios)
```

## Tipos de Tests

### 1. Tests Unitarios (45 tests)

Prueban componentes individuales de forma aislada.

**Ubicación:** `packages/shared/src/**/*.test.ts`

**Cobertura:**
- Event builders
- Tipos de error
- Generadores de ID  
- Esquemas de validación

**Ejecutar:**
```bash
npm test
# o
npm run test:unit
```

**Resultados Esperados:**
- ✅ 45 tests pasando
- ✅ 97.43% cobertura de statements
- ✅ 86.36% cobertura de branches

### 2. Tests End-to-End

Prueban flujos completos desde petición API hasta persistencia en base de datos.

**Ubicación:** `tests/e2e/card-issuance.e2e.test.ts`

**Escenarios Cubiertos:**
- ✅ Health checks (issuer & processor)
- ✅ Readiness checks (base de datos & Kafka)
- ✅ Creación de solicitud de tarjeta
- ✅ Detección de duplicados (409 Conflict)
- ✅ Verificación de persistencia en base de datos
- ✅ Procesamiento y emisión de tarjeta (con loop de espera)
- ✅ Errores de validación (edad, email, moneda)
- ✅ Exposición de endpoints de métricas
- ✅ Manejo de errores forzados & DLQ
- ✅ Manejo de peticiones concurrentes (10 simultáneas)

**Ejecutar:**
```bash
npm run test:e2e

# Modo watch para desarrollo
npm run test:e2e:watch
```

**Resultados Esperados:**
- ✅ Todos los health checks pasan
- ✅ Solicitudes de tarjeta creadas exitosamente
- ✅ Duplicados rechazados con 409
- ✅ Tarjetas emitidas en menos de 30 segundos
- ✅ Payloads inválidos rechazados con 400

## Ejecutar Tests

### Comandos de Tests

```bash
# Tests unitarios
npm test                    # Ejecutar todos los tests unitarios
npm run test:unit          # Igual que el anterior
npm run test:watch         # Modo watch
npm run test:coverage      # Con reporte de cobertura

# Tests E2E
npm run test:e2e           # Ejecutar tests e2e
npm run test:e2e:watch     # Modo watch para desarrollo

# Combinados
npm run test:all           # Tests unitarios + E2E
```

## Referencia de Scripts NPM

### Scripts de Testing

| Script | Descripción | Duración |
|--------|-------------|----------|
| `npm test` | Ejecutar todos los tests unitarios (45 tests) | ~5s |
| `npm run test:unit` | Alias para `npm test` | ~5s |
| `npm run test:e2e` | Ejecutar tests end-to-end (16 escenarios) | ~30s |
| `npm run test:e2e:watch` | Modo watch para tests E2E | Continuo |
| `npm run test:coverage` | Tests unitarios con reporte de cobertura | ~8s |
| `npm run test:all` | Tests unitarios + E2E combinados | ~35s |

### Gestión de Docker

| Script | Descripción |
|--------|-------------|
| `npm run docker:up` | Iniciar todos los servicios en modo detached |
| `npm run docker:down` | Detener todos los servicios |
| `npm run docker:logs` | Seguir logs de todos los servicios |
| `npm run docker:build` | Reconstruir imágenes Docker |
| `npm run docker:restart` | Reiniciar todos los servicios |
| `npm run docker:clean` | Detener servicios y eliminar volumes ⚠️ |

### Scripts de Base de Datos

| Script | Descripción |
|--------|-------------|
| `npm run migrate` | Verificar que las migraciones fueron aplicadas |
| `npm run db:check` | Listar todas las tablas de la base de datos |
| `npm run db:query` | Abrir sesión interactiva de psql |

### Scripts de Kafka

| Script | Descripción |
|--------|-------------|
| `npm run kafka:topics` | Listar todos los topics de Kafka |
| `npm run kafka:create-topics` | Crear topics requeridos |

### Logs de Servicios

| Script | Descripción |
|--------|-------------|
| `npm run logs:issuer` | Seguir logs de card-issuer |
| `npm run logs:processor` | Seguir logs de card-processor |

### Health Checks

| Script | Descripción |
|--------|-------------|
| `npm run health:check` | Verificación rápida de salud para ambos servicios |

## Interpretar Resultados

### Salida de Tests Unitarios

```
PASS packages/shared/src/builders/event-builder.test.ts
PASS packages/shared/src/errors/error-types.test.ts
PASS packages/shared/src/utils/id-generator.test.ts
PASS packages/shared/src/validation/schemas.test.ts

Test Suites: 4 passed, 4 total
Tests:       45 passed, 45 total
Snapshots:   0 total
Time:        3.456 s

Coverage:
Statements   : 97.43% (189/194)
Branches     : 86.36% (38/44)
Functions    : 95.45% (42/44)
Lines        : 97.43% (189/194)
```

### Salida de Tests E2E

```
PASS tests/e2e/card-issuance.e2e.test.ts (28.5 s)
  E2E: Card Issuance Flow
    Health Checks
      ✓ should have card-issuer healthy (120 ms)
      ✓ should have card-processor healthy (85 ms)
      ✓ should have card-issuer ready (95 ms)
      ✓ should have card-processor ready (88 ms)
    Card Request Creation
      ✓ should create a new card request (245 ms)
      ✓ should reject duplicate card request (98 ms)
      ✓ should store card request in database (156 ms)
    Card Processing and Issuance
      ✓ should eventually issue the card (8125 ms)
    Validation Errors
      ✓ should reject invalid age (too young) (92 ms)
      ✓ should reject invalid age (too old) (88 ms)
      ✓ should reject invalid email format (95 ms)
      ✓ should reject invalid currency (87 ms)
    Metrics Endpoints
      ✓ should expose Prometheus metrics for card-issuer (142 ms)
      ✓ should expose Prometheus metrics for card-processor (128 ms)
    Forced Error Handling
      ✓ should handle forced errors and publish to DLQ (5234 ms)
    Concurrent Requests
      ✓ should handle concurrent requests without conflicts (1256 ms)

Test Suites: 1 passed, 1 total
Tests:       16 passed, 16 total
```

## Solución de Problemas

### Servicios No Están Corriendo

```bash
# Verificar estado de contenedores
docker ps

# Iniciar servicios
npm run docker:up

# Verificar logs de servicios específicos
npm run logs:issuer
npm run logs:processor
```

### Fallos en Tests

#### Errores de "Connection refused"

```bash
# Verificar que los servicios son accesibles
npm run health:check

# O verificar cada servicio manualmente:
curl http://localhost:3000/health
curl http://localhost:3001/health

# Verificar si los puertos están en uso
netstat -an | grep 3000
netstat -an | grep 3001
```

#### Errores de conexión a base de datos

```bash
# Verificar logs de PostgreSQL
docker logs io-postgres

# Verificar que las tablas de base de datos existen
npm run db:check

# O ejecutar consulta personalizada
npm run db:query
# Luego en psql: SELECT * FROM card_requests LIMIT 5;
```

#### Problemas con Kafka

```bash
# Verificar logs de Kafka
docker logs io-kafka

# Verificar que los topics existen
npm run kafka:topics

# Crear topics si faltan
npm run kafka:create-topics
```

#### Timeout en tests E2E

```bash
# Aumentar timeout en archivo de test (ya configurado a 60s)
# Verificar si el processor está consumiendo mensajes
npm run logs:processor
```

### Estado Limpio Entre Tests

```bash
# Detener todos los servicios
npm run docker:down

# Eliminar volumes (limpia base de datos - destruye todos los datos)
npm run docker:clean

# Reiniciar fresco
npm run docker:up

# Esperar por salud
npm run health:check
```

## Monitoreo Durante Tests

### Métricas en Tiempo Real

```bash
# Ver dashboard de Grafana
start http://localhost:3002/d/io-cards-overview
```

### Uso de Recursos de Contenedores

```bash
# Monitorear CPU y memoria
docker stats io-card-issuer io-card-processor io-postgres io-kafka

# Verificar salud de contenedor
docker inspect io-card-issuer | grep -A 10 Health
```

### Consultas de Base de Datos

```bash
# Verificar solicitudes de tarjeta actuales
npm run db:query
# Luego en psql:
# SELECT COUNT(*), status FROM card_requests GROUP BY status;

# Verificar tarjetas emitidas
npm run db:query
# Luego en psql:
# SELECT COUNT(*) FROM issued_cards;

# Salir de psql con: \q
```

### Inspección Rápida de Base de Datos

```bash
# Contar solicitudes de tarjeta por estado
docker exec io-postgres psql -U iouser -d io_cards -c "SELECT COUNT(*), status FROM card_requests GROUP BY status;"

# Contar tarjetas emitidas
docker exec io-postgres psql -U iouser -d io_cards -c "SELECT COUNT(*) FROM issued_cards;"

# Solicitudes de tarjeta recientes
docker exec io-postgres psql -U iouser -d io_cards -c "SELECT request_id, customer_document_number, status, created_at FROM card_requests ORDER BY created_at DESC LIMIT 10;"
```

## Mejores Prácticas

1. **Ejecutar tests en orden:** Unitarios → E2E
2. **Estado limpio entre ejecuciones:** Usa `npm run docker:clean` si es necesario (⚠️ destruye todos los datos)
3. **Monitorear durante tests:** Mantén Grafana abierto en `http://localhost:3002`
4. **Verificar logs en caso de fallo:** Usa `npm run logs:issuer` o `npm run logs:processor`
5. **Siempre ejecutar desde directorio io-v2:** npm scripts dependen del directorio de trabajo
6. **Esperar a que servicios estén listos:** Da a los servicios 10-20 segundos después de `npm run docker:up` antes de ejecutar tests
7. **Verificar salud primero:** Ejecuta `npm run health:check` antes de ejecutar tests

## Automatización CI/CD

### Ejemplo de Workflow de GitHub Actions

```yaml
name: Test Suite

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
      
      - name: Install dependencies
        run: npm ci
        working-directory: ./io-v2
      
      - name: Start services
        run: npm run docker:up
        working-directory: ./io-v2
      
      - name: Wait for services
        run: |
          timeout 60 bash -c 'until npm run health:check; do sleep 2; done'
        working-directory: ./io-v2
      
      - name: Run unit tests
        run: npm test
        working-directory: ./io-v2
      
      - name: Run E2E tests
        run: npm run test:e2e
        working-directory: ./io-v2
      
      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          file: ./io-v2/coverage/lcov.info
      
      - name: Cleanup
        if: always()
        run: npm run docker:down
        working-directory: ./io-v2
```

## Recomendaciones CI/CD

- Ejecutar tests unitarios en cada commit
- Ejecutar tests E2E en pull requests
- Generar reportes de cobertura
- Almacenar resultados como artefactos

## Documentación Relacionada

### Guías del Proyecto

- **📖 [README.md](./README.md)** - Documentación completa del proyecto
- **🚀 [QUICKSTART.md](./QUICKSTART.md)** - Guía de configuración rápida
- **🏗️ [ARCHITECTURE.md](./ARCHITECTURE.md)** - Architectural Decision Records (ADRs)
- **📐 [TECHNICAL_ARCHITECTURE.md](./TECHNICAL_ARCHITECTURE.md)** - Análisis profundo de diseño del sistema
- **📊 [OBSERVABILITY_NOTES.md](./OBSERVABILITY_NOTES.md)** - Configuración de monitoreo y métricas

### Referencias Externas

- **[Documentación de Jest](https://jestjs.io/)** - Framework de testing JavaScript
- **[Documentación de Fastify](https://www.fastify.io/)** - Framework web usado por el servicio card-issuer
- **[Documentación de KafkaJS](https://kafka.js.org/)** - Biblioteca cliente de Kafka para Node.js
- **[Dashboards de Grafana](http://localhost:3002)** - Dashboards de monitoreo en vivo

### Navegación Rápida

| Necesitas... | Ver |
|--------------|-----|
| Comenzar rápidamente | [QUICKSTART.md](./QUICKSTART.md) |
| Entender la arquitectura | [TECHNICAL_ARCHITECTURE.md](./TECHNICAL_ARCHITECTURE.md) |
| Ejecutar tests unitarios | Sección [Tests Unitarios](#1-tests-unitarios-45-tests) |
| Ejecutar tests E2E | Sección [Tests End-to-End](#2-tests-end-to-end) |
| Verificar observabilidad | [OBSERVABILITY_NOTES.md](./OBSERVABILITY_NOTES.md) |
| Revisar ADRs | [ARCHITECTURE.md](./ARCHITECTURE.md) |
| Solucionar problemas | Sección [Solución de Problemas](#solución-de-problemas) |

---

**🎯 Enfoque en Calidad:** Este sistema prioriza tests unitarios y E2E automatizados para garantizar calidad y confiabilidad.
