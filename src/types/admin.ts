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

export interface OverviewTrendPoint {
  date: string;
  count: number;
}

export interface OverviewBreakdownItem {
  key: string;
  label: string;
  value: number;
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
    mfaEnabledUsers?: number;
  };
  signupTrend: OverviewTrendPoint[];
  snapshotTrend?: OverviewTrendPoint[];
  signInTrend?: OverviewTrendPoint[];
  auditTrend?: OverviewTrendPoint[];
  statusBreakdown?: OverviewBreakdownItem[];
  activityBreakdown?: OverviewBreakdownItem[];
  syncBreakdown?: OverviewBreakdownItem[];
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

export interface SharingAssetItem {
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
}

export interface SharingDongItem {
  id: string;
  eventId: string;
  title: string | null;
  ownerId: string | null;
  ownerHandle: string | null;
  ownerDisplayName: string | null;
  granteeId: string | null;
  granteeHandle: string | null;
  granteeDisplayName: string | null;
  memberCount: number;
  updatedAt: string | null;
}

export type SharingMonitorItem =
  | ({ type: 'asset' } & SharingAssetItem)
  | ({ type: 'dong' } & SharingDongItem);

export interface SharingMonitorResponse {
  section?: 'all' | 'assets' | 'dong';
  items?: SharingMonitorItem[];
  sharedAssets: SharingAssetItem[];
  pagination: PaginationMeta;
  availableKinds: string[];
  dongEvents: SharingDongItem[];
  totals?: {
    all: number;
    assets: number;
    dong: number;
  };
  warnings: string[];
}

export interface UserActivityItem {
  id: string;
  action: string;
  occurredAt: string;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  source: 'auth_user' | 'auth_audit' | 'snapshot' | 'snapshot_history';
}

export interface UserActivityResponse {
  items: UserActivityItem[];
  pagination: PaginationMeta;
  warnings: string[];
  authAuditAvailable: boolean;
}

export interface AuditLogsResponse {
  items: AuditLogRow[];
  pagination: PaginationMeta;
  tableMissing: boolean;
  message?: string;
}

export type EmailTemplateButtonColor = 'teal' | 'rose' | 'indigo' | 'amber';

export interface EmailTemplateRecord {
  id: string;
  key: string;
  name: string;
  description: string;
  category: 'system' | 'custom';
  enabled: boolean;
  subject: string;
  heading: string;
  subtitle: string;
  bodyText: string;
  buttonText: string;
  footerText: string;
  buttonColor: EmailTemplateButtonColor;
}

export interface AdminSettingsResponse {
  appUrl: string;
  corsAllowedOrigins: string;
  adminAllowedEmails: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassConfigured: boolean;
  supportFromEmail: string;
  emailSubject: string;
  emailHeaderTitle: string;
  emailHeaderSubtitle: string;
  emailBodyText: string;
  emailButtonText: string;
  emailFooterText: string;
  emailTemplates: EmailTemplateRecord[];
  emailTemplatesColumnMissing: boolean;
  supabaseUrl: string;
  supabaseAnonKeyConfigured: boolean;
  supabaseServiceRoleKeyConfigured: boolean;
  runtimeDbOverrideActive: boolean;
  settingsTableMissing: boolean;
  settingsRowPresent: boolean;
  smtpPassDecryptFailed: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface AdminSettingsSaveResponse {
  ok: boolean;
  message: string;
  settings: AdminSettingsResponse;
  audit?: AuditWriteResult;
}

export interface DbTableCheck {
  name: string;
  exists: boolean;
  accessible: boolean;
  error: string | null;
}

export interface DbProbeResponse {
  ok: boolean;
  summary: string;
  urlValid: boolean;
  authReachable: boolean;
  anonKeyAccepted: boolean;
  tables: DbTableCheck[];
  details: string[];
}

export interface ApplyDbResponse {
  ok: boolean;
  message: string;
  settings: AdminSettingsResponse;
  probe: DbProbeResponse;
  audit?: AuditWriteResult;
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
