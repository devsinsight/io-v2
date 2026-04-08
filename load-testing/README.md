# Load Testing - IO Cards System

Scripts de pruebas de carga usando k6 para el sistema de emisión de tarjetas.

## Prerequisitos

```bash
# Instalar k6
# macOS
brew install k6

# Linux
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6

# Windows
choco install k6
```

## Estructura

```
load-testing/
├── scenarios/
│   ├── smoke.js       # Smoke test (10 VUs, 1 min)
│   ├── load.js        # Load test (100 VUs, 5 min)
│   └── stress.js      # Stress test (500 VUs, 5 min)
├── utils/
│   └── payload-generator.js  # Generador de payloads con randomness controlada
└── README.md
```

## Escenarios de Prueba

### 1. Smoke Test (`smoke.js`)

**Propósito**: Verificación básica de funcionamiento sin errores.

**Características**:
- 10 usuarios virtuales
- Duración: 1 minuto
- Sin forzar errores
- Sin duplicados intencionales

**Ejecutar**:
```bash
cd io-v2
npm run test:smoke

# O directamente con k6
cd load-testing
k6 run scenarios/smoke.js

# Con URL custom
k6 run --env BASE_URL=http://localhost:3000 scenarios/smoke.js
```

**Thresholds**:
- p95 response time < 1000ms
- Error rate < 10%

### 2. Load Test (`load.js`)

**Propósito**: Simular carga normal de producción.

**Características**:
- Ramp up progresivo hasta 100 VUs
- Duración: 5 minutos
- 10% de requests con `forceError: true`
- 5% de intentos de duplicados
- Verificación ocasional de health endpoint

**Ejecutar**:
```bash
npm run test:load

# O con k6
k6 run scenarios/load.js

# Con seed custom para reproducibilidad
k6 run --env K6_SEED=54321 scenarios/load.js
```

**Stages**:
1. 0 → 20 VUs en 1 min (warm up)
2. 20 → 100 VUs en 2 min (ramp up)
3. 100 VUs por 2 min (steady state)
4. 100 → 0 VUs en 1 min (ramp down)

**Thresholds**:
- p95 < 500ms
- p99 < 1000ms
- Error rate < 5%

### 3. Stress Test (`stress.js`)

**Propósito**: Encontrar los límites del sistema.

**Características**:
- Spike hasta 500 VUs
- Duración: 5 minutos
- 15% de requests con errores forzados
- 10% de duplicados
- Timeout más largo (20s)

**Ejecutar**:
```bash
npm run test:stress

# O con k6
k6 run scenarios/stress.js

# Con resultados en JSON
k6 run --out json=results.json scenarios/stress.js
```

**Stages**:
1. 0 → 50 VUs en 1 min
2. 50 → 200 VUs en 1 min
3. 200 → 500 VUs en 1 min (spike)
4. 500 VUs por 1 min (hold)
5. 500 → 0 VUs en 1 min

**Thresholds**:
- p95 < 2000ms (más permisivo)
- p99 < 5000ms
- Error rate < 20% (aceptable bajo stress extremo)

## Generador de Payloads

El generador (`utils/payload-generator.js`) crea payloads realistas con:

### Datos Generados

- **DNI**: 8 dígitos aleatorios (10000000-99999999)
- **Nombres**: Pool de 16 nombres peruanos comunes
- **Apellidos**: Pool de 14 apellidos peruanos comunes
- **Email**: Generado a partir de nombre + DNI
- **Edad**: 18-70 años
- **Moneda**: 70% PEN, 30% USD
- **forceError**: 10% probabilidad (configurable)
- **Duplicados**: 5% probabilidad (configurable)

### Randomness Controlada

```javascript
// Usar seed para reproducibilidad
const SEED = __ENV.K6_SEED || 12345;
randomSeed(SEED);
```

Esto permite:
- Tests reproducibles
- Debugging de issues específicos
- Comparación entre ejecuciones

## Métricas Reportadas

Cada scenario reporta:

### Métricas Estándar (k6)
- `http_req_duration`: Duración de requests HTTP
- `http_req_failed`: Rate de fallos HTTP
- `http_reqs`: Total de requests
- `vus`: Virtual users activos

### Métricas Custom
- `errors`: Rate de errores de validación
- `duplicate_requests`: Contador de duplicados intentados
- `error_requests`: Contador de requests con forceError
- `request_duration`: Trend de duración
- `timeouts`: Rate de timeouts (stress test)
- `success`: Rate de éxitos (stress test)

## Análisis de Resultados

### Grafana

Los resultados se reflejan en tiempo real en Grafana:

```bash
# Abrir Grafana
open http://localhost:3002

# Usuario: admin
# Password: admin
```

Dashboard: **IO Cards System - Overview**

Paneles relevantes para load testing:
- Request Rate
- Response Time Percentiles
- Card Requests Created
- Processing Success vs Failure
- DLQ Published

### Prometheus

Queries útiles para análisis:

```promql
# Request rate durante load test
rate(http_requests_total[1m])

# Response time p99
histogram_quantile(0.99, rate(http_request_duration_seconds_bucket[1m]))

# Error rate
rate(http_requests_total{status=~"5.."}[1m]) / rate(http_requests_total[1m])

# Cards issued rate
rate(cards_issued_total[1m])

# DLQ rate
rate(dlq_published_total[1m])
```

## Interpretación de Resultados

### Smoke Test
✅ **Éxito** si:
- Error rate < 10%
- p95 < 1000ms
- No hay crashes

### Load Test
✅ **Éxito** si:
- p95 < 500ms
- p99 < 1000ms
- Error rate < 5%
- Sistema estable durante 5 minutos

⚠️ **Revisar** si:
- Error rate > 5%
- p99 > 1000ms
- Degradación progresiva

### Stress Test
✅ **Éxito** si:
- Sistema no crashea
- Error rate < 20% (bajo 500 VUs)
- Recuperación exitosa en ramp down

⚠️ **Límite encontrado** si:
- Error rate > 30%
- Timeouts frecuentes
- p95 > 2000ms

## Best Practices

1. **Ejecutar en orden**: Smoke → Load → Stress
2. **Verificar estado inicial**:
   ```bash
   curl http://localhost:3000/health
   curl http://localhost:3001/health
   ```
3. **Monitorear durante ejecución**:
   - Grafana dashboard abierto
   - Docker stats: `docker stats`
4. **Limpiar entre tests**:
   ```bash
   # Reiniciar servicios si es necesario
   docker-compose restart card-issuer card-processor
   ```
5. **Usar seed consistente** para comparar resultados entre ejecuciones

## Troubleshooting

### Error: Connection refused
```bash
# Verificar que servicios estén running
docker-compose ps

# Ver logs
docker-compose logs card-issuer
```

### Alta tasa de errores
```bash
# Verificar Kafka
docker-compose logs kafka

# Verificar PostgreSQL
docker-compose logs postgres

# Ver métricas
curl http://localhost:3000/metrics
```

### Timeouts
- Incrementar timeout en script
- Verificar recursos del sistema
- Reducir número de VUs

## Variables de Entorno

```bash
# URL base del servicio
export BASE_URL=http://localhost:3000

# Seed para reproducibilidad
export K6_SEED=12345

# Ejecutar test
k6 run scenarios/load.js
```

## Resultados de Ejemplo

```
✓ status is 202 or 409
✓ response is valid JSON
✓ has required fields

checks.........................: 99.2%  ✓ 14880  ✗ 120
http_req_duration..............: avg=245ms  p(95)=478ms  p(99)=892ms
http_reqs......................: 5000   83.33/s
vus............................: 100    max
vus_max........................: 100    max
```

## Referencias

- [k6 Documentation](https://k6.io/docs/)
- [k6 Best Practices](https://k6.io/docs/testing-guides/test-types/)
- [Grafana Dashboards](http://localhost:3002)
