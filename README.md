# StudyMate Lite — Mini-projet DevOps

[![CI/CD](https://github.com/yahia-khouni/studymate-lite-devops/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/yahia-khouni/studymate-lite-devops/actions/workflows/ci-cd.yml)

Application 3-tiers de planification de révisions (version allégée de mon projet **StudyMate**) utilisée comme support pour
appliquer toute la chaîne DevOps vue dans les labs : **Git/GitHub → Pull Requests → CI/CD GitHub Actions → Docker →
Kubernetes → Monitoring Prometheus/Grafana**.

> **Pourquoi une version « Lite » ?** Le projet StudyMate complet dépend de MySQL, Redis, ChromaDB, d’un service mail et
> d’API d’IA (clés privées). Le Lab 5 demande explicitement *React + API Node.js + PostgreSQL* : j’ai donc extrait le cœur
> fonctionnel (gestion de tâches de révision par cours) dans une application légère, testable et facilement orchestrable.

## Architecture

```
            ┌────────────── Kubernetes (Minikube) / docker compose ──────────────┐
 navigateur │  frontend (React + nginx)  ──/api──▶  backend (Node/Express)  ──▶  postgres:15
 :30080 ───▶│  Deployment x2, NodePort         Deployment x2, ClusterIP        Deployment + PVC
            │                                     │ /metrics                                 │
            └─────────────────────────────────────┼──────────────────────────────────────────┘
                                                  ▼
                           Prometheus  ──▶  Grafana (dashboard provisionné)
                           (+ node-exporter, nginx-exporter, règles d’alerte)
```

| Tier | Techno | Dossier |
|---|---|---|
| Frontend | React 18 + Vite, servi par nginx (reverse proxy `/api`) | `frontend/` |
| Backend | Node.js 20 + Express, `pg`, `prom-client` | `backend/` |
| Base de données | PostgreSQL 15 (image officielle) | `k8s/postgres.yaml` |
| CI/CD | GitHub Actions | `.github/workflows/ci-cd.yml` |
| Orchestration | Kubernetes (Minikube en local, kind dans la CI) | `k8s/` |
| Monitoring | Prometheus + Grafana + exporters | `monitoring/` |

API : `GET /api/health` · `GET /api/info` (pod + version) · `GET|POST /api/tasks` · `PATCH|DELETE /api/tasks/:id` · `GET /metrics`

---

## Correspondance avec les labs

### Lab 1 — Gestion de versions avec Git & GitHub
- Dépôt initialisé localement, historique en commits atomiques (*conventional commits*) : `git log --oneline`.
- Staging sélectif (`git add <fichier>`), comparaison (`git diff`), historique (`git log`, onglet *Commits* GitHub).
- Branches : création / publication / suppression côté serveur / `git fetch --prune` → voir [`docs/lab1-branches-output.txt`](docs/lab1-branches-output.txt).
- Branche `release` créée depuis GitHub puis récupérée localement ; **release `v1.1`** taguée.

### Lab 2 — Pull Requests
- Issue **#1** « Add Prometheus & Grafana monitoring » → branche `feature/monitoring` → **PR #3** avec `Fixes #1`.
- Revue (commentaires), CI exécutée sur la PR, *merge commit* → l’issue #1 est fermée automatiquement.
- Bug réel trouvé pendant les tests Kubernetes → issue **#5** → branche `fix/pg-pool-crash` → **PR #6** (`Fixes #5`).
- **Règle de protection** sur `main` : PR obligatoire + *status check* `Test` obligatoire avant merge.

### Lab 3 — Pipeline CI/CD (GitHub Actions)
Déclenché sur `push` vers `main` (et sur chaque PR pour les tests) :
1. **Test** : `npm ci` + tests unitaires backend (Jest/Supertest, ~96 % de couverture) et frontend (Vitest) + build.
2. **Build** (`needs: test`) : construction des images Docker backend & frontend, tag `${{ github.sha }}` + `latest`,
   push sur **GitHub Container Registry** (`GITHUB_TOKEN`, aucun secret à gérer). Push Docker Hub optionnel si les secrets
   `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` existent.
3. **Deploy** (`needs: build`) : cluster Kubernetes éphémère (kind), `kubectl apply -f k8s/`, `kubectl set image` sur
   l’image du commit (rolling update), attente du rollout, **smoke tests** HTTP, test de scaling à 3 réplicas.
4. **Deploy Azure** (optionnel) : job `azure/webapps-deploy` activé dès que `AZURE_CREDENTIALS` + `AZURE_WEBAPP_NAME` sont configurés.

### Lab 4 — Azure Web App
Le job `deploy-azure` déploie l’image dans le *slot* `staging` d’une Web App ; le swap staging → production et
l’autoscaling se font ensuite depuis le portail (cf. Lab 4). Désactivé par défaut (pas d’abonnement Azure configuré).

### Lab 5 — Déploiement orchestré d’une application 3-tiers
Voir la section [Kubernetes](#kubernetes-minikube) : Deployments + Services pour les 3 tiers, Secret/ConfigMap, PVC,
probes readiness/liveness, `RollingUpdate` avec `maxUnavailable: 0` + hook `preStop`, scaling, rolling update et self-healing.
Résultats réels (Minikube) dans [`docs/lab5-k8s-output.txt`](docs/lab5-k8s-output.txt) : **80/80 requêtes HTTP 200 pendant le
rolling update v1→v2**, rollback, pod supprimé recréé, données conservées après suppression du pod PostgreSQL.

### Lab 6 — Monitoring Prometheus & Grafana
`docker compose up -d` lance aussi Prometheus, Grafana, node-exporter et nginx-exporter. Grafana est **provisionné
automatiquement** (data source + dashboard *StudyMate Lite*). Le backend expose des métriques métier
(`http_requests_total`, `http_request_duration_seconds`, `studymate_tasks_created_total`) + métriques Node.js.

---

## Lancer le projet

### 1. En local avec Docker Compose (app + monitoring)
```powershell
docker compose up -d --build
```
| Service | URL |
|---|---|
| Application | http://localhost:8080 |
| API | http://localhost:5000/api/health |
| Prometheus | http://localhost:9090 (Status → Targets) |
| Grafana | http://localhost:3000 — `admin` / `admin` → Dashboards → StudyMate |

Générer du trafic pour le dashboard :
```powershell
1..200 | % { Invoke-RestMethod http://localhost:8080/api/tasks | Out-Null }
```

### Kubernetes (Minikube)
```powershell
minikube start --driver=docker
# construire les images directement dans le cluster
minikube image build -t ghcr.io/yahia-khouni/studymate-lite-backend:latest backend
minikube image build -t ghcr.io/yahia-khouni/studymate-lite-frontend:latest frontend
kubectl apply -f k8s/
kubectl get pods,svc
minikube service frontend --url        # ouvre l'app (NodePort 30080)
```

Démonstrations d’orchestration :
```powershell
# Scalabilité
kubectl scale deployment backend --replicas=3
kubectl get pods -l tier=backend -o wide

# Self-healing : supprimer un pod -> Kubernetes le recrée
kubectl delete pod -l tier=backend --wait=false; kubectl get pods -w

# Rolling update : nouvelle version sans interruption
kubectl set env deployment/backend APP_VERSION=v2
kubectl rollout status deployment/backend
kubectl rollout history deployment/backend
kubectl rollout undo deployment/backend      # rollback
```
Dans l’UI, la carte **Pod backend** affiche le pod qui a répondu (cliquer ↻ pour voir le load-balancing) et la carte
**Version** passe de `v1` à `v2` pendant le rolling update.

---

## Structure
```
backend/            API Express (src/), tests Jest (tests/), Dockerfile
frontend/           React + Vite, nginx.conf.template, Dockerfile multi-stage
k8s/                postgres.yaml, backend.yaml, frontend.yaml
monitoring/         prometheus.yml, alert.rules.yml, grafana/ (provisioning + dashboard)
.github/workflows/  ci-cd.yml
docs/               sorties de commandes pour le rapport
docker-compose.yml  stack complète (3 tiers + monitoring)
```
