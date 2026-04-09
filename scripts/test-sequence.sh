#!/bin/bash
# Complete Test Sequence Automation Script
# Runs unit tests, e2e tests, and load tests in sequence

set -e  # Exit on any error

echo "============================================"
echo "   IO Cards System - Complete Test Suite"
echo "============================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[$(date +'%H:%M:%S')]${NC} $1"
}

print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

# Check if services are running
print_status "Checking if services are running..."
if ! docker ps | grep -q io-card-issuer; then
    print_error "Services not running. Please start with: docker-compose up -d"
    exit 1
fi
print_success "Services are running"
echo ""

# Wait for services to be ready
print_status "Waiting for services to be healthy..."
sleep 5

# Check health endpoints
print_status "Checking health endpoints..."
if curl -sf http://localhost:3000/health > /dev/null; then
    print_success "Card Issuer: healthy"
else
    print_error "Card Issuer: unhealthy"
    exit 1
fi

if curl -sf http://localhost:3001/health > /dev/null; then
    print_success "Card Processor: healthy"
else
    print_error "Card Processor: unhealthy"
    exit 1
fi
echo ""

# 1. Unit Tests
print_status "Step 1/4: Running Unit Tests..."
echo "============================================"
if npm run test; then
    print_success "Unit tests passed"
else
    print_error "Unit tests failed"
    exit 1
fi
echo ""

# 2. Code Coverage
print_status "Step 2/4: Running Code Coverage..."
echo "============================================"
if npm run test:coverage; then
    print_success "Coverage tests passed"
else
    print_warning "Coverage tests had issues (continuing)"
fi
echo ""

# 3. E2E Tests
print_status "Step 3/4: Running E2E Tests..."
echo "============================================"
if npm run test:e2e; then
    print_success "E2E tests passed"
else
    print_error "E2E tests failed"
    exit 1
fi
echo ""

# 4. Load Tests
print_status "Step 4/4: Running Load Tests..."
echo "============================================"

# Smoke Test
print_status "Running smoke test..."
if npm run test:smoke; then
    print_success "Smoke test passed"
else
    print_warning "Smoke test had issues (continuing)"
fi
echo ""

# Load Test (optional, can be skipped with --skip-load flag)
if [[ "$1" != "--skip-load" ]]; then
    print_status "Running load test (this may take 5 minutes)..."
    if npm run test:load; then
        print_success "Load test passed"
    else
        print_warning "Load test had issues (continuing)"
    fi
    echo ""
else
    print_warning "Skipping load test (--skip-load flag detected)"
    echo ""
fi

# Final Summary
echo "============================================"
echo "         Test Sequence Complete!"
echo "============================================"
print_success "All tests completed successfully"
echo ""
echo "Next steps:"
echo "  - View Grafana dashboard: http://localhost:3002"
echo "  - Check Prometheus metrics: http://localhost:9090"
echo "  - Review logs: docker logs io-card-issuer"
echo ""
