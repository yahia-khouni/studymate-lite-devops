import { useEffect, useState } from 'react';
import { groupByCourse, progress } from './utils.js';

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [info, setInfo] = useState(null);
  const [health, setHealth] = useState(null);
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('DevOps');
  const [error, setError] = useState('');

  const refresh = async () => {
    try {
      setError('');
      const [t, i, h] = await Promise.all([
        api('/tasks'),
        api('/info'),
        fetch('/api/health').then((r) => r.json()),
      ]);
      setTasks(t);
      setInfo(i);
      setHealth(h);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const add = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await api('/tasks', { method: 'POST', body: JSON.stringify({ title, course }) });
      setTitle('');
      refresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggle = async (t) => {
    await api(`/tasks/${t.id}`, { method: 'PATCH', body: JSON.stringify({ done: !t.done }) });
    refresh();
  };

  const remove = async (t) => {
    await api(`/tasks/${t.id}`, { method: 'DELETE' });
    refresh();
  };

  const pct = progress(tasks);

  return (
    <div className="page">
      <header>
        <div>
          <h1>StudyMate <span>Lite</span></h1>
          <p className="sub">Planificateur de révisions · React → Node.js → PostgreSQL</p>
        </div>
        <button className="ghost" onClick={refresh} title="Recharger (montre quel pod répond)">↻</button>
      </header>

      <section className="status">
        <div>
          <label>Pod backend</label>
          <strong>{info?.hostname ?? '…'}</strong>
        </div>
        <div>
          <label>Version</label>
          <strong className="version">{info?.version ?? '…'}</strong>
        </div>
        <div>
          <label>Base de données</label>
          <strong className={health?.db === 'up' ? 'ok' : 'ko'}>{health?.db ?? '…'}</strong>
        </div>
        <div>
          <label>Progression</label>
          <strong>{pct}%</strong>
        </div>
      </section>

      <div className="bar"><div style={{ width: `${pct}%` }} /></div>

      <form onSubmit={add}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nouvelle tâche, ex. « Réviser Kubernetes »"
          maxLength={200}
        />
        <select value={course} onChange={(e) => setCourse(e.target.value)}>
          <option>DevOps</option>
          <option>Cloud Computing</option>
          <option>Sécurité</option>
          <option>Android</option>
          <option>Deep Learning</option>
        </select>
        <button type="submit">Ajouter</button>
      </form>

      {error && <p className="error">⚠ {error}</p>}

      {tasks.length === 0 && !error && <p className="empty">Aucune tâche pour l’instant.</p>}

      {groupByCourse(tasks).map((g) => (
        <section key={g.course} className="group">
          <h2>{g.course}</h2>
          <ul>
            {g.tasks.map((t) => (
              <li key={t.id} className={t.done ? 'done' : ''}>
                <label>
                  <input type="checkbox" checked={t.done} onChange={() => toggle(t)} />
                  <span>{t.title}</span>
                </label>
                <button className="ghost" onClick={() => remove(t)} aria-label="Supprimer">✕</button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <footer>Mini-projet DevOps · Git · GitHub Actions · Docker · Kubernetes · Prometheus/Grafana</footer>
    </div>
  );
}
