"use client";
// 今日焦點 page body for /focus (spec §9 「今日焦點」). Everything is derived from the cached
// getTasks + getBoards with lib/taskQueries; `today` = useToday() (rolls over at midnight).
// - Header: date line 「11月23日 星期一」, 「今天有 N 件事需要你」 (N = overdue + due today), subtitle
//   「X 件已逾期、Y 件今天到期 · 橫跨 Z 個看板」 (Z = distinct boards among those tasks); N = 0 →
//   「今天沒有到期或逾期的任務」 only.
// - Four groups (已逾期 / 今天到期 / 接下來 7 天 / 等待前置任務), each with its own empty sentence. A row:
//   completion circle (aria-label 「標記完成：<標題>」 → update(task, { status: 'done' }), the same
//   status-only update as the board's 「→」: the server puts it at the top of the done column without
//   renumbering it), title button (router.push('?task=<id>', { scroll: false }) opens the detail
//   panel), priority dot, 進行中 mark, board name, relative due date. A blocked task cannot leave
//   todo, so its row shows a lock instead of the circle.
// - Right column: 建議先處理 (pickSuggestion, button 「打開任務」), 看板進度 (done / total per board,
//   non-deleted tasks), and 「過去 7 天完成」 (completedWithin).
// - Every text comes from the dictionary (useT: `focus`, `status`, `priority`; the zh wording is quoted
//   in this header), dates from lib/dates with useLocale (en date line: 「Thursday, December 3」).
// - Loading → skeleton; a failed first load → 「無法載入資料，請重新整理頁面再試一次。」 (as BoardView).
// - No tasks at all (spec 2026-12-03-showcase-batch1-design §2) → instead of the groups, a 「從這裡開始」
//   guide explaining the page, with 「載入範例任務」 (loadSamples on the first board) and 「前往看板」.
// - `?welcome=guest` (where the login page's 「不註冊，直接試用」 lands): once data has loaded, if
//   there are no tasks the sample tasks are loaded into the first board automatically (dates from
//   the browser's time zone, as the button does). The parameter is removed from the URL
//   (router.replace) before the samples load, so a reload does not load them again and a page the
//   user clicks to while they are loading is not cancelled by a late URL change.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useGetBoardsQuery, useGetTasksQuery } from "@/client/api";
import { useTaskCommands } from "@/client/commands";
import { useLocale, useT } from "@/client/i18n";
import { useToday } from "@/client/useToday";
import { IconCheck, IconLock } from "@/components/icons";
import { formatLongDate, relativeDue } from "@/lib/dates";
import { priorityName } from "@/lib/i18n/messages";
import {
  completedWithin,
  focusGroups,
  indexById,
  isBlocked,
  pickSuggestion,
} from "@/lib/taskQueries";
import type { Task } from "@/lib/types";
import styles from "./FocusView.module.scss";

export function FocusView() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const boardsQuery = useGetBoardsQuery();
  const tasksQuery = useGetTasksQuery();
  const cmds = useTaskCommands();
  const today = useToday();
  const tasks = tasksQuery.data;
  const boards = boardsQuery.data;
  const [seeding, setSeeding] = useState(false);
  const welcomeHandled = useRef(false);

  async function loadSamples(boardId: string) {
    setSeeding(true);
    try {
      await cmds.loadSamples(boardId);
    } finally {
      setSeeding(false);
    }
  }

  // One-click trial: drop ?welcome=guest first, then fill the empty account with the sample tasks.
  useEffect(() => {
    if (welcomeHandled.current || !tasks || !boards) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("welcome") !== "guest") return;
    welcomeHandled.current = true;
    url.searchParams.delete("welcome");
    // Rewrite the address before loading, not after: a URL change that lands while the user's own
    // navigation (e.g. a sidebar click during the load) is pending cancels that navigation.
    router.replace(url.pathname + url.search, { scroll: false });
    if (tasks.length === 0 && boards.length > 0) void loadSamples(boards[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the data first arrives
  }, [tasks, boards]);

  const view = useMemo(() => {
    if (!tasks || !boards) return null;
    const byId = indexById(tasks);
    const groups = focusGroups(tasks, byId, today);
    const boardName = new Map(boards.map((b) => [b.id, b.name]));
    const urgent = [...groups.overdue, ...groups.today];
    const progress = boards.map((b) => {
      const mine = tasks.filter((t) => t.boardId === b.id);
      return {
        board: b,
        done: mine.filter((t) => t.status === "done").length,
        total: mine.length,
      };
    });
    return {
      byId,
      groups,
      boardName,
      urgentCount: urgent.length,
      boardCount: new Set(urgent.map((t) => t.boardId)).size,
      suggestion: pickSuggestion(groups),
      progress,
      doneWeek: completedWithin(tasks, 7, new Date()),
    };
  }, [tasks, boards, today]);

  if (!view) {
    // A failed background refetch keeps showing the cached data; only a first load can fail here.
    if (boardsQuery.isError || tasksQuery.isError) {
      return (
        <p className={styles.message}>{t.focus.loadFailed}</p>
      );
    }
    return <FocusSkeleton />;
  }

  const {
    byId,
    groups,
    boardName,
    urgentCount,
    boardCount,
    suggestion,
    progress,
    doneWeek,
  } = view;
  if (tasks && boards && tasks.length === 0) {
    const first = boards[0];
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <p className={styles.date}>{formatLongDate(today, locale)}</p>
          <h1 className={styles.heading}>{t.focus.startHeading}</h1>
        </header>
        <section className={`${styles.card} ${styles.guide}`} aria-label={t.focus.guideLabel}>
          <h2 className={styles.guideTitle}>{t.focus.guideTitle}</h2>
          <p className={styles.guideText}>{t.focus.guideText}</p>
          <div className={styles.guideActions}>
            <button
              type="button"
              className={styles.primary}
              disabled={seeding || !first}
              onClick={() => first && void loadSamples(first.id)}
            >
              {seeding ? t.focus.seeding : t.focus.loadSamples}
            </button>
            {first && (
              <Link className={styles.secondary} href={`/b/${first.id}`}>
                {t.focus.goToBoard}
              </Link>
            )}
          </div>
        </section>
      </div>
    );
  }

  const open = (task: Task) =>
    router.push(`?task=${task.id}`, { scroll: false });
  const complete = (task: Task) => void cmds.update(task, { status: "done" });

  const section = (title: string, list: Task[], empty: string) => (
    <section className={styles.group} aria-label={title}>
      <h2 className={styles.groupTitle}>
        {title}
        <span className={styles.count}>{list.length}</span>
      </h2>
      {list.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <ul className={styles.list}>
          {list.map((task) => (
            <li key={task.id} className={styles.row}>
              {isBlocked(task, byId) ? (
                <span
                  className={styles.lock}
                  role="img"
                  aria-label={t.focus.blocked}
                >
                  <IconLock size={15} />
                </span>
              ) : (
                <button
                  type="button"
                  className={styles.circle}
                  aria-label={t.focus.complete(task.title)}
                  onClick={() => complete(task)}
                >
                  <IconCheck size={12} />
                </button>
              )}
              <span
                role="img"
                aria-label={t.priority.label(priorityName(t, task.priority))}
                className={`${styles.dot} ${styles[`p${task.priority}`]}`}
              />
              <button
                type="button"
                className={styles.title}
                onClick={() => open(task)}
              >
                {task.title}
              </button>
              {task.status === "in-progress" && (
                <span className={styles.progressMark}>{t.status["in-progress"]}</span>
              )}
              <span className={styles.board}>
                {boardName.get(task.boardId) ?? ""}
              </span>
              {task.dueDate !== null && (
                <span
                  className={
                    task.dueDate < today
                      ? styles.dueOverdue
                      : task.dueDate === today
                        ? styles.dueToday
                        : styles.due
                  }
                >
                  {relativeDue(task.dueDate, today, locale)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.date}>{formatLongDate(today, locale)}</p>
        <h1 className={styles.heading}>{t.focus.heading(urgentCount)}</h1>
        <p className={styles.subtitle}>
          {urgentCount === 0
            ? t.focus.nothingDue
            : t.focus.subtitle(groups.overdue.length, groups.today.length, boardCount)}
        </p>
      </header>

      <div className={styles.layout}>
        <div className={styles.groups}>
          {section(t.focus.overdue, groups.overdue, t.focus.overdueEmpty)}
          {section(t.focus.today, groups.today, t.focus.todayEmpty)}
          {section(t.focus.week, groups.week, t.focus.weekEmpty)}
          {section(t.focus.blocked, groups.blocked, t.focus.blockedEmpty)}
        </div>

        <aside className={styles.side} aria-label={t.focus.summary}>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>{t.focus.suggestTitle}</h2>
            {suggestion ? (
              <>
                <p className={styles.suggestTitle}>{suggestion.title}</p>
                <p className={styles.suggestMeta}>
                  {[
                    boardName.get(suggestion.boardId),
                    t.priority.label(priorityName(t, suggestion.priority)),
                    suggestion.dueDate !== null
                      ? relativeDue(suggestion.dueDate, today, locale)
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => open(suggestion)}
                >
                  {t.focus.suggestOpen}
                </button>
              </>
            ) : (
              <p className={styles.empty}>{t.focus.suggestEmpty}</p>
            )}
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>{t.focus.progressTitle}</h2>
            <ul className={styles.progressList}>
              {progress.map(({ board, done, total }) => (
                <li key={board.id} className={styles.progressItem}>
                  <span className={styles.progressName}>{board.name}</span>
                  <span
                    className={styles.progressCount}
                  >{`${done} / ${total}`}</span>
                  <span className={styles.bar} aria-hidden="true">
                    <span
                      className={styles.barFill}
                      style={{
                        width: `${total === 0 ? 0 : Math.round((done / total) * 100)}%`,
                      }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.card}>
            <p className={styles.bigNumber}>{doneWeek}</p>
            <p className={styles.bigLabel}>{doneWeek === 1 ? t.focus.doneInWeekOne : t.focus.doneInWeek}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function FocusSkeleton() {
  const t = useT();
  return (
    <div className={styles.page} aria-busy="true" aria-label={t.focus.loading}>
      <div className={styles.skeletonTitle} />
      <div className={styles.layout}>
        <div className={styles.groups}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={styles.skeletonBlock} />
          ))}
        </div>
        <div className={styles.side}>
          <div className={styles.skeletonBlock} />
        </div>
      </div>
    </div>
  );
}
