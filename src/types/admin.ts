export interface AuthConfigStatus {
  configured: boolean;
  missingVars: string[];
  smtpConfigured: boolean;
}

export interface AdminFactor {
  id: string;
  friendlyName: string;
  status: string;
  createdAt?: string;
}

export interface AdminUserSession {
  id: string;
  email: string;
  aal: string | null;
  mfaEnabled: boolean;
  factors?: AdminFactor[];
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt?: number | null;
}

export interface AuditWriteResult {
  saved: boolean;
  missingTable?: boolean;
  error?: string;
}

export interface AuditLogRow {
  id: number;
  admin_email: string;
  action: string;
  target_user_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface OverviewResponse {
  kpis: {
    totalUsers: number;
    active7d: number;
    active30d: number;
    syncedUsers: number;
    unconfirmedEmails: number;
    bannedUsers: number;
    sharedAssetsCount: number | null;
    dongEventsCount: number | null;
  };
  signupTrend: Array<{ date: string; count: number }>;
  recentAuditLogs: AuditLogRow[];
  auditTableMissing: boolean;
  warnings: string[];
}

export type UserFilter =
  | 'all'
  | 'active'
  | 'banned'
  | 'confirmed'
  | 'unconfirmed'
  | 'synced'
  | 'unsynced';

export type UserSortBy = 'created_at' | 'last_sign_in_at' | 'snapshot_updated_at';

export interface UserDirectoryItem {
  id: string;
  email: string | null;
  phone: string | null;
  handle: string | null;
  displayName: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  emailConfirmedAt: string | null;
  bannedUntil: string | null;
  isBanned: boolean;
  isEmailConfirmed: boolean;
  hasSnapshot: boolean;
  snapshotUpdatedAt: string | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UsersListResponse {
  items: UserDirectoryItem[];
  pagination: PaginationMeta;
}

export interface SafeSnapshotMetrics {
  approxBytes: number;
  accountsCount: number;
  transactionsCount: number;
  plansCount: number;
  itemsCount: number;
  pocketsCount: number;
  pocketTransfersCount: number;
  customCategoriesCount: number;
  budgetsCount: number;
  goalsCount: number;
  investmentsCount: number;
  dongEventsCount: number;
  chequesCount: number;
  chequeBooksCount: number;
  debtsCount: number;
  remindersCount: number;
  savedFiltersCount: number;
  tombstonesCount: number;
  currencyUnit: string | null;
  origin: string | null;
  hasCardVault: boolean;
}

export interface UserSharedAsset {
  id: string;
  direction: 'outgoing' | 'incoming';
  kind: string;
  localId: string | null;
  label: string | null;
  handle: string | null;
  counterpartyId: string | null;
  counterpartyHandle: string | null;
  counterpartyDisplayName: string | null;
  updatedAt: string | null;
}

export interface UserDongEvent {
  id: string;
  title: string | null;
  role: string;
  updatedAt: string | null;
}

export interface UserDetailResponse {
  auth: {
    id: string;
    email: string | null;
    phone: string | null;
    createdAt: string | null;
    lastSignInAt: string | null;
    emailConfirmedAt: string | null;
    phoneConfirmedAt: string | null;
    bannedUntil: string | null;
    isBanned: boolean;
    metadataKeys: string[];
  };
  profile: {
    userId: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    phone: string | null;
    avatarUrl: string | null;
    handle: string | null;
    displayName: string | null;
    about: string | null;
    updatedAt: string | null;
  } | null;
  snapshot: {
    updatedAt: string;
    metrics: SafeSnapshotMetrics;
  } | null;
  snapshotHistory: Array<{
    id: number;
    updatedAt: string;
    savedAt: string;
    metrics: SafeSnapshotMetrics;
  }>;
  sharedAssets: UserSharedAsset[];
  dongEvents: UserDongEvent[];
  auditLogs: AuditLogRow[];
  auditTableMissing: boolean;
}

export interface SharingMonitorResponse {
  sharedAssets: Array<{
    id: string;
    ownerId: string | null;
    ownerHandle: string | null;
    ownerDisplayName: string | null;
    granteeId: string | null;
    granteeHandle: string | null;
    granteeDisplayName: string | null;
    kind: string;
    localId: string | null;
    displayName: string | null;
    updatedAt: string | null;
  }>;
  pagination: PaginationMeta;
  availableKinds: string[];
  dongEvents: Array<{
    id: string;
    title: string | null;
    ownerId: string | null;
    ownerHandle: string | null;
    ownerDisplayName: string | null;
    memberCount: number;
    updatedAt: string | null;
  }>;
  warnings: string[];
}

export interface AuditLogsResponse {
  items: AuditLogRow[];
  pagination: PaginationMeta;
  tableMissing: boolean;
  message?: string;
}

export interface SystemHealthResponse {
  checkedAt: string;
  environment: {
    supabaseConfigured: boolean;
    missingSupabaseVars: string[];
    smtpConfigured: boolean;
    missingSmtpVars: string[];
    allowedEmailsCount: number;
  };
  auth: {
    connected: boolean;
    userCount: number | null;
    error: string | null;
  };
  tables: Array<{
    name: string;
    exists: boolean;
    accessible: boolean;
    rowCount: number | null;
    error: string | null;
  }>;
}
