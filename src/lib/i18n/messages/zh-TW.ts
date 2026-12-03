// Traditional Chinese dictionary: the source of truth for the `Messages` shape. The English
// dictionary is typed as Widen<typeof zhTW>, so a missing/extra key or different function
// parameters fail `tsc`. Each feature adds its own section here and in en.ts.
export const zhTW = {
  common: {
    appName: '任務排程器',
    guestName: '訪客',
    languageName: '中文',
    switchLanguage: 'English',
  },
  metadata: {
    siteName: '任務排程器 Task Scheduler',
    titleTemplate: '%s · 任務排程器',
    description:
      '用看板管理待辦：待處理／進行中／已完成三欄拖曳、今日焦點彙整逾期與到期任務、⌘K 指令面板，資料雲端同步。免註冊即可一鍵試用。',
    ogLocale: 'zh_TW',
  },
} as const;
