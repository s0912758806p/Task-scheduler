import { describe, expect, it } from 'vitest';
import { sampleTasks } from '@/lib/sampleTasks';

const CJK = /[　-〿぀-ヿ一-鿿＀-￯]/;
const zh = sampleTasks('zh-TW');
const en = sampleTasks('en');

describe('sampleTasks', () => {
  it('has 11 entries in both languages', () => {
    expect(zh).toHaveLength(11);
    expect(en).toHaveLength(zh.length);
  });

  it('every priority is 0-3', () => {
    for (const t of [...zh, ...en]) expect([0, 1, 2, 3]).toContain(t.priority);
  });

  it('requirements analysis is overdue by one day', () => {
    expect(zh.find((t) => t.title === '完成專案需求分析')?.dueInDays).toBe(-1);
  });

  it('done tasks carry completedInDays, others null', () => {
    for (const t of [...zh, ...en]) {
      if (t.status === 'done') expect(t.completedInDays).toBe(t.dueInDays);
      else expect(t.completedInDays).toBeNull();
    }
  });

  it('dependsOnTitles reference existing titles in the same language', () => {
    const cicd = zh.find((t) => t.title === '建立 CI/CD 流程');
    expect(cicd?.dependsOnTitles).toEqual(['撰寫 API 規格文件']);
    for (const list of [zh, en]) {
      const titles = new Set(list.map((t) => t.title));
      for (const t of list) for (const d of t.dependsOnTitles ?? []) expect(titles.has(d)).toBe(true);
    }
  });

  it('both languages have the same structure, task by task', () => {
    en.forEach((e, i) => {
      const z = zh[i];
      expect(e.status).toBe(z.status);
      expect(e.priority).toBe(z.priority);
      expect(e.dueInDays).toBe(z.dueInDays);
      expect(e.completedInDays).toBe(z.completedInDays);
      expect(e.subtasks.map((s) => s.done)).toEqual(z.subtasks.map((s) => s.done));
      expect(e.tags).toHaveLength(z.tags.length);
      expect(e.dependsOnTitles?.length ?? 0).toBe(z.dependsOnTitles?.length ?? 0);
    });
  });

  it('English samples contain no CJK text', () => {
    for (const t of en) {
      const text = [t.title, t.description, ...t.tags, ...t.subtasks.map((s) => s.title)].join('\n');
      expect(CJK.test(text), t.title).toBe(false);
    }
  });
});
