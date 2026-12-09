# Script de présentation — Validation Mini-projet DevOps (≈ 10–15 min)

Dépôt : https://github.com/yahia-khouni/studymate-lite-devops

## 0. Avant la visio (5 min avant)
```powershell
cd C:\Users\medya\projects\devOps-project
docker compose up -d                 # app + Prometheus + Grafana
minikube start                        # cluster Kubernetes
kubectl get pods                      # tout doit être Running
```
Onglets à ouvrir : GitHub (repo, Actions, PR #3, Issues), http://localhost:8080, http://localhost:9090/targets,
http://localhost:3000 (dashboard StudyMate), terminal.

## 1. Introduction (1 min)
- Application : **StudyMate Lite**, planificateur de révisions, version allégée de mon projet StudyMate.
- 3 tiers : **React (nginx) → API Node.js/Express → PostgreSQL**.
- Objectif : appliquer toute la chaîne DevOps des labs : versioning → PR → CI/CD → conteneurs → orchestration → monitoring.
- Montrer le schéma d’architecture du README.

## 2. Lab 1 — Git (1–2 min)
- `git log --oneline --graph` : commits atomiques, messages *conventional commits*, merge commits des PR.
- Branches : `feature/monitoring`, `docs/readme`, `release` ; démonstration création/suppression/prune (`docs/lab1-branches-output.txt`).
- Release **v1.1** (onglet *Releases* / *Tags*).

## 3. Lab 2 — Pull Requests (1–2 min)
- Issue #1 → PR #3 (`Fixes #1`) → revue + CI verte sur la PR → merge commit → issue fermée automatiquement.
- **Histoire à raconter** : en testant la persistance sur Kubernetes (suppression du pod PostgreSQL), les 3 pods backend
  ont crashé (`RESTARTS 1`) et le rolling update donnait 2 erreurs 502/60. Analyse → issue #5 → fix (`pool.on('error')`,
  hook `preStop`) → PR #6 + test unitaire → CI verte → merge → re-test : 80/80 en 200, 0 restart. C’est la boucle DevOps.
- Settings → Branches : règle de protection sur `main` (PR obligatoire + check `Test` obligatoire).

## 4. Lab 3 — CI/CD GitHub Actions (2–3 min)
- Ouvrir `.github/workflows/ci-cd.yml` puis l’onglet **Actions** → dernier run vert.
- Enchaînement `test → build → deploy` grâce à `needs:` ; les PR n’exécutent que les tests.
- Images taguées avec le SHA du commit + `latest`, poussées sur **GHCR** (onglet *Packages*) avec `GITHUB_TOKEN`
  (aucun secret en clair). Docker Hub et Azure activables par secrets (variante du lab).
- Job Deploy : cluster kind éphémère → `kubectl apply` → `kubectl set image` (rolling update) → smoke tests → scaling.

## 5. Lab 5 — Kubernetes (3–4 min) ← cœur du projet
```powershell
kubectl get deploy,pods,svc,pvc
minikube service frontend --url          # ouvrir l'app, ajouter une tâche
```
- **Scalabilité** : `kubectl scale deployment backend --replicas=3` puis `kubectl get pods -l tier=backend`.
  Dans l’app, cliquer ↻ : la carte *Pod backend* change → load balancing par le Service.
- **Self-healing** : `kubectl delete pod <un-pod-backend>` → `kubectl get pods` : recréé automatiquement.
- **Rolling update** : `kubectl set env deployment/backend APP_VERSION=v2` ; `kubectl rollout status deployment/backend`
  → la carte *Version* passe à v2 sans coupure (`maxUnavailable: 0`, readiness probe).
- **Rollback** : `kubectl rollout undo deployment/backend`.
- Persistance : supprimer le pod postgres → les tâches restent (PVC).

## 6. Lab 6 — Monitoring (2 min)
- Prometheus → *Status → Targets* : backend, nginx-exporter, node-exporter, prometheus **UP**.
- Générer du trafic : `1..300 | % { Invoke-RestMethod http://localhost:8080/api/tasks | Out-Null }`
- Grafana → dashboard **StudyMate Lite** : req/s par route, latence p95, taux d’erreurs 5xx, mémoire Node.js,
  CPU/RAM de l’hôte, connexions nginx.
- Règles d’alerte (`monitoring/alert.rules.yml`) : `BackendDown`, `HighErrorRate` → *Alerts* dans Prometheus.
  Démo : `docker stop studymate-backend` → alerte *BackendDown* passe en *Firing* après 30 s → `docker start studymate-backend`.

## 7. Lab 4 — Azure (30 s)
- Pas d’abonnement Azure configuré : le job `deploy-azure` est prêt (slot `staging` + `azure/webapps-deploy`) et
  s’active en ajoutant `AZURE_CREDENTIALS` et `AZURE_WEBAPP_NAME`. Expliquer slots / swap / autoscaling.

## Questions probables
- **Pourquoi Kubernetes et pas seulement docker compose ?** Orchestration : scaling, self-healing, rolling update, probes.
- **Différence readiness / liveness ?** Readiness = recevoir du trafic (DB joignable) ; liveness = redémarrer si bloqué.
- **Pourquoi `Recreate` pour PostgreSQL ?** Un seul pod doit écrire sur le volume RWO.
- **Comment les secrets sont gérés ?** Secret K8s pour la DB ; `GITHUB_TOKEN`/secrets GitHub dans la CI, jamais dans le code.
- **Pourquoi taguer avec le SHA ?** Traçabilité et rollback exact ; `latest` seul n’est pas reproductible.
- **Comment la CI déploie sur un cluster local ?** Elle crée un cluster kind éphémère pour valider le déploiement ; en
  production on utiliserait un kubeconfig/AKS en secret.
