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
} as const;
