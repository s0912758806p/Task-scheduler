// English dictionary; shape enforced against zh-TW.ts via Messages (see index.ts).
import type { ApiErrorCode } from '../../apiErrorCodes';
import type { ImportWarningCode } from '../../importWarnings';
import type { Messages } from './index';

export const en: Messages = {
  common: {
    appName: 'Task Scheduler',
    guestName: 'Guest',
    languageName: 'English',
    switchLanguage: '中文',
  },
  metadata: {
    siteName: 'Task Scheduler',
    titleTemplate: '%s · Task Scheduler',
    description:
      'Manage your to-dos on a kanban board: drag tasks across To do, In progress and Done, see overdue and due tasks in Today, jump anywhere with the ⌘K command palette, and sync to the cloud. Try it in one click, no sign-up.',
    ogLocale: 'en_US',
  },
  errors: {
    generic: (status: number | string) => `Something went wrong (${status})`,
    taskGone: 'This task no longer exists',
    network: "Can't reach the server. Check your connection and try again",
    codes: {
      BOARD_LIMIT_REACHED: 'Each account can have at most 100 boards',
      CROSS_ORIGIN: 'Requests from other sites are not accepted',
      DEPENDENCY_CYCLE: 'A task cannot depend on itself or form a dependency cycle',
      DUPLICATE_ID: 'A task with this id already exists',
      INVALID_DEPENDENCY: 'Prerequisites must be non-deleted tasks on the same board',
      INVALID_IMPORT_FILE: 'The import file format is not recognized',
      INVALID_JSON: 'The request is not valid JSON',
      INVALID_POSITION: 'The task to insert after is not in the target column',
      INVALID_TIME_ZONE: 'Invalid time zone',
      LAST_BOARD: 'You must keep at least one board',
      NOT_FOUND: 'Not found',
      PAYLOAD_TOO_LARGE: 'The request is too large',
      RATE_LIMITED: 'Too many requests. Please try again later',
      TASK_BLOCKED: 'This task is still waiting for its prerequisites',
      TASK_LIMIT_REACHED:
        'Task limit reached: each account can have at most 20,000 tasks (this includes tasks deleted within the last 24 hours, which can still be restored)',
      TOO_MANY_BOARDS: 'The old data has more than 100 boards and cannot be imported',
      TOO_MANY_TASKS: 'You can import at most 2,000 tasks at a time',
      UNAUTHENTICATED: 'Please sign in first',
      UNSUPPORTED_MEDIA_TYPE: 'The request must be JSON (Content-Type: application/json)',
      VALIDATION_ERROR: 'The submitted data is not valid',
      INTERNAL_ERROR: 'Server error. Please try again later',
    } satisfies Record<ApiErrorCode, string>,
  },
  auth: {
    errors: {
      generic: 'Sign-in failed. Please try again.',
      notLinked:
        'This email is already registered another way and has not been verified, so the accounts cannot be merged automatically. Please sign in the way you registered. If you did not register with this email, contact the administrator.',
      alreadyRegistered:
        'This email is already registered. Please sign in (if you used GitHub or Google, use the buttons below)',
      passwordLength: 'Password must be 8 to 128 characters',
      invalidCredentials: 'Incorrect email or password',
      invalidEmail: 'Invalid email address',
      invalidName: 'Invalid name',
      invalidImage: 'Invalid image',
      tooMany: (seconds?: string) =>
        seconds ? `Too many attempts. Try again in ${seconds} seconds.` : 'Too many attempts. Please try again later.',
    },
  },
  deleteAccount: {
    errors: {
      invalidPassword: 'Incorrect password',
      passwordRequired: 'Please enter your password',
      sessionExpired: 'For security, sign out and sign in again, then delete your account',
      tooMany: 'Too many attempts. Please try again later',
      generic: 'Could not delete the account. Please try again later',
    },
  },
  importWarnings: {
    INVALID_ROW: (row: number) => `Row ${row}: invalid format, skipped`,
    MISSING_TITLE: (row: number) => `Row ${row}: missing title, skipped`,
    TITLE_TRUNCATED: (row: number, limit?: number) => `Row ${row}: title longer than ${limit} characters, truncated`,
    DESCRIPTION_TRUNCATED: (row: number, limit?: number) =>
      `Row ${row}: description longer than ${limit} characters, truncated`,
    INVALID_STATUS: (row: number) => `Row ${row}: invalid status, set to "To do"`,
    INVALID_PRIORITY: (row: number) => `Row ${row}: invalid priority, set to "Medium"`,
    INVALID_DUE_DATE: (row: number) => `Row ${row}: invalid due date, cleared`,
    SUBTASKS_TRUNCATED: (row: number, limit?: number) =>
      `Row ${row}: more than ${limit} subtasks, the extra ones were skipped`,
    TAGS_TRUNCATED: (row: number, limit?: number) => `Row ${row}: more than ${limit} tags, the extra ones were skipped`,
    DEPENDENCIES_TRUNCATED: (row: number, limit?: number) =>
      `Row ${row}: more than ${limit} prerequisites, the extra ones were skipped`,
    CYCLE_DROPPED: (row: number) => `Row ${row}: a dependency formed a cycle and was removed`,
  } satisfies Record<ImportWarningCode, (row: number, limit?: number) => string>,
};
