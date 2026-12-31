// 공통 타입 정의

// 사용자 타입
export interface User {
  id: string;
  kakaoId: string;
  nickname: string;
  email?: string;
  phoneNumber?: string;
  createdAt: string;
  updatedAt: string;
}

// 어드민 타입
export interface Admin {
  id: string;
  email: string;
  nickname: string;
  createdAt: string;
  updatedAt: string;
}

// 공공데이터 타입
export interface PublicRenovationData {
  id: string;
  dataSource: "SEOUL" | "GYEONGGI_GENERAL" | "GYEONGGI_SMALL";
  originalId: string;
  address?: string;
  projectName?: string;
  projectType?: string;
  currentStage?: string;
  generalSaleUnits?: number;
  totalSaleUnits?: number;
  newConstructionUnits?: number;
  rentalUnits?: number;
  ownerCount?: number;
  projectAreaM2?: string;
  volumeRatio?: string;
  buildingCoverageRatio?: string;
  averageLandSharePyeong?: string;
  newConstructionFloors?: number;
  mainUsage?: string;
  usageZone?: string;
  renovationPriceId?: string;
  createdAt: string;
  updatedAt: string;
  approvedRenovationPrice?: RenovationPrice;
}

// 사업 예정지 신청 타입
export interface RenovationPlaceSubmission {
  id: string;
  userId: string;
  tempName: string;
  location: string;
  consentContact?: string;
  priceRange?: string;
  ownerCount?: number;
  expectedNewUnits?: number;
  projectArea?: string;
  currentVolumeRatio?: string;
  expectedVolumeRatio?: string;
  constructionYear?: number;
  mainUsage?: string;
  usageZone?: string;
  applicablePolicy?: string;
  businessEntity?: string;
  businessType?: string;
  consentRate?: string;
  notes?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminId?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  renovationPriceId?: string;
  createdAt: string;
  updatedAt: string;
  user?: User;
  renovationPrice?: RenovationPrice;
}

// 가격 타입
export interface RenovationPrice {
  id: string;
  userId: string;
  referenceId: string;
  dataType: "PUBLIC_DATA" | "SUBMISSION";
  minPrice: string;
  maxPrice: string;
  minimumInitialInvestment?: string | null;
  premium?: string | null;
  isDisplayed: boolean;
  status: PriceCandidateStatus;
  memo?: string | null;
  evidence?: string | null;
  attachments?: PriceAttachment[] | null;
  displayedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: User;
  // 호환성을 위한 필드 (deprecated)
  price?: string;
}

export type PriceCandidateStatus = "DISPLAYED" | "PENDING" | "REJECTED" | "ON_HOLD";

export interface PriceAttachment {
  id: string;
  url: string;
  filename?: string;
}

export interface PriceGroupSummary {
  groupId: string;
  referenceId: string;
  referenceType: "PUBLIC_DATA" | "SUBMISSION";
  referenceName?: string;
  referenceAddress?: string;
  currentDisplayedPrice?: RenovationPrice | null;
  candidateCount: number;
  pendingCount: number;
  lastSubmittedAt?: string;
  lastDecidedAt?: string;
  reviewerName?: string;
  businessType?: string;
}

export interface PriceCandidate extends RenovationPrice {
  status: PriceCandidateStatus;
  memo?: string | null;
  evidence?: string | null;
  attachments?: PriceAttachment[] | null;
  submittedBy?: string | null;
  decidedAt?: string | null;
  decidedBy?: string | null;
  displayedAt?: string | null;
}

export interface PriceGroupStats {
  minPrice?: number | null;
  maxPrice?: number | null;
  averagePrice?: number | null;
}

export interface PriceGroupMetrics {
  candidateCount?: number;
  pendingCount?: number;
  minPrice?: string | number | null;
  maxPrice?: string | number | null;
  avgPrice?: string | number | null;
  lastSubmittedAt?: string | null;
  lastDecidedAt?: string | null;
}

export interface PriceGroupListItemDTO {
  groupId: string;
  dataType: "PUBLIC_DATA" | "SUBMISSION";
  referenceId: string;
  projectName?: string | null;
  address?: string | null;
  businessType?: string | null;
  manager?: {
    id: string;
    nickname: string;
    email: string;
  } | string | null;
  currentDisplayedPrice?: RenovationPrice | null;
  candidateCount?: number;
  pendingCount?: number;
  lastSubmittedAt?: string | null;
  lastDecidedAt?: string | null;
  metrics?: PriceGroupMetrics;
}

export interface PriceHistoryEntryDTO {
  id?: string;
  renovationPriceId?: string;
  priceId?: string;
  priceSnapshot?: {
    id: string;
    minPrice: string;
    maxPrice: string;
  } | null;
  minPrice?: string | number | null;
  maxPrice?: string | number | null;
  price?: string | number; // 호환성을 위한 필드
  status: PriceCandidateStatus;
  decidedAt: string;
  decidedBy?: string | null;
}

export interface PriceHistoryEntry {
  id?: string;
  renovationPriceId?: string;
  priceId: string;
  priceSnapshot?: {
    id: string;
    minPrice: string;
    maxPrice: string;
  } | null;
  minPrice?: string | null;
  maxPrice?: string | null;
  price?: string; // 호환성을 위한 필드
  status: PriceCandidateStatus;
  decidedAt: string;
  decidedBy?: string;
}

export interface PriceGroupDetailDTO extends PriceGroupListItemDTO {
  candidates: PriceCandidate[];
  history?: PriceHistoryEntryDTO[] | null;
}

export interface PriceGroupDetail {
  summary: PriceGroupSummary;
  candidates: PriceCandidate[];
  stats?: PriceGroupStats;
  history?: PriceHistoryEntry[];
}

// 북마크 타입
export interface UserFavoriteRenovation {
  id: string;
  userId: string;
  referenceId: string;
  dataType: "PUBLIC_DATA" | "SUBMISSION";
  createdAt: string;
  updatedAt: string;
}

// API 응답 타입
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// 어드민 로그인 응답
export interface AdminLoginResponse {
  success: boolean;
  admin?: {
    id: string;
    email: string;
    nickname: string;
  };
  error?: string;
}

// 어드민 목록 응답
export interface AdminListResponse {
  success: boolean;
  admins?: Admin[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  error?: string;
}

// 신청 목록 응답
export interface SubmissionListResponse {
  success: boolean;
  submissions?: RenovationPlaceSubmission[];
  error?: string;
}

// 가격 목록 응답
export interface PriceListResponse {
  success: boolean;
  renovationPrices?: RenovationPrice[];
  error?: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface PriceGroupListResponse {
  success: boolean;
  priceGroups?: PriceGroupListItemDTO[];
  error?: string;
  meta?: PaginationMeta;
}

export interface PriceGroupDetailResponse {
  success: boolean;
  priceGroup?: PriceGroupDetailDTO;
  error?: string;
}

// 메인 타이틀 타입
export interface MainTitle {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

// 메인 타이틀 응답
export interface MainTitleResponse {
  success: boolean;
  mainTitle?: MainTitle | null;
  error?: string;
}

// 메인 타이틀 목록 응답
export interface MainTitleListResponse {
  success: boolean;
  mainTitles?: MainTitle[];
  error?: string;
}

// 유저 목록 응답
export interface UserListResponse {
  success: boolean;
  users?: User[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  error?: string;
}

// 서울 정비사업 업데이트 배치 타입
export interface SeoulUpdateBatch {
  id: string;
  status: string;
  source?: string;
  sourceLabel?: string;
  label?: string;
  fileName?: string;
  processedCount?: number;
  deletedCount?: number;
  ignoredCount?: number;
  insertedCount?: number;
  updatedCount?: number;
  skippedCount?: number;
  startedAt?: string;
  completedAt?: string;
  createdAt?: string;
  triggeredBy?: string;
  errorMessage?: string;
  stats?: {
    matched?: number;
    updated?: number;
    deleted?: number;
    inserted?: number;
    ignored?: number;
    skipped?: number;
    unmatched?: number;
    created?: number;
    changedZones?: number;
    partialCrawl?: boolean;
    skippedKnownDeadCafes?: number;
    [key: string]: unknown;
  };
}

export interface SeoulUpdateChange {
  action: string;
  businessNumber?: string;
  projectName?: string;
  message?: string;
}

export interface SeoulUpdateEntry {
  id?: string;
  originalId?: string | null;
  projectName?: string | null;
  renovationZoneName?: string | null;
  changeType?: string;
  changes?: Array<{
    field?: string;
    label?: string;
    before?: string | null;
    after?: string | null;
  }>;
}

export interface SeoulUpdateBatchDetail extends SeoulUpdateBatch {
  changes?: SeoulUpdateChange[];
  entries?: SeoulUpdateEntry[];
  errors?: string[];
}

export interface SeoulUpdateBatchListResponse {
  success: boolean;
  batches?: SeoulUpdateBatch[];
  data?: SeoulUpdateBatch[] | { batches: SeoulUpdateBatch[] };
  page?: number;
  limit?: number;
  total?: number;
  error?: string;
}

export interface SeoulUpdateBatchDetailResponse {
  success: boolean;
  batch?: SeoulUpdateBatchDetail;
  data?: SeoulUpdateBatchDetail;
  error?: string;
}

// 서울 공고 탐지 후보 타입
export type NoticeCandidateStatus = 'NEW' | 'REVIEWING' | 'APPLIED' | 'SKIPPED';

/** 필드별 현재값(before) → 반영예정값(after) */
export interface NoticeFieldDiff {
  before?: string | number | null;
  after?: string | number | null;
}

/** 탐지 건에서 사이트 반영이 예상되는 개별 사업/변경 항목 */
export interface NoticeCandidateUpdateItem {
  publicRenovationDataId?: string;
  matchedSiteId?: string;
  siteId?: string;
  projectName?: string;
  renovationZoneName?: string;
  name?: string;
  title?: string;
  businessNumber?: string;
  originalId?: string;
  district?: string;
  gu?: string;
  fromStage?: string;
  previousStage?: string;
  oldStage?: string;
  currentStage?: string;
  toStage?: string;
  newStage?: string;
  proposedStage?: string;
  targetStage?: string;
  unmatched?: boolean;
  matchConfidence?: number | string;
  matchMethod?: string;
  changedFieldCount?: number;
  fields?: Record<string, NoticeFieldDiff | string | number | null>;
  /** 관리자가 직접 고친 칸. 서버는 이 칸만 고시 값 대신 화면 값으로 저장한다. */
  editedFields?: string[];
  /** 고시에서 나온 행이 아니라 관리자가 추가한 사업 */
  added?: boolean;
  action?: string;
  message?: string;
  note?: string;
  summary?: string;
  [key: string]: unknown;
}

/** 저장값과 들어온 고시의 앞뒤 비교. storedDate 는 고시일·심의일·입력일 가운데 storedDateLabel 이 말하는 날짜다. */
export interface OlderNoticeField {
  field: string;
  label: string;
  storedValue: string | number | null;
  storedSource: string;
  storedDate: string | null;
  storedDateLabel: string | null;
  /** 저장값의 근거가 된 고시·심의. 예: 서울시 고시 제2026-701호 */
  storedSourceName?: string;
  /** 수동으로 넣은 고시·심의 값의 입력일. 비교에는 storedDate 를 쓴다. */
  storedEntryDate?: string;
  incomingValue: string | number | null;
  /** 고시가 아니라 관리자가 직접 적은 값 */
  handEdited?: boolean;
  reason?: string;
}

export interface OlderNoticeCheck {
  noticeDate: string | null;
  noticeDateLabel: string;
  /** true 이면 confirmOlderNotice 없이 보낸 반영을 서버가 거절한다 */
  needsConfirmation: boolean;
  sites: {
    publicRenovationDataId: string;
    originalId: string | null;
    projectName: string | null;
    newer: OlderNoticeField[];
    unknown: OlderNoticeField[];
  }[];
}

export interface NoticeCandidate {
  sourceDateNotice?: OlderNoticeCheck | null;
  /** 저장해 둔 초안이 있으면 저장한 시각 */
  draftSavedAt?: string | null;
  id: string;
  status: NoticeCandidateStatus;
  source?: string;
  title?: string;
  projectName?: string;
  businessNumber?: string;
  district?: string;
  gu?: string;
  url?: string;
  noticeDate?: string;
  publishedAt?: string;
  detectedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  reviewedAt?: string;
  summary?: string;
  content?: string;
  body?: string;
  rawContent?: string;
  html?: string;
  /** 사이트 반영 예정 항목 */
  updates?: NoticeCandidateUpdateItem[];
  unmatchedUpdates?: NoticeCandidateUpdateItem[];
  changes?: NoticeCandidateUpdateItem[];
  proposedChanges?: NoticeCandidateUpdateItem[];
  parsedItems?: NoticeCandidateUpdateItem[];
  parsedProjects?: NoticeCandidateUpdateItem[];
  projects?: NoticeCandidateUpdateItem[];
  matches?: NoticeCandidateUpdateItem[];
  detections?: NoticeCandidateUpdateItem[];
  items?: NoticeCandidateUpdateItem[];
  targets?: NoticeCandidateUpdateItem[];
  results?: NoticeCandidateUpdateItem[];
  siteUpdates?: NoticeCandidateUpdateItem[];
  applyPreview?: NoticeCandidateUpdateItem[] | Record<string, unknown>;
  parsedResult?: Record<string, unknown> | NoticeCandidateUpdateItem[];
  vision?: {
    isHousingProject?: boolean;
    housingSkipReason?: string | null;
    dong?: string | null;
    jibeon?: string | null;
    stageRaw?: string | null;
    areaSqm?: number | null;
    landAreaSqm?: number | null;
    floorAreaSqm?: number | null;
    far?: number | null;
    bcr?: number | null;
    floorsAbove?: number | null;
    floorsBelow?: number | null;
    newConstructionTotal?: number | null;
    salesTotal?: number | null;
    salesUnder60?: number | null;
    sales60to85?: number | null;
    salesOver85?: number | null;
    rentalTotal?: number | null;
    rentalUnder40?: number | null;
    rental40to50?: number | null;
    rentalOver50?: number | null;
    rentalUnconfirmed?: boolean;
    ownerCount?: number | null;
    zoneLabel?: string | null;
    zones?: Array<{
      zoneLabel?: string | null;
      changed?: boolean | null;
      dong?: string | null;
      jibeon?: string | null;
      areaSqm?: number | null;
      newConstructionTotal?: number | null;
      salesTotal?: number | null;
      rentalTotal?: number | null;
      ownerCount?: number | null;
    }> | null;
  } | null;
  [key: string]: unknown;
}

export interface NoticeCandidatePagination {
  page: number;
  limit: number;
  total: number;
  totalPages?: number;
}

export interface NoticeCandidateListResponse {
  success: boolean;
  candidates?: NoticeCandidate[];
  candidate?: NoticeCandidate;
  data?:
    | NoticeCandidate[]
    | {
        candidates?: NoticeCandidate[];
        items?: NoticeCandidate[];
        candidate?: NoticeCandidate;
        pagination?: NoticeCandidatePagination;
      };
  pagination?: NoticeCandidatePagination;
  error?: string;
}

export interface NoticeCandidateDetailResponse {
  success: boolean;
  candidate?: NoticeCandidate;
  data?: NoticeCandidate | { candidate?: NoticeCandidate };
  error?: string;
}

export interface NoticeCandidateApplyResult {
  appliedCount?: number;
  appliedFields?: string[] | Record<string, unknown>[];
  skippedCount?: number;
  unmatchedCount?: number;
  /** 사업장별로 실제로 바뀐 값 */
  applied?: NoticeAppliedSite[];
  message?: string;
}

export interface NoticeAppliedSite {
  publicRenovationDataId: string;
  projectName?: string | null;
  changes?: { field: string; label: string; before: string; after: string; handEdited?: boolean }[];
}

export interface NoticeCandidateUpdateResponse {
  success: boolean;
  candidate?: NoticeCandidate;
  data?:
    | NoticeCandidate
    | {
        candidate?: NoticeCandidate;
        appliedCount?: number;
        appliedFields?: string[] | Record<string, unknown>[];
        applyResult?: NoticeCandidateApplyResult;
      };
  appliedCount?: number;
  appliedFields?: string[] | Record<string, unknown>[];
  applyResult?: NoticeCandidateApplyResult;
  applied?: NoticeAppliedSite[];
  draftSaved?: boolean;
  error?: string;
  message?: string;
}

/** 사업장 검색 결과 (반영 대상 선택용) */
export interface NoticeSiteSearchItem {
  id: string;
  projectName?: string;
  renovationZoneName?: string;
  district?: string;
  address?: string;
  currentStage?: string;
  originalId?: string;
  businessNumber?: string;
  newConstructionUnits?: number | null;
  rentalUnits?: number | null;
  totalSaleUnits?: number | null;
  generalSaleUnits?: number | null;
  newConstructionFloors?: number | null;
  projectAreaM2?: string | null;
  volumeRatio?: string | null;
  buildingCoverageRatio?: string | null;
  [key: string]: unknown;
}

/** 맞는 사업장이 없을 때 새로 만들 서울 사업장 */
export interface NoticeNewSiteInput {
  projectName: string;
  district: string;
  representativeLot: string;
  projectType: string;
}

export interface NoticeNewSiteSuggestion extends NoticeNewSiteInput {
  lotSource: 'body' | 'title' | null;
  lookupFailed: boolean;
  districts: string[];
  projectTypes: string[];
}

export interface NoticeCreatedSite {
  id: string;
  originalId: string;
  projectName: string;
  address: string;
  located: boolean;
}

export interface NoticeSiteSearchResponse {
  success?: boolean;
  sites?: NoticeSiteSearchItem[];
  items?: NoticeSiteSearchItem[];
  data?: NoticeSiteSearchItem[] | {
    sites?: NoticeSiteSearchItem[];
    items?: NoticeSiteSearchItem[];
    results?: NoticeSiteSearchItem[];
  };
  error?: string;
}

// 1:1 문의 타입
export type InquiryStatus = "PENDING" | "ANSWERED";

export type InquiryCategory = "결제/환불" | "비교/리포트" | "데이터/정보" | "기타";

export interface InquiryUser {
  id: string;
  nickname: string;
  email?: string | null;
  phoneNumber?: string | null;
  kakaoId?: string;
  isDeleted?: boolean;
}

export interface Inquiry {
  id: string;
  userId: string;
  category: InquiryCategory | string;
  title: string;
  content: string;
  status: InquiryStatus;
  answer?: string | null;
  answeredAt?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: InquiryUser;
}

export interface InquiryListResponse {
  success: boolean;
  inquiries?: Inquiry[];
  counts?: Partial<Record<InquiryStatus, number>>;
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  error?: string;
}

export interface InquiryDetailResponse {
  success: boolean;
  inquiry?: Inquiry;
  message?: string;
  error?: string;
}

// ─── 유료 리포트 결제 내역 (UserPaidReport) ───

export type PaidReportViewedFilter = "all" | "viewed" | "unviewed";

export type PaidReportPeriodFilter = "7d" | "1m" | "all" | "custom";

export interface PaidReportUser {
  id: string;
  nickname: string;
  email?: string | null;
  phoneNumber?: string | null;
  isDeleted?: boolean;
}

/** 목록용 — 스냅샷 본문 제외 */
export interface PaidReportListItem {
  id: string;
  userId: string;
  orderId: string;
  paymentKey: string;
  paidAmount: number;
  siteAId: string;
  siteBId: string;
  siteAName?: string | null;
  siteBName?: string | null;
  disclaimerAgreed: boolean;
  refundPolicyAgreed: boolean;
  agreedAt: string;
  termsVersion: string;
  userIp?: string | null;
  userAgent?: string | null;
  firstViewedAt?: string | null;
  viewCount: number;
  engineVersion: string;
  createdAt: string;
  updatedAt: string;
  user?: PaidReportUser;
}

/** 상세용 — 결제 당시 입력·산출 스냅샷 포함 */
export interface PaidReportDetail extends PaidReportListItem {
  inputSnapshot?: Record<string, unknown> | unknown[] | null;
  resultSnapshot?: Record<string, unknown> | unknown[] | null;
}

export interface PaidReportListResponse {
  success: boolean;
  reports?: PaidReportListItem[];
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  counts?: {
    all: number;
    viewed: number;
    unviewed: number;
  };
  error?: string;
}

export interface PaidReportDetailResponse {
  success: boolean;
  report?: PaidReportDetail;
  error?: string;
  message?: string;
}

export interface PaidReportListParams {
  keyword?: string;
  period?: PaidReportPeriodFilter;
  from?: string;
  to?: string;
  viewed?: PaidReportViewedFilter;
  page?: number;
  limit?: number;
}
