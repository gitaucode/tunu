export const PHOTO_VISIBILITY = ["public", "after_match", "approval_required"] as const;
export type PhotoVisibility = (typeof PHOTO_VISIBILITY)[number];

export const USER_STATUS = ["active", "paused", "under_review", "suspended", "banned", "deleted"] as const;
export type UserStatus = (typeof USER_STATUS)[number];

export const REPORT_STATUS = ["open", "reviewing", "resolved", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUS)[number];
