/** In-memory task store, used by the unit tests (and as a fallback without a DB). */
function createMemoryRepo() {
  let tasks = [];
  let nextId = 1;

  return {
    async ping() {
      return true;
    },
    async list() {
      return [...tasks].sort((a, b) => b.id - a.id);
    },
    async create({ title, course }) {
      const task = { id: nextId++, title, course, done: false, created_at: new Date().toISOString() };
      tasks.push(task);
      return task;
    },
    async update(id, { done }) {
      const task = tasks.find((t) => t.id === id);
      if (!task) return null;
      task.done = done;
      return task;
    },
    async remove(id) {
      const before = tasks.length;
      tasks = tasks.filter((t) => t.id !== id);
      return tasks.length < before;
    },
  };
}

module.exports = { createMemoryRepo };
