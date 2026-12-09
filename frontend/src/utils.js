/** Percentage of completed tasks, rounded. */
export function progress(tasks) {
  if (!tasks.length) return 0;
  return Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100);
}

/** Groups tasks by course name, courses sorted alphabetically. */
export function groupByCourse(tasks) {
  const groups = {};
  for (const t of tasks) (groups[t.course] ||= []).push(t);
  return Object.keys(groups)
    .sort()
    .map((course) => ({ course, tasks: groups[course] }));
}
