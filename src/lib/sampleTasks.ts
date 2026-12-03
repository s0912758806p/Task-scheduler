import type { Locale } from './i18n/locale';
import { SAMPLE_TASKS_EN } from './i18n/samples/en';
import { SAMPLE_TASKS_ZH_TW } from './i18n/samples/zh-TW';
import type { Priority, TaskStatus } from './types';

// Sample tasks for the empty-board / Today "load sample tasks" button, per UI language
// (i18n/samples/{zh-TW,en}.ts; sampleTasks(locale) picks one). The two lists are parallel: same length,
// order, status, priority, dueInDays, completedInDays, subtask done flags and dependencies
// (test/sampleTasks.test.ts checks it). `dependsOnTitles` refers to titles in the same list.
// Dates are relative to today (days): negative = past, 0 = today.
export interface SampleTask {
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  dueInDays: number | null;
  completedInDays: number | null; // only set for done tasks
  tags: string[];
  subtasks: { title: string; done: boolean }[];
  dependsOnTitles?: string[];
}

export function sampleTasks(locale: Locale): SampleTask[] {
  return locale === 'en' ? SAMPLE_TASKS_EN : SAMPLE_TASKS_ZH_TW;
}
