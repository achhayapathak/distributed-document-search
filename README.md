# Distributed Document Search Service

A working prototype of a distributed document search service demonstrating enterprise-grade architectural patterns including multi-tenancy, async processing, caching, and full-text search.

## Architecture

![Architecture Diagram](./diagram.png)

```
User → Express App (simulates API Gateway with rate limiting + auth)
     ├── POST /documents → S3 (local FS) → PostgreSQL → RabbitMQ → 202 Accepted
     │                                                       ↓
     │                                              Background Worker
     │                                              (text extraction → ES indexing)
     │
     ├── GET /search?q=... → Redis Cache → Elasticsearch → 200 OK
     │
     ├── GET /documents/:id → Redis Cache → PostgreSQL → 200 OK (presigned URL)
     │
     └── DELETE /documents/:id → S3 + PostgreSQL + ES + Redis → 204 No Content
```

### Components

| Component | Implementation | Purpose |
|-----------|---------------|---------|
| **PostgreSQL** | Docker (real) | Document metadata, tenant data (source of truth) |
| **Elasticsearch** | Docker (real) | Full-text search with tenant isolation, fuzzy search, highlighting |
| **Redis** | Docker (real) | Distributed cache with short TTL for search results and documents |
| **RabbitMQ** | Docker (real) | Async document processing queue |
| **S3** | Simulated (local FS) | Document file storage |
| **CloudFront/CDN** | Simulated | File serving endpoint |
| **API Gateway** | Simulated | Express middleware (rate limiting, tenant auth) |

## Quick Start

### Prerequisites
- Node.js 18+
- Docker & Docker Compose

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Start infrastructure services
docker-compose up -d

# 3. Run database migrations
npx prisma migrate dev

# 4. Start the development server
npm run dev
```

The server starts at `http://localhost:3000`.

## API Endpoints

### Health Check
```bash
GET /health
```

### Tenant Management
```bash
# Create a tenant
curl -X POST http://localhost:3000/tenants \
  -H "Content-Type: application/json" \
  -d '{"name": "Acme Corp"}'

# List tenants
curl http://localhost:3000/tenants
```

### Document Ingestion (POST /documents)
```bash
curl -X POST http://localhost:3000/documents \
  -H "X-Tenant-ID: <tenant-id>" \
  -F "title=My Document" \
  -F "file=@./path/to/document.txt"

# Returns 202 Accepted — processing happens asynchronously via RabbitMQ
```

### Search (GET /search)
```bash
curl "http://localhost:3000/search?q=search+query&page=1&pageSize=10" \
  -H "X-Tenant-ID: <tenant-id>"

# Features: fuzzy search, relevance ranking, highlighting, pagination
# Caching: Results cached in Redis (60s TTL)
```

### Document Retrieval (GET /documents/:id)
```bash
curl http://localhost:3000/documents/<doc-id> \
  -H "X-Tenant-ID: <tenant-id>"

# Returns metadata + presigned URL for file download
```

### Document Deletion (DELETE /documents/:id)
```bash
curl -X DELETE http://localhost:3000/documents/<doc-id> \
  -H "X-Tenant-ID: <tenant-id>"

# Returns 204 No Content — removes from S3, PostgreSQL, Elasticsearch, and Redis
```

## Multi-Tenancy

- All API routes require `X-Tenant-ID` header
- Tenant is validated against the database
- Elasticsearch queries are filtered by `tenantId` for data isolation
- Redis cache keys are namespaced by tenant
- Per-tenant rate limiting (60 req/min per tenant)
## Blue-Green Deployment

This project uses Docker Compose to run two instances of the backend application (`api-blue` and `api-green`) and an Nginx load balancer to distribute traffic.

By default, Nginx directs traffic to `api-blue`.

To perform a blue-green deployment (e.g., after deploying a new version to `api-green`):
1. Ensure both instances are running (`docker-compose up -d --build api-green`).
2. Run the deployment script to switch traffic:
   ```bash
   ./deploy.sh
   ```
3. Nginx will be reloaded and traffic will seamlessly switch to the new active environment without dropping requests.

## Infrastructure

### Docker Services
```bash
docker-compose up -d     # Start all services
docker-compose ps        # Check status
docker-compose down      # Stop all services
```

| Service | Port | Management UI |
|---------|------|---------------|
| PostgreSQL | 5433 | - |
| Elasticsearch | 9200 | http://localhost:9200 |
| Redis | 6379 | - |
| RabbitMQ | 5672 | http://localhost:15672 (ds_user/ds_password) |

## Project Structure

```
src/
├── config/              # Service clients & configuration
│   ├── env.ts           # Environment variables (Zod validated)
│   ├── logger.ts        # Winston logger
│   ├── prisma.ts        # Prisma client with PG adapter
│   ├── elasticsearch.ts # ES client + index initialization
│   ├── redis.ts         # Redis client with retry strategy
│   └── rabbitmq.ts      # RabbitMQ connection & queue management
├── controllers/         # Request handlers
│   ├── document.controller.ts
│   ├── search.controller.ts
│   ├── tenant.controller.ts
│   └── health.controller.ts
├── middlewares/          # Express middleware
│   ├── tenantResolver.ts   # Validates X-Tenant-ID header
│   ├── rateLimit.ts        # Global + per-tenant rate limiting
│   ├── errorHandler.ts     # Centralized error handling
│   └── requestLogger.ts    # HTTP request logging
├── routes/              # Route definitions
│   ├── document.route.ts
│   ├── search.route.ts
│   ├── tenant.route.ts
│   ├── files.route.ts
│   └── health.route.ts
├── services/            # Business logic
│   ├── document.service.ts  # CRUD operations
│   ├── search.service.ts    # ES search with caching
│   ├── storage.service.ts   # S3 simulation
│   └── worker.service.ts    # RabbitMQ consumer
├── utils/
│   └── ApiError.ts
├── app.ts               # Express app setup
└── server.ts            # Bootstrap & graceful shutdown
```
