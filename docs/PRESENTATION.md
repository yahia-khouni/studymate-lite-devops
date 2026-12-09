# Presentation script — DevOps mini-project validation (≈ 10–15 min)

Repository: https://github.com/yahia-khouni/studymate-lite-devops

## 0. Before the call (5 min ahead)
```powershell
cd C:\Users\medya\projects\devOps-project
docker compose up -d                 # app + Prometheus + Grafana
minikube start                        # Kubernetes cluster
kubectl get pods                      # everything should be Running
```
Tabs to open: GitHub (repo, Actions, PR #3, Issues), http://localhost:8080, http://localhost:9090/targets,
http://localhost:3000 (StudyMate dashboard), a terminal.

## 1. Introduction (1 min)
- Application: **StudyMate Lite**, a study planner, a lighter version of my StudyMate project.
- 3 tiers: **React (nginx) → Node.js/Express API → PostgreSQL**.
- Goal: apply the whole DevOps chain from the labs: versioning → PRs → CI/CD → containers → orchestration → monitoring.
- Show the architecture diagram in the README.

## 2. Lab 1 — Git (1–2 min)
- `git log --oneline --graph`: small focused commits, *conventional commit* messages, PR merge commits.
- Branches: `feature/monitoring`, `docs/readme`, `release`; create/delete/prune demonstration (`docs/lab1-branches-output.txt`).
- Release **v1.1** (*Releases* / *Tags* tab).

## 3. Lab 2 — Pull requests (1–2 min)
- Issue #1 → PR #3 (`Fixes #1`) → review + green CI on the PR → merge commit → issue closed automatically.
- **Story to tell**: while testing persistence on Kubernetes (deleting the PostgreSQL pod), all 3 backend pods
  crashed (`RESTARTS 1`) and the rolling update gave 2 errors (502) out of 60. Analysis → issue #5 → fix (`pool.on('error')`,
  `preStop` hook) → PR #6 + unit test → green CI → merge → re-test: 80/80 returned 200, 0 restarts. That is the DevOps loop.
- Settings → Branches: protection rule on `main` (PR required + `Test` check required).

## 4. Lab 3 — CI/CD with GitHub Actions (2–3 min)
- Open `.github/workflows/ci-cd.yml`, then the **Actions** tab → latest green run.
- `test → build → deploy` chained with `needs:`; pull requests only run the tests.
- Images tagged with the commit SHA + `latest`, pushed to **GHCR** (*Packages* tab) with `GITHUB_TOKEN`
  (no secret in plain text). Docker Hub and Azure can be enabled with secrets (lab variant).
- Deploy job: throwaway kind cluster → `kubectl apply` → `kubectl set image` (rolling update) → smoke tests → scaling.

## 5. Lab 5 — Kubernetes (3–4 min) ← the heart of the project
```powershell
kubectl get deploy,pods,svc,pvc
minikube service frontend --url          # open the app, add a task
```
- **Scaling**: `kubectl scale deployment backend --replicas=3` then `kubectl get pods -l tier=backend`.
  In the app, click ↻: the *Backend pod* card changes → load balancing by the Service.
- **Self-healing**: `kubectl delete pod <a-backend-pod>` → `kubectl get pods`: recreated automatically.
- **Rolling update**: `kubectl set env deployment/backend APP_VERSION=v2`; `kubectl rollout status deployment/backend`
  → the *Version* card switches to v2 with no downtime (`maxUnavailable: 0`, readiness probe).
- **Rollback**: `kubectl rollout undo deployment/backend`.
- Persistence: delete the postgres pod → the tasks are still there (PVC).

## 6. Lab 6 — Monitoring (2 min)
- Prometheus → *Status → Targets*: backend, nginx-exporter, node-exporter, prometheus all **UP**.
- Generate traffic: `1..300 | % { Invoke-RestMethod http://localhost:8080/api/tasks | Out-Null }`
- Grafana → **StudyMate Lite** dashboard: req/s per route, p95 latency, 5xx error rate, Node.js memory,
  host CPU/RAM, nginx connections.
- Alert rules (`monitoring/alert.rules.yml`): `BackendDown`, `HighErrorRate` → *Alerts* in Prometheus.
  Demo: `docker stop studymate-backend` → the *BackendDown* alert goes to *Firing* after 30 s → `docker start studymate-backend`.

## 7. Lab 4 — Azure (30 s)
- No Azure subscription set up: the `deploy-azure` job is ready (`staging` slot + `azure/webapps-deploy`) and
  turns on once `AZURE_CREDENTIALS` and `AZURE_WEBAPP_NAME` are added. Explain slots / swap / autoscaling.

## Likely questions
- **Why Kubernetes and not just docker compose?** Orchestration: scaling, self-healing, rolling updates, probes.
- **Readiness vs liveness?** Readiness = may receive traffic (DB reachable); liveness = restart it if it is stuck.
- **Why `Recreate` for PostgreSQL?** Only one pod may write to the RWO volume.
- **How are secrets handled?** A K8s Secret for the DB; `GITHUB_TOKEN`/GitHub secrets in CI, never in the code.
- **Why tag with the SHA?** Traceability and exact rollback; `latest` alone is not reproducible.
- **How does CI deploy to a local cluster?** It creates a throwaway kind cluster to validate the deployment; in
  production you would use a kubeconfig/AKS stored as a secret.
