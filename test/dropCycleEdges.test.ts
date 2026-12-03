import { describe, expect, it } from 'vitest';
import { dropCycleEdges } from '@/server/services/importExport';

const run = (edges: number[][]) => {
  const dropped: number[] = [];
  const kept = dropCycleEdges(edges, (row) => dropped.push(row));
  return { kept, dropped };
};

describe('dropCycleEdges', () => {
  it('keeps an acyclic graph unchanged', () => {
    expect(run([[], [0], [0, 1]])).toEqual({ kept: [[], [0], [0, 1]], dropped: [] });
  });

  it('drops the edge that closes a 2-cycle (the later row) and a self-loop', () => {
    expect(run([[1], [0], [2]])).toEqual({ kept: [[1], [], []], dropped: [1, 2] });
  });

  it('drops only the closing edge of a longer cycle, reported in row order', () => {
    const { kept, dropped } = run([[1], [2], [0, 3], []]);
    expect(kept).toEqual([[1], [2], [3], []]);
    expect(dropped).toEqual([2]);
  });

  it('result is always acyclic', () => {
    const n = 300;
    const edges = Array.from({ length: n }, (_, i) => Array.from({ length: 5 }, (_, k) => (i * 7 + k * 13 + 1) % n));
    const { kept } = run(edges);
    const state = new Uint8Array(n);
    const visit = (v: number): boolean => {
      if (state[v] === 1) return false;
      if (state[v] === 2) return true;
      state[v] = 1;
      const ok = kept[v].every(visit);
      state[v] = 2;
      return ok;
    };
    expect(kept.every((_, v) => visit(v))).toBe(true);
  });

  it('is linear: 2,000 rows × 50 back-references finish quickly', () => {
    const edges = Array.from({ length: 2000 }, (_, i) =>
      Array.from({ length: 50 }, (_, k) => i - 1 - k).filter((j) => j >= 0),
    );
    const start = performance.now();
    const { kept, dropped } = run(edges);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(dropped).toEqual([]);
    expect(kept[1999]).toHaveLength(50);
  });
});
