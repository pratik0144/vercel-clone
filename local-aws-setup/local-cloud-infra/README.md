# Local Cloud Infrastructure (`local-cloud-infra`)

Standalone, 100% open-source, multi-arch (ARM64 + AMD64), account-free local AWS/Cloudflare-equivalent cloud stack running on Docker Compose (`local-cloud-net`).

Common app dev ports (`3000`, `3001`, `3002`, `5173`, `8000`) are kept completely free for your application services.

> **PostgreSQL Port Note:** Because local host port `5432` was in use by Homebrew `postgresql@18`, the container maps `127.0.0.1:5433 -> 5432` on the host, while keeping `postgres:5432` on the internal `local-cloud-net` network.

## Lifecycle Commands

Run from inside `local-cloud-infra/` (or pass `-f local-cloud-infra/docker-compose.yml` from the repo root):

```bash
# Build worker image and start all services in the background
docker compose up -d --build

# Check container status and healthchecks
docker compose ps

# Stop containers (preserves volumes/data)
docker compose stop

# Stop and remove containers + network (preserves named volumes)
docker compose down

# Full reset: stop and remove containers, network, AND persistent volumes
docker compose down -v
```

## Service Summary

| Service (Cloud Equivalent) | Host Endpoint | Internal Docker Endpoint (`local-cloud-net`) | Web UI | Credentials / Defaults |
| --- | --- | --- | --- | --- |
| **SeaweedFS** (S3 / R2) | `http://localhost:8333` | `http://seaweedfs:8333` | Admin: `http://localhost:23646`<br>Filer: `http://localhost:8888`<br>Master: `http://localhost:9333` | Key: `localadmin` / `localsecret123`<br>Bucket: `deployments` |
| **ElasticMQ** (SQS) | `http://localhost:9324` | `http://elasticmq:9324` | `http://localhost:9325` | Queues: `deployment-queue` (300s visibility, 20s long poll), `deployment-dlq` (maxReceiveCount=3)<br>Dummy keys (`x` / `x`), region `elasticmq` |
| **EC2 Workers ×3** (Build Sandboxes) | `docker exec ec2-worker-{1..3} ...` | `ec2-worker-1`, `ec2-worker-2`, `ec2-worker-3` | — | Node v22 (`node:22-alpine`), `git`, `bash`, `curl`; `/workspace`; 1 CPU, 2 GB RAM cap each |
| **Redis** (ElastiCache) | `redis://localhost:6379` | `redis://redis:6379` | RedisInsight: `http://localhost:5540` | No auth (`--appendonly yes`) |
| **PostgreSQL** (RDS) | `postgresql://cloudadmin:cloudpass@localhost:5433/cloud_local` | `postgresql://cloudadmin:cloudpass@postgres:5432/cloud_local` | Adminer: `http://localhost:8081` | User: `cloudadmin`, Pass: `cloudpass`, DB: `cloud_local` |
| **Dozzle** (CloudWatch Logs) | — | `http://dozzle:8080` | `http://localhost:9999` | Live container logs (read-only Docker socket) |

## SDK Client Initialization Snippets

### S3 / R2 Client (`@aws-sdk/client-s3`)

```ts
import { S3Client } from "@aws-sdk/client-s3";

export const s3Client = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT ?? "http://localhost:8333",
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "localadmin",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "localsecret123",
  },
});
```

### SQS Client (`@aws-sdk/client-sqs`)

```ts
import { SQSClient } from "@aws-sdk/client-sqs";

export const sqsClient = new SQSClient({
  region: process.env.SQS_REGION ?? "elasticmq",
  endpoint: process.env.SQS_ENDPOINT ?? "http://localhost:9324",
  credentials: {
    accessKeyId: process.env.SQS_ACCESS_KEY_ID ?? "x",
    secretAccessKey: process.env.SQS_SECRET_ACCESS_KEY ?? "x",
  },
});

// Queue URL for host services:
//   http://localhost:9324/000000000000/deployment-queue
// Queue URL for containers on local-cloud-net:
//   http://elasticmq:9324/000000000000/deployment-queue
```
