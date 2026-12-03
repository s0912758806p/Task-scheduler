// Traditional Chinese dictionary: the source of truth for the `Messages` shape. The English
// dictionary is typed as Widen<typeof zhTW>, so a missing/extra key or different function
// parameters fail `tsc`. Each feature adds its own section here and in en.ts.
import type { ApiErrorCode } from '../../apiErrorCodes';
import type { ImportWarningCode } from '../../importWarnings';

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
  errors: {
    generic: (status: number | string) => `發生錯誤（${status}）`,
    taskGone: '這筆任務已不存在',
    network: '無法連線到伺服器，請檢查網路後再試',
    codes: {
      BOARD_LIMIT_REACHED: '每個帳號最多 100 個看板',
      CROSS_ORIGIN: '不接受來自其他網站的請求',
      DEPENDENCY_CYCLE: '前置任務不能包含自己或形成循環',
      DUPLICATE_ID: '這個任務 id 已經存在',
      INVALID_DEPENDENCY: '前置任務必須是同一個看板上未刪除的任務',
      INVALID_IMPORT_FILE: '匯入檔案格式無法辨識',
      INVALID_JSON: '請求內容不是有效的 JSON',
      INVALID_POSITION: '插入位置的任務不在目標欄位中',
      INVALID_TIME_ZONE: '時區無效',
      LAST_BOARD: '至少要保留一個看板',
      NOT_FOUND: '找不到這個項目',
      PAYLOAD_TOO_LARGE: '請求內容太大',
      RATE_LIMITED: '操作太頻繁，請稍後再試',
      TASK_BLOCKED: '這個任務還在等待前置任務完成',
      TASK_LIMIT_REACHED: '任務數量已達上限：每個帳號最多 20,000 筆（含 24 小時內刪除、仍可復原的任務）',
      TOO_MANY_BOARDS: '舊資料的看板超過 100 個，無法匯入',
      TOO_MANY_TASKS: '一次最多匯入 2,000 筆任務',
      UNAUTHENTICATED: '請先登入',
      UNSUPPORTED_MEDIA_TYPE: '請求內容必須是 JSON（Content-Type: application/json）',
      VALIDATION_ERROR: '輸入資料格式不正確',
      INTERNAL_ERROR: '伺服器發生錯誤，請稍後再試',
    } satisfies Record<ApiErrorCode, string>,
  },
  auth: {
    errors: {
      generic: '登入失敗，請再試一次。',
      // The last sentence is for someone whose email another person registered first (emails are
      // not verified); the admin checks ownership and releases the email (README 「登入與帳號連結」).
      notLinked:
        '這個 email 已經用另一種方式註冊過，且尚未驗證，因此無法自動合併。請改用當初的方式登入。如果你沒有用這個 email 註冊過，請聯絡管理者。',
      alreadyRegistered: '這個 email 已經註冊過，請直接登入（如果當初是用 GitHub 或 Google，請按下方按鈕）',
      passwordLength: '密碼需為 8 到 128 個字元',
      invalidCredentials: 'email 或密碼錯誤',
      invalidEmail: 'email 格式不正確',
      invalidName: '名稱格式不正確',
      invalidImage: '圖片格式不正確',
      tooMany: (seconds?: string) => (seconds ? `嘗試太多次，請 ${seconds} 秒後再試` : '嘗試太多次，請稍後再試'),
    },
  },
  deleteAccount: {
    errors: {
      invalidPassword: '密碼不正確',
      passwordRequired: '請輸入密碼',
      sessionExpired: '為了安全，請先登出再重新登入，然後再刪除帳號',
      tooMany: '嘗試太多次，請稍後再試',
      generic: '刪除失敗，請稍後再試',
    },
  },
  login: {
    metaTitle: '登入',
    lead: '登入後，你的看板會在每台裝置同步。',
    tryAsGuest: '不註冊，直接試用',
    trialNote: '試用帳號附範例任務，24 小時後自動刪除。',
    orUseAccount: '或使用帳號',
    tabsLabel: '登入或註冊',
    signIn: '登入',
    signUp: '註冊',
    name: '名稱',
    email: 'Email',
    password: '密碼',
    confirmPassword: '確認密碼',
    or: '或',
    withProvider: (provider: string) => `使用 ${provider} 登入`,
    privacy: '隱私權說明',
    nameInvalid: (max: number) => `請輸入名稱（最多 ${max} 字）`,
    emailRequired: '請輸入 email',
    passwordMismatch: '兩次輸入的密碼不一致',
  },
  guestBanner: {
    label: '試用帳號',
    text: '你正在使用試用帳號，資料會在 24 小時後刪除。',
    register: '註冊正式帳號',
    confirmContent: '試用資料不會帶到正式帳號，離開後會立即刪除。要繼續嗎？',
    ok: '前往註冊',
    cancel: '留在試用',
  },
  legacyImport: {
    label: '舊資料搬家',
    found: (boards: number, tasks: number) => `發現這台裝置上的舊資料（${boards} 個看板、${tasks} 筆任務）`,
    importAction: '匯入',
    skip: '略過',
    imported: (count: number) => `已匯入 ${count} 筆舊任務`,
  },
  privacy: {
    title: '隱私權說明',
    lastUpdated: (date: string) => `最後更新：${date}`,
    backToSite: '回到網站',
  },
  importWarnings: {
    INVALID_ROW: (row: number) => `第 ${row} 筆：格式無效，已略過`,
    MISSING_TITLE: (row: number) => `第 ${row} 筆：缺少標題，已略過`,
    TITLE_TRUNCATED: (row: number, limit?: number) => `第 ${row} 筆：標題超過 ${limit} 字，已截斷`,
    DESCRIPTION_TRUNCATED: (row: number, limit?: number) => `第 ${row} 筆：描述超過 ${limit} 字，已截斷`,
    INVALID_STATUS: (row: number) => `第 ${row} 筆：狀態無效，已設為「待辦」`,
    INVALID_PRIORITY: (row: number) => `第 ${row} 筆：優先級無效，已設為「中」`,
    INVALID_DUE_DATE: (row: number) => `第 ${row} 筆：到期日無效，已清除`,
    SUBTASKS_TRUNCATED: (row: number, limit?: number) => `第 ${row} 筆：子任務超過 ${limit} 筆，多出的已略過`,
    TAGS_TRUNCATED: (row: number, limit?: number) => `第 ${row} 筆：標籤超過 ${limit} 個，多出的已略過`,
    DEPENDENCIES_TRUNCATED: (row: number, limit?: number) => `第 ${row} 筆：前置任務超過 ${limit} 個，多出的已略過`,
    CYCLE_DROPPED: (row: number) => `第 ${row} 筆：前置任務形成循環，已移除`,
  } satisfies Record<ImportWarningCode, (row: number, limit?: number) => string>,
} as const;
