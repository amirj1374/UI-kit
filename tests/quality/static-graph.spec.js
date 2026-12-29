import { expect, it } from 'vitest';
import { staticGraph } from '../../scripts/static-graph.mjs';

it('counts transitive, shared and cyclic JS imports once and excludes lazy dependencies', () => {
  const edges = { a: ['b', 'c'], b: ['c'], c: ['a'] };
  const graph = staticGraph(
    ['a'],
    (id) => id,
    (id) => [
      ...edges[id].map((name) => ({ kind: 'import-statement', path: './' + name })),
      { kind: 'dynamic-import', path: './lazy' },
      { kind: 'import-statement', path: 'vue' }
    ]
  );
  expect([...graph.files]).toEqual(['a', 'b', 'c']);
  expect(graph.joined).toBe('abc');
  expect(graph.bytes).toBeGreaterThan(3);
});
