# Notas de Observabilidad

## Estado Actual

### ✅ Problemas Resueltos

1. **Contador de Duplicados Funcionando**
   - Agregado tracking de métrica en [`create-card-request.use-case.ts`](apps/card-issuer/src/application/create-card-request.use-case.ts)
   - El contador se incrementa cuando se captura `DuplicateCustomerError`
   - Prueba: `curl -X POST http://localhost:3000/cards/issue` con cliente existente
   - Verificar: `curl http://localhost:3000/metrics | findstr "card_requests_duplicate"`

2. **Dashboard Actualizado a Conteos Diarios**
   - Cambiados todos los paneles de estadísticas de `[1m]` (último minuto) a `[1d]` (hoy)
   - Agregado `"decimals": 0` para mostrar solo enteros
   - Dashboard: http://localhost:3002/d/io-cards-overview

### 🔍 Investigación de Métricas HTTP

**Problema:** `http_requests_total` y `http_request_duration_seconds` no muestran muestras

**Causa Raíz:** La propiedad `reply.elapsedTime` puede no estar disponible en el hook `onResponse` en Fastify 5.x, o el cálculo de timing necesita ajuste.

**Solución Temporal:**
Usar Prometheus para scrapear el endpoint de métricas directamente, que mostrará:
- Métricas de negocio (card_requests_created_total, cards_issued_total, etc.)
- Métricas de Kafka (kafka_producer_send_total, kafka_consumer_messages_total)

**Opciones de Solución:**
1. Calcular tiempo transcurrido manualmente en el plugin usando `Date.now()`
2. Usar mecanismo de timing incorporado de Fastify
3. Agregar decorador de timing personalizado

### 📊 Visibilidad de Payloads de Mensajes

**Pregunta:** "¿Puedo hacer clic en un contador y ver el payload completo del mensaje (duplicados, DLQ, etc.)?"

**Respuesta:** **No, no solo con Prometheus**. Prometheus es un sistema de métricas de series temporales que solo almacena números (contadores, gauges, histogramas). NO almacena:
- Payloads completos de mensajes
- Detalles de eventos individuales
- Objetos JSON
- Cuerpos completos de request/response

**¿Por qué?** Prometheus está diseñado para:
- Agregación de métricas de alto rendimiento
- Análisis de tendencias a largo plazo
- Alertas en umbrales numéricos

**Soluciones para Visibilidad de Payloads:**

#### Opción 1: Logs de Aplicación (Implementación Actual)
```bash
# Ver logs de card-issuer
npm run logs:issuer

# Ver logs de card-processor
npm run logs:processor

# O usar docker logs directamente
docker logs io-card-issuer --tail 100
docker logs io-card-processor --tail 100

# Filtrar por número de documento específico
docker logs io-card-issuer | findstr "12345672"
```

**Los logs incluyen:**
- Payloads completos de request
- IDs de evento e IDs de correlación
- Detalles de error con contexto
- Intentos de procesamiento y fallos

#### Opción 2: Stack ELK (Recomendado para Producción)
Agregar Elasticsearch + Logstash + Kibana:
- **Elasticsearch**: Almacenar logs estructurados
- **Logstash**: Parsear e indexar logs
- **Kibana**: Buscar y visualizar datos de logs
- **Características**:
  - Hacer clic en un pico de métrica en Grafana
  - Saltar a Kibana con filtro de tiempo
  - Buscar logs por requestId, documentNumber, status, etc.
  - Ver payloads JSON completos

#### Opción 3: Distributed Tracing (Avanzado)
Agregar Jaeger o Zipkin:
- **Trace**: Seguir una request a través de múltiples servicios
- **Spans**: Ver cada paso de procesamiento con timing
- **Tags**: Adjuntar metadata (requestId, customerId, etc.)
- **Logs**: Asociar logs con traces específicos
- **Características**:
  - Ver flujo de request end-to-end
  - Identificar cuellos de botella
  - Debuggear fallos con contexto

#### Opción 4: Loki (Logs Ligeros)
Agregar Grafana Loki:
- Agregación de logs similar a Prometheus
- Se integra directamente con Grafana
- Consultar logs usando LogQL (similar a PromQL)
- Ver logs lado a lado con métricas
- **Pros**: Simple de agregar, misma UI que métricas
- **Contras**: Menos potente que Elasticsearch

## Pasos Recomendados

### Para Desarrollo/Testing (Rápido):
```bash
# Verificar métricas
curl http://localhost:3000/metrics

# Verificar logs para duplicados
npm run logs:issuer
# O:
docker logs io-card-issuer 2>&1 | findstr "Duplicate"

# Verificar logs para DLQ
npm run logs:processor
# O:
docker logs io-card-processor 2>&1 | findstr "DLQ"

# Verificar base de datos directamente
npm run db:query
# Luego en psql:
# SELECT request_id, customer_document_number, status, attempts, last_error FROM card_requests ORDER BY created_at DESC LIMIT 10;
# SELECT request_id, card_number, status FROM issued_cards ORDER BY created_at DESC LIMIT 10;

# O consultas directas:
docker exec io-postgres psql -U iouser -d io_cards -c "SELECT request_id, customer_document_number, status, attempts, last_error FROM card_requests ORDER BY created_at DESC LIMIT 10;"

docker exec io-postgres psql -U iouser -d io_cards -c "SELECT request_id, card_number, status FROM issued_cards ORDER BY created_at DESC LIMIT 10;"
```

### Para Producción (Completo):

1. **Agregar Stack ELK**
   - Indexar todos los logs de aplicación
   - Crear dashboards de Kibana
   - Enlazar desde Grafana a Kibana

2. **Agregar Distributed Tracing**
   - Instrumentar con OpenTelemetry
   - Exportar a Jaeger
   - Trazar requests end-to-end

3. **Mejorar Logging Estructurado**
   - Agregar más IDs de correlación
   - Incluir metadata de cliente (hasheada)
   - Loggear payloads de eventos (sanitizados)

## Trade-offs de Arquitectura Actual

**Lo que Tenemos:**
- ✅ Métricas numéricas rápidas (Prometheus)
- ✅ Visualizaciones hermosas (Grafana)
- ✅ Alertas en umbrales
- ✅ Análisis de tendencias de series temporales
- ✅ Logs JSON estructurados (Pino)
- ✅ Health checks y readiness probes

**Lo que No Tenemos:**
- ❌ Agregación centralizada de logs
- ❌ UI de búsqueda de logs
- ❌ Inspección de payloads desde dashboard
- ❌ Distributed tracing
- ❌ Correlación de logs con métricas

## Fix de Métricas HTTP (Por Implementar)

```typescript
// apps/card-issuer/src/presentation/plugins/request-logger.ts
export async function requestLoggerPlugin(fastify: FastifyInstance) {
  fastify.addHook('onRequest', async (request: FastifyRequest) => {
    // Almacenar tiempo de inicio
    (request as any).startTime = Date.now();
  });

  fastify.addHook('onResponse', async (request: FastifyRequest, reply: FastifyReply) => {
    const duration = (Date.now() - (request as any).startTime) / 1000;
    
    const metrics = (fastify as any).metrics;
    if (metrics) {
      metrics.httpRequestsTotal.inc({
        method: request.method,
        path: request.routeOptions?.url || request.url,
        status: reply.statusCode.toString(),
      });

      metrics.httpRequestDuration.observe(
        {
          method: request.method,
          path: request.routeOptions?.url || request.url,
        },
        duration
      );
    }
  });
}
```

## Testing de Métricas

```bash
# Generar algo de tráfico
for i in {1..10}; do
  curl -X POST http://localhost:3000/cards/issue \
    -H "Content-Type: application/json" \
    -d "{\"customer\":{\"fullName\":\"Usuario $i\",\"email\":\"usuario$i@test.com\",\"documentType\":\"DNI\",\"documentNumber\":\"1234567$i\",\"age\":30},\"product\":{\"type\":\"VISA\",\"currency\":\"PEN\"}}"
done

# Verificar métricas
curl http://localhost:3000/metrics | findstr "card_requests"
curl http://localhost:3000/metrics | findstr "http_requests"

# Esperar a que Prometheus scrapee (15 segundos)
# Luego verificar Grafana: http://localhost:3002/d/io-cards-overview
```

## Scripts NPM Útiles

```bash
# Ver logs de servicios
npm run logs:issuer           # Logs de card-issuer
npm run logs:processor        # Logs de card-processor
npm run docker:logs           # Logs de todos los servicios

# Verificar base de datos
npm run db:check              # Listar tablas
npm run db:query              # Sesión interactiva psql

# Verificar métricas
curl http://localhost:3000/metrics  # Métricas de card-issuer
curl http://localhost:3001/metrics  # Métricas de card-processor

# Health checks
npm run health:check          # Verificar ambos servicios
```

## Acceso a Herramientas de Monitoreo

- **Grafana**: http://localhost:3002 (usuario: `admin`, password: `admin`)
- **Prometheus**: http://localhost:9090
- **card-issuer metrics**: http://localhost:3000/metrics
- **card-processor metrics**: http://localhost:3001/metrics

## Próximos Pasos de Mejora

1. **Corto Plazo:**
   - ✅ Fix métricas HTTP (implementar manual timing)
   - ✅ Agregar más métricas de negocio
   - ✅ Configurar alertas en Prometheus

2. **Mediano Plazo:**
   - 🔄 Agregar Grafana Loki para logs centralizados
   - 🔄 Configurar dashboards de Loki en Grafana
   - 🔄 Correlacionar logs con métricas por timestamps

3. **Largo Plazo:**
   - 📋 Evaluar OpenTelemetry para tracing distribuido
   - 📋 Considerar ELK stack si escala significativamente
   - 📋 Implementar alertas proactivas basadas en SLOs
