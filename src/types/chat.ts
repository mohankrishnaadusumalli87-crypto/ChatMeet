export type Gender = 'male' | 'female' | 'other';
export type Language = 'en' | 'te';
export type ThemeMode = 'light' | 'dark';

export type AppRoute =
  | '/'
  | '/setup'
  | '/queue'
  | '/chat'
  | '/safety'
  | '/privacy'
  | '/terms'
  | '/contact'
  | '/admin/login'
  | '/admin';

export interface GuestProfile {
  gender: Gender;
  ageConfirmed: boolean;
  nickname: string;
  interests: string;
  isBanned: boolean;
  banExpiresAt: string | null;
  mutedUntil: string | null;
  sessionToken: string | null;
}

export interface MatchInfo {
  sessionId: number;
  partnerNickname: string;
  partnerInterests: string;
  startedAt: string;
}

export interface QueueStatus {
  position: number;
  queueLength: number;
  waitingSeconds: number;
}

export interface ChatMessage {
  id: number | string;
  clientMsgId?: string;
  sessionId: number;
  fromSelf: boolean;
  nickname: string;
  text: string;
  createdAt: string;
}

export type ReportReason =
  | 'harassment'
  | 'nudity_sexual'
  | 'scam_fraud'
  | 'impersonation'
  | 'threats'
  | 'minor'
  | 'spam'
  | 'other';

export interface AdminStats {
  live: {
    activeUsers: number;
    activeChats: number;
    maleQueue: number;
    femaleQueue: number;
    otherQueue: number;
  };
  totals: {
    totalGuests: number;
    pendingReports: number;
    bannedGuests: number;
    avgChatDurationSeconds: number;
  };
  analytics: {
    chatsPerDay: { day: string; count: number }[];
    reportsPerDay: { day: string; count: number }[];
  };
}

export interface AdminReport {
  id: number;
  chatSessionId: number;
  reporterGuestId: number;
  reportedGuestId: number;
  reason: ReportReason;
  details: string;
  status: 'pending' | 'reviewed' | 'actioned' | 'dismissed';
  createdAt: string;
  reportedGuest: {
    id: number;
    nickname: string;
    gender: string;
    isBanned: boolean;
    banExpiresAt: string | null;
    reportCount: number;
  } | null;
}

export interface AdminGuestItem {
  id: number;
  nickname: string;
  gender: string;
  ageConfirmed: boolean;
  isBanned: boolean;
  banExpiresAt: string | null;
  mutedUntil: string | null;
  reportCount: number;
  createdAt: string;
  lastActiveAt: string;
}

export interface AdminSessionMessage {
  id: number;
  senderGuestId: number;
  message: string;
  isRemoved: boolean;
  createdAt: string;
}
