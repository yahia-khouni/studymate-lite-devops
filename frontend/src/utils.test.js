import { describe, expect, test } from 'vitest';
import { groupByCourse, progress } from './utils.js';

describe('progress', () => {
  test('is 0 for an empty list', () => expect(progress([])).toBe(0));
  test('computes the completed percentage', () => {
    expect(progress([{ done: true }, { done: false }, { done: false }])).toBe(33);
  });
});

describe('groupByCourse', () => {
  test('groups and sorts by course', () => {
    const groups = groupByCourse([
      { id: 1, course: 'DevOps' },
      { id: 2, course: 'Android' },
      { id: 3, course: 'DevOps' },
    ]);
    expect(groups.map((g) => g.course)).toEqual(['Android', 'DevOps']);
    expect(groups[1].tasks).toHaveLength(2);
  });
});
