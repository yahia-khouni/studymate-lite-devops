# StudyMate Lite — DevOps mini-project

[![CI/CD](https://github.com/yahia-khouni/studymate-lite-devops/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/yahia-khouni/studymate-lite-devops/actions/workflows/ci-cd.yml)

A 3-tier study-planning application (a lighter version of my **StudyMate** project) used as the vehicle for
the whole DevOps chain covered in the labs: **Git/GitHub → Pull Requests → CI/CD with GitHub Actions → Docker →
Kubernetes → Prometheus/Grafana monitoring**.

> **Why a "Lite" version?** The full StudyMate project depends on MySQL, Redis, ChromaDB, a mail service and
> AI APIs (private keys). Lab 5 explicitly asks for *React + Node.js API + PostgreSQL*, so I extracted the functional
> core (study tasks managed per course) into a light application that is easy to test and to orchestrate.

## Architecture

```
            ┌────────────── Kubernetes (Minikube) / docker compose ──────────────┐
 browser    │  frontend (React + nginx)  ──/api──▶  backend (Node/Express)  ──▶  postgres:15
 :30080 ───▶│  Deployment x2, NodePort         Deployment x2, ClusterIP        Deployment + PVC
            │                                     │ /metrics                                 │
            └─────────────────────────────────────┼──────────────────────────────────────────┘
                                                  ▼
                           Prometheus  ──▶  Grafana (provisioned dashboard)
                           (+ node-exporter, nginx-exporter, alert rules)
```

| Tier | Technology | Folder |
|---|---|---|
| Frontend | React 18 + Vite, served by nginx (`/api` reverse proxy) | `frontend/` |
| Backend | Node.js 20 + Express, `pg`, `prom-client` | `backend/` |
| Database | PostgreSQL 15 (official image) | `k8s/postgres.yaml` |
| CI/CD | GitHub Actions | `.github/workflows/ci-cd.yml` |
| Orchestration | Kubernetes (Minikube locally, kind in CI) | `k8s/` |
| Monitoring | Prometheus + Grafana + exporters | `monitoring/` |

API: `GET /api/health` · `GET /api/info` (pod + version) · `GET|POST /api/tasks` · `PATCH|DELETE /api/tasks/:id` · `GET /metrics`

---

## How the labs map onto the project

### Lab 1 — Version control with Git & GitHub
- Repository initialised locally, history in small focused commits (*conventional commits*): `git log --oneline`.
- Selective staging (`git add <file>`), comparison (`git diff`), history (`git log`, GitHub *Commits* tab).
- Branches: create / publish / delete on the server / `git fetch --prune` → see [`docs/lab1-branches-output.txt`](docs/lab1-branches-output.txt).
- `release` branch created on GitHub then fetched locally; **release `v1.1`** tagged.

### Lab 2 — Pull requests
- Issue **#1** "Add Prometheus & Grafana monitoring" → branch `feature/monitoring` → **PR #3** with `Fixes #1`.
- Review (comments), CI run on the PR, *merge commit* → issue #1 closed automatically.
- Real bug found during the Kubernetes tests → issue **#5** → branch `fix/pg-pool-crash` → **PR #6** (`Fixes #5`).
- **Protection rule** on `main`: PR required + `Test` *status check* required before merging.

### Lab 3 — CI/CD pipeline (GitHub Actions)
Triggered on `push` to `main` (and on every PR for the tests):
1. **Test**: `npm ci` + backend unit tests (Jest/Supertest, ~96 % coverage) and frontend tests (Vitest) + build.
2. **Build** (`needs: test`): builds the backend & frontend Docker images, tags `${{ github.sha }}` + `latest`,
   pushes to **GitHub Container Registry** (`GITHUB_TOKEN`, no secret to manage). Optional Docker Hub push if the
   `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` secrets exist.
3. **Deploy** (`needs: build`): throwaway Kubernetes cluster (kind), `kubectl apply -f k8s/`, `kubectl set image` to
   the commit's image (rolling update), waits for the rollout, HTTP **smoke tests**, scaling test to 3 replicas.
4. **Deploy Azure** (optional): `azure/webapps-deploy` job, enabled once `AZURE_CREDENTIALS` + `AZURE_WEBAPP_NAME` are set.

### Lab 4 — Azure Web App
The `deploy-azure` job deploys the image to the `staging` *slot* of a Web App; the staging → production swap and
autoscaling are then done from the portal (see Lab 4). Disabled by default (no Azure subscription configured).

### Lab 5 — Orchestrated deployment of a 3-tier application
See the [Kubernetes](#kubernetes-minikube) section: Deployments + Services for the 3 tiers, Secret/ConfigMap, PVC,
readiness/liveness probes, `RollingUpdate` with `maxUnavailable: 0` + `preStop` hook, scaling, rolling update and self-healing.
Real results (Minikube) in [`docs/lab5-k8s-output.txt`](docs/lab5-k8s-output.txt): **80/80 requests returned HTTP 200 during the
v1→v2 rolling update**, rollback, deleted pod recreated, data kept after deleting the PostgreSQL pod.

### Lab 6 — Prometheus & Grafana monitoring
`docker compose up -d` also starts Prometheus, Grafana, node-exporter and nginx-exporter. Grafana is **provisioned
automatically** (data source + *StudyMate Lite* dashboard). The backend exposes application metrics
(`http_requests_total`, `http_request_duration_seconds`, `studymate_tasks_created_total`) + Node.js metrics.

---

## Running the project

### 1. Locally with Docker Compose (app + monitoring)
```powershell
docker compose up -d --build
```
| Service | URL |
|---|---|
| Application | http://localhost:8080 |
| API | http://localhost:5000/api/health |
| Prometheus | http://localhost:9090 (Status → Targets) |
| Grafana | http://localhost:3000 — `admin` / `admin` → Dashboards → StudyMate |

Generate traffic for the dashboard:
```powershell
1..200 | % { Invoke-RestMethod http://localhost:8080/api/tasks | Out-Null }
```

### Kubernetes (Minikube)
```powershell
minikube start --driver=docker
# build the images directly inside the cluster
minikube image build -t ghcr.io/yahia-khouni/studymate-lite-backend:latest backend
minikube image build -t ghcr.io/yahia-khouni/studymate-lite-frontend:latest frontend
kubectl apply -f k8s/
kubectl get pods,svc
minikube service frontend --url        # opens the app (NodePort 30080)
```

Orchestration demos:
```powershell
# Scaling
kubectl scale deployment backend --replicas=3
kubectl get pods -l tier=backend -o wide

# Self-healing: delete a pod -> Kubernetes recreates it
kubectl delete pod -l tier=backend --wait=false; kubectl get pods -w

# Rolling update: new version without downtime
kubectl set env deployment/backend APP_VERSION=v2
kubectl rollout status deployment/backend
kubectl rollout history deployment/backend
kubectl rollout undo deployment/backend      # rollback
```
In the UI, the **Backend pod** card shows which pod answered (click ↻ to see the load balancing) and the
**Version** card goes from `v1` to `v2` during the rolling update.

---

## Structure
```
backend/            Express API (src/), Jest tests (tests/), Dockerfile
frontend/           React + Vite, nginx.conf.template, multi-stage Dockerfile
k8s/                postgres.yaml, backend.yaml, frontend.yaml
monitoring/         prometheus.yml, alert.rules.yml, grafana/ (provisioning + dashboard)
.github/workflows/  ci-cd.yml
docs/               command outputs for the report, presentation script
docker-compose.yml  full stack (3 tiers + monitoring)
```
