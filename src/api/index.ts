import axios from "axios";
import type { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import type {
  Admin,
  AdminLoginResponse,
  AdminListResponse,
  SubmissionListResponse,
  PriceListResponse,
  RenovationPlaceSubmission,
  RenovationPrice,
  PublicRenovationData,
  User,
  UserFavoriteRenovation,
  MainTitleResponse,
  MainTitleListResponse,
  ApiResponse,
  PriceGroupListResponse,
  PriceGroupDetailResponse,
  PriceCandidateStatus,
  UserListResponse,
  SeoulUpdateBatchListResponse,
  SeoulUpdateBatchDetailResponse,
  SeoulUpdateBatch,
  SeoulUpdateBatchDetail,
  SeoulUpdateChange,
  SeoulUpdateEntry,
  NoticeCandidate,
  NoticeCandidateApplyResult,
  NoticeCandidateDetailResponse,
  NoticeCandidateListResponse,
  NoticeCandidateStatus,
  NoticeCandidateUpdateItem,
  NoticeCandidateUpdateResponse,
  NoticeCreatedSite,
  NoticeNewSiteInput,
  NoticeNewSiteSuggestion,
  NoticeSiteSearchItem,
  NoticeSiteSearchResponse,
  OlderNoticeCheck,
  InquiryCategory,
  InquiryStatus,
  InquiryListResponse,
  InquiryDetailResponse,
  PaidReportListParams,
  PaidReportListResponse,
  PaidReportDetailResponse,
} from "../types";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

export const ADMIN_UNAUTHORIZED_EVENT = "admin:unauthorized";

// Axios 인스턴스 생성 (쿠키 포함)
const apiClient = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

type RetryRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

let isRefreshing = false;
const requestQueue: Array<{
  resolve: (value: AxiosResponse) => void;
  reject: (reason?: any) => void;
  config: RetryRequestConfig;
}> = [];

const processQueue = (error?: any) => {
  while (requestQueue.length > 0) {
    const queued = requestQueue.shift();
    if (!queued) continue;

    if (error) {
      queued.reject(error);
    } else {
      apiClient.request(queued.config).then(queued.resolve).catch(queued.reject);
    }
  }
};

const REFRESH_ENDPOINT = "/api/admin/refresh";

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error?.response?.status;
    const originalRequest = error.config as RetryRequestConfig | undefined;

    if (status === 401 || status === 419) {
      if (!originalRequest || originalRequest._retry) {
        window.dispatchEvent(new CustomEvent(ADMIN_UNAUTHORIZED_EVENT));
        return Promise.reject(error);
      }

      if (originalRequest.url?.includes(REFRESH_ENDPOINT)) {
        window.dispatchEvent(new CustomEvent(ADMIN_UNAUTHORIZED_EVENT));
        return Promise.reject(error);
      }

      originalRequest._retry = true;

      return new Promise<AxiosResponse>((resolve, reject) => {
        requestQueue.push({ resolve, reject, config: originalRequest });

        if (!isRefreshing) {
          isRefreshing = true;
          apiClient
            .post<ApiResponse<null>>(REFRESH_ENDPOINT)
            .then((response) => {
              if (!response.data?.success) {
                throw new Error(response.data?.error || "토큰 갱신에 실패했습니다.");
              }
              processQueue();
            })
            .catch((refreshError) => {
              processQueue(refreshError);
              window.dispatchEvent(new CustomEvent(ADMIN_UNAUTHORIZED_EVENT));
            })
            .finally(() => {
              isRefreshing = false;
            });
        }
      });
    }

    return Promise.reject(error);
  }
);

// 어드민 API
export const adminApi = {
  // 어드민 로그인
  login: async (email: string, password: string): Promise<AdminLoginResponse> => {
    const response = await apiClient.post<AdminLoginResponse>("/api/admin/login", {
      email,
      password,
    });
    return response.data;
  },

  // 어드민 Refresh Token으로 Access Token 갱신
  refresh: async (): Promise<ApiResponse<null>> => {
    const response = await apiClient.post<ApiResponse<null>>("/api/admin/refresh");
    return response.data;
  },

  // 어드민 로그아웃
  logout: async (): Promise<ApiResponse<null>> => {
    const response = await apiClient.post<ApiResponse<null>>("/api/admin/logout");
    return response.data;
  },

  // 어드민 생성
  create: async (
    email: string,
    nickname: string,
    password: string
  ): Promise<ApiResponse<Admin>> => {
    const response = await apiClient.post<ApiResponse<Admin>>("/api/admin", {
      email,
      nickname,
      password,
    });
    return response.data;
  },

  // 어드민 목록 조회
  getList: async (params?: { page?: number; limit?: number }): Promise<AdminListResponse> => {
    const response = await apiClient.get<AdminListResponse>("/api/admin", { params });
    return response.data;
  },

  // 어드민 상세 조회
  getById: async (id: string): Promise<ApiResponse<Admin>> => {
    const response = await apiClient.get<ApiResponse<Admin>>(`/api/admin/${id}`);
    return response.data;
  },

  // 어드민 수정
  update: async (
    id: string,
    data: { email?: string; nickname?: string; password?: string }
  ): Promise<ApiResponse<Admin>> => {
    const response = await apiClient.put<ApiResponse<Admin>>(`/api/admin/${id}`, data);
    return response.data;
  },

  // 어드민 삭제
  delete: async (id: string): Promise<ApiResponse<null>> => {
    const response = await apiClient.delete<ApiResponse<null>>(`/api/admin/${id}`);
    return response.data;
  },

  // 사업 예정지 신청 목록 조회 (PENDING, APPROVED, REJECTED)
  getSubmissions: async (
    status?: "PENDING" | "APPROVED" | "REJECTED"
  ): Promise<SubmissionListResponse> => {
    const params = status ? { status } : {};
    const response = await apiClient.get<SubmissionListResponse>("/api/admin/submissions", {
      params,
    });
    return response.data;
  },

  // 사업 예정지 신청 승인
  approveSubmission: async (id: string): Promise<ApiResponse<RenovationPlaceSubmission>> => {
    const response = await apiClient.put<ApiResponse<RenovationPlaceSubmission>>(
      `/api/admin/submission/${id}/approve`
    );
    return response.data;
  },

  // 사업 예정지 신청 거절
  rejectSubmission: async (
    id: string,
    rejectionReason: string
  ): Promise<ApiResponse<RenovationPlaceSubmission>> => {
    const response = await apiClient.put<ApiResponse<RenovationPlaceSubmission>>(
      `/api/admin/submission/${id}/reject`,
      {
        rejectionReason,
      }
    );
    return response.data;
  },

  // 가격 목록 조회
  getPrices: async (
    dataType?: "PUBLIC_DATA" | "SUBMISSION",
    isDisplayed?: boolean
  ): Promise<PriceListResponse> => {
    const params: any = {};
    if (dataType) params.dataType = dataType;
    if (isDisplayed !== undefined) params.isDisplayed = isDisplayed.toString();
    const response = await apiClient.get<PriceListResponse>("/api/admin/prices", { params });
    return response.data;
  },

  // 가격 그룹 목록 조회
  getPriceGroups: async (
    params?: {
      page?: number;
      pageSize?: number;
      dataType?: "PUBLIC_DATA" | "SUBMISSION";
      status?: "ALL" | "PENDING" | "NEEDS_REVIEW" | "DISPLAYED";
      keyword?: string;
    }
  ): Promise<PriceGroupListResponse> => {
    const response = await apiClient.get<PriceGroupListResponse>("/api/admin/price-groups", {
      params,
    });
    return response.data;
  },

  // 가격 그룹 상세 조회
  getPriceGroupDetail: async (groupId: string): Promise<PriceGroupDetailResponse> => {
    const response = await apiClient.get<PriceGroupDetailResponse>(
      `/api/admin/price-groups/${groupId}`
    );
    return response.data;
  },

  // 특정 가격을 노출 가격으로 지정
  setDisplayedPrice: async (
    groupId: string,
    priceId: string
  ): Promise<ApiResponse<RenovationPrice>> => {
    const response = await apiClient.put<ApiResponse<RenovationPrice>>(
      `/api/admin/price-groups/${groupId}/display`,
      {
        priceId,
      }
    );
    return response.data;
  },

  // 가격 상태 변경 (노출 제외)
  updatePriceStatus: async (
    priceId: string,
    payload: {
      status: Exclude<PriceCandidateStatus, "DISPLAYED">;
      memo?: string;
    }
  ): Promise<ApiResponse<RenovationPrice>> => {
    const response = await apiClient.put<ApiResponse<RenovationPrice>>(
      `/api/admin/price/${priceId}/status`,
      payload
    );
    return response.data;
  },

  // 가격 승인 (isDisplayed = true 설정)
  approvePrice: async (id: string): Promise<ApiResponse<RenovationPrice>> => {
    const response = await apiClient.put<ApiResponse<RenovationPrice>>(
      `/api/admin/price/${id}/approve`
    );
    return response.data;
  },

  // 가격 선택 (작업장에 가격 연결)
  selectPrice: async (
    renovationPriceId: string,
    referenceId: string,
    dataType: "PUBLIC_DATA" | "SUBMISSION"
  ): Promise<ApiResponse<any>> => {
    const response = await apiClient.put<ApiResponse<any>>("/api/admin/price/select", {
      renovationPriceId,
      referenceId,
      dataType,
    });
    return response.data;
  },

  // 유저 목록 조회
  getUsers: async (params?: {
    page?: number;
    limit?: number;
    keyword?: string;
  }): Promise<UserListResponse> => {
    // 빈 문자열인 경우 파라미터에서 제외
    const filteredParams = { ...params };
    if (filteredParams.keyword === "") {
      delete filteredParams.keyword;
    }

    const response = await apiClient.get<UserListResponse>("/api/admin/users", {
      params: filteredParams,
    });
    return response.data;
  },

  // 유저 강제 탈퇴 처리
  withdrawUser: async (id: string): Promise<ApiResponse<null>> => {
    const response = await apiClient.delete<ApiResponse<null>>(`/api/admin/users/${id}`);
    return response.data;
  },

  // 1:1 문의 목록 조회 (최신순, status/category 필터)
  getInquiries: async (params?: {
    status?: InquiryStatus;
    category?: InquiryCategory;
    page?: number;
    limit?: number;
  }): Promise<InquiryListResponse> => {
    const response = await apiClient.get<InquiryListResponse>("/api/admin/inquiries", {
      params,
    });
    return response.data;
  },

  // 1:1 문의 상세 조회
  getInquiryById: async (id: string): Promise<InquiryDetailResponse> => {
    const response = await apiClient.get<InquiryDetailResponse>(`/api/admin/inquiries/${id}`);
    return response.data;
  },

  // 1:1 문의 답변 등록/수정 (status → ANSWERED)
  answerInquiry: async (id: string, answer: string): Promise<InquiryDetailResponse> => {
    const response = await apiClient.put<InquiryDetailResponse>(
      `/api/admin/inquiries/${id}/answer`,
      { answer }
    );
    return response.data;
  },

  // 유료 리포트 결제 내역 목록
  getPaidReports: async (params?: PaidReportListParams): Promise<PaidReportListResponse> => {
    const filtered: Record<string, string | number> = {};
    if (params) {
      if (params.keyword?.trim()) filtered.keyword = params.keyword.trim();
      if (params.period && params.period !== "custom") filtered.period = params.period;
      if (params.period === "custom") {
        if (params.from) filtered.from = params.from;
        if (params.to) filtered.to = params.to;
      }
      if (params.viewed && params.viewed !== "all") filtered.viewed = params.viewed;
      if (params.page) filtered.page = params.page;
      if (params.limit) filtered.limit = params.limit;
    }
    const response = await apiClient.get<PaidReportListResponse>("/api/admin/paid-reports", {
      params: filtered,
    });
    return response.data;
  },

  // 유료 리포트 결제 상세 (스냅샷 포함)
  getPaidReportById: async (id: string): Promise<PaidReportDetailResponse> => {
    const response = await apiClient.get<PaidReportDetailResponse>(
      `/api/admin/paid-reports/${id}`
    );
    return response.data;
  },

  // 유료 리포트 결제 내역 CSV 다운로드 (법적 증적)
  exportPaidReportsCsv: async (
    params?: Omit<PaidReportListParams, "page" | "limit">
  ): Promise<{ blob: Blob; filename: string }> => {
    const filtered: Record<string, string> = {};
    if (params) {
      if (params.keyword?.trim()) filtered.keyword = params.keyword.trim();
      if (params.period && params.period !== "custom") filtered.period = params.period;
      if (params.period === "custom") {
        if (params.from) filtered.from = params.from;
        if (params.to) filtered.to = params.to;
      }
      if (params.viewed && params.viewed !== "all") filtered.viewed = params.viewed;
    }
    const response = await apiClient.get("/api/admin/paid-reports/export", {
      params: filtered,
      responseType: "blob",
      timeout: 120000,
    });

    const disposition = response.headers["content-disposition"] as string | undefined;
    let filename = `paid-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    if (disposition) {
      const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      const plainMatch = disposition.match(/filename="?([^";\n]+)"?/i);
      if (utf8Match?.[1]) {
        filename = decodeURIComponent(utf8Match[1]);
      } else if (plainMatch?.[1]) {
        filename = plainMatch[1];
      }
    }

    return { blob: response.data, filename };
  },
};

// 인증 API (일반 유저용)
export const authApi = {
  // 카카오 로그인 콜백
  kakaoCallback: async (code: string): Promise<ApiResponse<User>> => {
    const response = await apiClient.post<ApiResponse<User>>("/api/auth/kakao/callback", { code });
    return response.data;
  },

  // Refresh Token으로 Access Token 갱신
  refresh: async (): Promise<ApiResponse<null>> => {
    const response = await apiClient.post<ApiResponse<null>>("/api/auth/refresh");
    return response.data;
  },

  // 로그아웃
  logout: async (): Promise<ApiResponse<null>> => {
    const response = await apiClient.post<ApiResponse<null>>("/api/auth/logout");
    return response.data;
  },
};

// 사업 예정지 신청 API
export const submissionApi = {
  // 승인된 사업 예정지 목록 조회 (공개)
  getApproved: async (): Promise<ApiResponse<RenovationPlaceSubmission[]>> => {
    const response = await apiClient.get<ApiResponse<RenovationPlaceSubmission[]>>(
      "/api/submission/approved"
    );
    return response.data;
  },

  // 사업 예정지 신청 생성
  create: async (
    data: Partial<RenovationPlaceSubmission>
  ): Promise<ApiResponse<RenovationPlaceSubmission>> => {
    const response = await apiClient.post<ApiResponse<RenovationPlaceSubmission>>(
      "/api/submission",
      data
    );
    return response.data;
  },

  // 내 사업 예정지 신청 목록 조회
  getMyList: async (): Promise<ApiResponse<RenovationPlaceSubmission[]>> => {
    const response = await apiClient.get<ApiResponse<RenovationPlaceSubmission[]>>(
      "/api/submission"
    );
    return response.data;
  },

  // 사업 예정지 신청 상세 조회
  getById: async (id: string): Promise<ApiResponse<RenovationPlaceSubmission>> => {
    const response = await apiClient.get<ApiResponse<RenovationPlaceSubmission>>(
      `/api/submission/${id}`
    );
    return response.data;
  },

  // 사업 예정지 신청 수정
  update: async (
    id: string,
    data: Partial<RenovationPlaceSubmission>
  ): Promise<ApiResponse<RenovationPlaceSubmission>> => {
    const response = await apiClient.put<ApiResponse<RenovationPlaceSubmission>>(
      `/api/submission/${id}`,
      data
    );
    return response.data;
  },

  // 사업 예정지 신청 삭제
  delete: async (id: string): Promise<ApiResponse<null>> => {
    const response = await apiClient.delete<ApiResponse<null>>(`/api/submission/${id}`);
    return response.data;
  },
};

// 가격 API
export const priceApi = {
  // 가격 입력
  create: async (
    referenceId: string,
    dataType: "PUBLIC_DATA" | "SUBMISSION",
    data: {
      minPrice: number | string;
      maxPrice: number | string;
      minimumInitialInvestment?: number | string | null;
      premium?: number | string | null;
      memo?: string | null;
      evidence?: string | null;
      attachments?: any[] | null;
    }
  ): Promise<ApiResponse<RenovationPrice>> => {
    const response = await apiClient.post<ApiResponse<RenovationPrice>>("/api/price", {
      referenceId,
      dataType,
      ...data,
    });
    return response.data;
  },

  // 내가 입력한 가격 목록 조회
  getMyList: async (): Promise<PriceListResponse> => {
    const response = await apiClient.get<PriceListResponse>("/api/price");
    return response.data;
  },

  // 특정 작업장의 승인된 가격 목록 조회 (공개)
  getDisplayed: async (publicRenovationDataId: string): Promise<ApiResponse<RenovationPrice[]>> => {
    const response = await apiClient.get<ApiResponse<RenovationPrice[]>>(
      `/api/price/displayed/${publicRenovationDataId}`
    );
    return response.data;
  },

  // 특정 작업장의 어드민이 선택한 가격 조회 (공개)
  getApproved: async (
    referenceId: string,
    dataType: "PUBLIC_DATA" | "SUBMISSION"
  ): Promise<ApiResponse<RenovationPrice>> => {
    const response = await apiClient.get<ApiResponse<RenovationPrice>>("/api/price/approved", {
      params: {
        referenceId,
        dataType,
      },
    });
    return response.data;
  },
};

// 북마크 API
export const favoriteApi = {
  // 북마크 추가
  create: async (
    referenceId: string,
    dataType: "PUBLIC_DATA" | "SUBMISSION"
  ): Promise<ApiResponse<UserFavoriteRenovation>> => {
    const response = await apiClient.post<ApiResponse<UserFavoriteRenovation>>("/api/favorite", {
      referenceId,
      dataType,
    });
    return response.data;
  },

  // 내 북마크 목록 조회
  getMyList: async (): Promise<ApiResponse<UserFavoriteRenovation[]>> => {
    const response = await apiClient.get<ApiResponse<UserFavoriteRenovation[]>>("/api/favorite");
    return response.data;
  },

  // 북마크 삭제
  delete: async (id: string): Promise<ApiResponse<null>> => {
    const response = await apiClient.delete<ApiResponse<null>>(`/api/favorite/${id}`);
    return response.data;
  },
};

// 공공데이터 API
export const apiDataApi = {
  // 공공데이터 동기화
  sync: async (): Promise<ApiResponse<null>> => {
    const response = await apiClient.post<ApiResponse<null>>("/api/api-data/sync", undefined, {
      timeout: 120000,
    });
    return response.data;
  },

  // 공공데이터 상세 조회
  getById: async (id: string): Promise<ApiResponse<PublicRenovationData>> => {
    const response = await apiClient.get<ApiResponse<PublicRenovationData>>(`/api/api-data/${id}`);
    return response.data;
  },

  getSiteDetail: async (id: string): Promise<Record<string, unknown> | null> => {
    try {
      const admin = await apiClient.get<ApiResponse<PublicRenovationData>>(`/api/api-data/${id}`);
      const data = (admin.data as any)?.data || admin.data;
      if (data && typeof data === 'object' && (data as any).id) {
        return data as Record<string, unknown>;
      }
    } catch {
      // 공개 상세로 한 번 더 시도
    }
    try {
      const publicDetail = await apiClient.get(`/api/submission/public/${id}`);
      const data = publicDetail.data?.data || publicDetail.data;
      if (data && typeof data === 'object' && data.id) return data as Record<string, unknown>;
    } catch {
      return null;
    }
    return null;
  },
};

// 메인 타이틀 API
export const mainTitleApi = {
  // 메인 타이틀 조회 (최신 1개, 인증 불필요)
  get: async (): Promise<MainTitleResponse> => {
    const response = await apiClient.get<MainTitleResponse>("/api/main-title");
    return response.data;
  },

  // 어드민: 메인 타이틀 생성
  create: async (title: string): Promise<MainTitleResponse> => {
    const response = await apiClient.post<MainTitleResponse>("/api/main-title", { title });
    return response.data;
  },

  // 어드민: 메인 타이틀 목록 조회
  getList: async (): Promise<MainTitleListResponse> => {
    const response = await apiClient.get<MainTitleListResponse>("/api/main-title/list");
    return response.data;
  },

  // 어드민: 메인 타이틀 단일 조회
  getById: async (id: string): Promise<MainTitleResponse> => {
    const response = await apiClient.get<MainTitleResponse>(`/api/main-title/${id}`);
    return response.data;
  },

  // 어드민: 메인 타이틀 수정
  update: async (id: string, title: string): Promise<MainTitleResponse> => {
    const response = await apiClient.put<MainTitleResponse>(`/api/main-title/${id}`, {
      title,
    });
    return response.data;
  },

  // 어드민: 메인 타이틀 삭제
  delete: async (id: string): Promise<ApiResponse<null>> => {
    const response = await apiClient.delete<ApiResponse<null>>(`/api/main-title/${id}`);
    return response.data;
  },
};

// 엑셀 업로드 API
export const excelApi = {
  upload: async (file: File): Promise<{ success: boolean; message: string; details?: { processedCount: number; deletedCount: number; ignoredCount: number } }> => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/api/admin/excel/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
    });
    return response.data;
  },

  download: async (): Promise<{ blob: Blob; filename: string }> => {
    const response = await apiClient.get('/api/admin/excel/download', {
      responseType: 'blob',
      timeout: 120000,
    });

    const disposition = response.headers['content-disposition'] as string | undefined;
    let filename = 'seoul_renovation_latest.xlsx';
    if (disposition) {
      const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      const plainMatch = disposition.match(/filename="?([^";\n]+)"?/i);
      if (utf8Match?.[1]) {
        filename = decodeURIComponent(utf8Match[1]);
      } else if (plainMatch?.[1]) {
        filename = plainMatch[1];
      }
    }

    return { blob: response.data, filename };
  },
};

const extractBatches = (response: SeoulUpdateBatchListResponse): SeoulUpdateBatch[] => {
  if (Array.isArray(response.batches)) return response.batches;
  if (Array.isArray(response.data)) return response.data;
  if (response.data && Array.isArray((response.data as { batches?: SeoulUpdateBatch[] }).batches)) {
    return (response.data as { batches: SeoulUpdateBatch[] }).batches;
  }
  return [];
};

const toAdminAction = (changeType?: string) => {
  if (changeType === 'CREATED' || changeType === 'INSERT') return 'INSERT';
  if (changeType === 'DELETED' || changeType === 'DELETE') return 'DELETE';
  return 'UPDATE';
};

const formatEntryChanges = (entry: SeoulUpdateEntry): string | undefined => {
  if (!Array.isArray(entry.changes) || entry.changes.length === 0) return undefined;
  return entry.changes
    .map((change) => {
      const label = change.label || change.field || '필드';
      const before = change.before ?? '(비움)';
      const after = change.after ?? '(비움)';
      return `${label} ${before} → ${after}`;
    })
    .join('; ');
};

const changesFromEntries = (entries?: SeoulUpdateEntry[]): SeoulUpdateChange[] => {
  if (!Array.isArray(entries)) return [];
  return entries.map((entry) => ({
    action: toAdminAction(entry.changeType),
    businessNumber: entry.originalId || undefined,
    projectName: entry.projectName || entry.renovationZoneName || undefined,
    message: formatEntryChanges(entry),
  }));
};

const normalizeBatch = <T extends SeoulUpdateBatch>(batch: T): T => {
  const stats = batch.stats || {};
  return {
    ...batch,
    fileName: batch.fileName || batch.label || batch.sourceLabel || batch.triggeredBy,
    processedCount: batch.processedCount ?? stats.matched ?? stats.changedZones ?? 0,
    updatedCount: batch.updatedCount ?? stats.updated ?? 0,
    insertedCount: batch.insertedCount ?? stats.inserted ?? stats.created ?? 0,
    deletedCount: batch.deletedCount ?? stats.deleted ?? 0,
    ignoredCount: batch.ignoredCount ?? stats.ignored ?? stats.unmatched ?? 0,
    skippedCount: batch.skippedCount ?? stats.skipped ?? 0,
  };
};

const normalizeBatchDetail = (batch: SeoulUpdateBatchDetail): SeoulUpdateBatchDetail => {
  const normalized = normalizeBatch(batch);
  const changes = Array.isArray(normalized.changes) && normalized.changes.length > 0
    ? normalized.changes
    : changesFromEntries(normalized.entries);
  return {
    ...normalized,
    changes,
  };
};

const extractBatchDetail = (response: SeoulUpdateBatchDetailResponse): SeoulUpdateBatchDetail | null => {
  if (response.batch) return normalizeBatchDetail(response.batch);
  if (response.data) return normalizeBatchDetail(response.data);
  return null;
};

// 서울 정비사업 업데이트 히스토리 API
export const seoulUpdatesApi = {
  getBatches: async (params?: { page?: number; limit?: number }): Promise<{
    batches: SeoulUpdateBatch[];
    page: number;
    limit: number;
    total: number;
  }> => {
    const page = params?.page ?? 1;
    const limit = params?.limit ?? 20;
    const response = await apiClient.get<SeoulUpdateBatchListResponse>('/api/admin/seoul-updates/batches', {
      params: { page, limit },
    });
    if (!response.data?.success) {
      throw new Error(response.data?.error || '배치 목록을 불러오지 못했습니다.');
    }
    const batches = extractBatches(response.data).map((batch) => normalizeBatch(batch));
    return {
      batches,
      page: response.data.page ?? page,
      limit: response.data.limit ?? limit,
      total: response.data.total ?? batches.length,
    };
  },

  getBatchById: async (batchId: string): Promise<SeoulUpdateBatchDetail> => {
    const response = await apiClient.get<SeoulUpdateBatchDetailResponse>(
      `/api/admin/seoul-updates/batches/${batchId}`
    );
    if (!response.data?.success) {
      throw new Error(response.data?.error || '배치 상세를 불러오지 못했습니다.');
    }
    const batch = extractBatchDetail(response.data);
    if (!batch) {
      throw new Error('배치 상세 데이터가 없습니다.');
    }
    return batch;
  },
};

const isNoticeCandidate = (value: unknown): value is NoticeCandidate => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const hasId = typeof record.id === 'string' || typeof record.id === 'number';
  return hasId && typeof record.status === 'string';
};

const normalizeNoticeCandidate = (value: NoticeCandidate): NoticeCandidate => ({
  ...value,
  id: String(value.id),
});

const extractNoticeCandidates = (response: NoticeCandidateListResponse): NoticeCandidate[] => {
  if (Array.isArray(response.candidates)) return response.candidates;
  if (Array.isArray(response.data)) return response.data;
  if (response.data && !Array.isArray(response.data) && Array.isArray(response.data.candidates)) {
    return response.data.candidates;
  }
  if (response.data && !Array.isArray(response.data) && Array.isArray(response.data.items)) {
    return response.data.items;
  }
  return [];
};

const extractNoticeCandidateDetail = (
  response: NoticeCandidateDetailResponse | NoticeCandidateUpdateResponse
): NoticeCandidate | null => {
  if (response.candidate && isNoticeCandidate(response.candidate)) {
    return normalizeNoticeCandidate(response.candidate);
  }
  if (isNoticeCandidate(response.data)) return normalizeNoticeCandidate(response.data);
  if (
    response.data &&
    typeof response.data === 'object' &&
    !Array.isArray(response.data) &&
    'candidate' in response.data &&
    isNoticeCandidate(response.data.candidate)
  ) {
    return normalizeNoticeCandidate(response.data.candidate);
  }
  return null;
};

const extractNoticePagination = (
  response: NoticeCandidateListResponse,
  fallback: { page: number; limit: number; total: number }
) => {
  const nestedPagination =
    response.data && !Array.isArray(response.data) ? response.data.pagination : undefined;
  const pagination = response.pagination || nestedPagination;
  if (!pagination) return fallback;
  return {
    page: pagination.page ?? fallback.page,
    limit: pagination.limit ?? fallback.limit,
    total: pagination.total ?? fallback.total,
    totalPages: pagination.totalPages,
  };
};

const extractApplyResult = (
  response: NoticeCandidateUpdateResponse
): NoticeCandidateApplyResult | null => {
  if (response.applyResult) return response.applyResult;
  if (typeof response.appliedCount === 'number' || response.appliedFields) {
    return {
      appliedCount: response.appliedCount,
      appliedFields: response.appliedFields,
      applied: response.applied,
      message: response.message,
    };
  }
  if (response.data && typeof response.data === 'object' && !Array.isArray(response.data) && !isNoticeCandidate(response.data)) {
    const nested = response.data as {
      applyResult?: NoticeCandidateApplyResult;
      appliedCount?: number;
      appliedFields?: string[] | Record<string, unknown>[];
    };
    if (nested.applyResult) return nested.applyResult;
    if (typeof nested.appliedCount === 'number' || nested.appliedFields) {
      return {
        appliedCount: nested.appliedCount,
        appliedFields: nested.appliedFields,
      };
    }
  }
  return null;
};

/** 저장값이 더 새 값이라 서버가 반영을 거절한 응답(409)이면 비교 내용을 돌려준다 */
export const readOlderNoticeRefusal = (error: unknown): OlderNoticeCheck | null => {
  if (!axios.isAxiosError(error) || error.response?.status !== 409) return null;
  const data = error.response.data;
  return data?.code === 'OLDER_NOTICE_CONFIRMATION_REQUIRED' ? data.sourceDateNotice ?? null : null;
};

/** 같은 지번·이름의 사업장이 있어 서버가 새 사업장을 만들지 않았으면 그 목록 */
export const readSimilarSitesRefusal = (error: unknown): NoticeSiteSearchItem[] | null => {
  if (!axios.isAxiosError(error) || error.response?.status !== 409) return null;
  const data = error.response.data;
  return data?.code === 'SIMILAR_SITE' && Array.isArray(data.similarSites) ? data.similarSites : null;
};

// 서울 공고 탐지 후보 API
export const seoulNoticeCandidatesApi = {
  getCandidates: async (params: {
    page?: number;
    limit?: number;
    status?: NoticeCandidateStatus;
    source?: string;
    search?: string;
  } = {}): Promise<{
    candidates: NoticeCandidate[];
    pagination: { page: number; limit: number; total: number; totalPages?: number };
  }> => {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const search = params.search?.trim();
    const response = await apiClient.get<NoticeCandidateListResponse>(
      '/api/admin/seoul-notices/candidates',
      {
        params: {
          page,
          limit,
          ...(params.status ? { status: params.status } : {}),
          ...(params.source ? { source: params.source } : {}),
          ...(search
            ? { search, keyword: search, q: search, title: search }
            : {}),
        },
      }
    );
    if (!response.data?.success) {
      throw new Error(response.data?.error || '탐지 목록을 불러오지 못했습니다.');
    }
    const candidates = extractNoticeCandidates(response.data);
    return {
      candidates,
      pagination: extractNoticePagination(response.data, {
        page,
        limit,
        total: candidates.length,
      }),
    };
  },

  getCandidateById: async (id: string): Promise<NoticeCandidate> => {
    const response = await apiClient.get<NoticeCandidateDetailResponse>(
      `/api/admin/seoul-notices/candidates/${id}`
    );
    if (!response.data?.success) {
      throw new Error(response.data?.error || '탐지 상세를 불러오지 못했습니다.');
    }
    const candidate = extractNoticeCandidateDetail(response.data);
    if (!candidate) {
      throw new Error('탐지 상세 데이터가 없습니다.');
    }
    return candidate;
  },

  updateStatus: async (
    id: string,
    status: NoticeCandidateStatus,
    options: {
      content?: string;
      updates?: NoticeCandidateUpdateItem[];
      confirmOlderNotice?: boolean;
    } = {}
  ): Promise<{
    candidate: NoticeCandidate | null;
    applyResult: NoticeCandidateApplyResult | null;
    message?: string;
  }> => {
    // 반영하기(APPLIED)는 DB 다건 갱신으로 시간이 걸릴 수 있어 타임아웃을 늘림
    const response = await apiClient.patch<NoticeCandidateUpdateResponse>(
      `/api/admin/seoul-notices/candidates/${id}`,
      {
        status,
        ...(options.content != null ? { content: options.content } : {}),
        ...(options.updates ? { updates: options.updates, editsMarked: true } : {}),
        ...(options.confirmOlderNotice ? { confirmOlderNotice: true } : {}),
      },
      { timeout: status === 'APPLIED' ? 180000 : 30000 }
    );
    if (!response.data?.success) {
      throw new Error(response.data?.error || '상태 변경에 실패했습니다.');
    }
    return {
      candidate: extractNoticeCandidateDetail(response.data),
      applyResult: extractApplyResult(response.data),
      message: response.data.message,
    };
  },

  /** 반영완료 뒤 사업장 이름과 진행단계만 고친다 */
  correctAppliedLabel: async (
    id: string,
    updates: NoticeCandidateUpdateItem[],
    options: { confirmOlderNotice?: boolean } = {}
  ): Promise<{
    candidate: NoticeCandidate | null;
    applyResult: NoticeCandidateApplyResult | null;
    message?: string;
  }> => {
    const response = await apiClient.patch<NoticeCandidateUpdateResponse>(
      `/api/admin/seoul-notices/candidates/${id}`,
      {
        status: 'APPLIED',
        correctLabel: true,
        updates,
        ...(options.confirmOlderNotice ? { confirmOlderNotice: true } : {}),
      },
      { timeout: 60000 }
    );
    if (!response.data?.success) {
      throw new Error(response.data?.error || '이름·단계 수정에 실패했습니다.');
    }
    return {
      candidate: extractNoticeCandidateDetail(response.data),
      applyResult: extractApplyResult(response.data),
      message: response.data.message,
    };
  },

  /** 고친 값과 원문을 초안으로 저장한다. 사이트 값은 바뀌지 않는다. */
  saveUpdatesDraft: async (
    id: string,
    updates: NoticeCandidateUpdateItem[],
    content?: string
  ): Promise<NoticeCandidate | null> => {
    const response = await apiClient.patch<NoticeCandidateUpdateResponse>(
      `/api/admin/seoul-notices/candidates/${id}`,
      {
        status: 'REVIEWING',
        editsMarked: true,
        updates,
        ...(content != null ? { content } : {}),
      },
      { timeout: 60000 }
    );
    if (!response.data?.success || response.data.draftSaved !== true) {
      throw new Error(response.data?.error || '초안이 저장되지 않았습니다.');
    }
    return extractNoticeCandidateDetail(response.data);
  },

  /** 맞는 카드가 없으면 이 고시 판독으로 새 서울 사업장을 만들고 붙인다 */
  createSite: async (id: string, projectName?: string): Promise<NoticeCandidate | null> => {
    const response = await apiClient.patch<NoticeCandidateUpdateResponse>(
      `/api/admin/seoul-notices/candidates/${id}`,
      {
        status: 'REVIEWING',
        createSite: true,
        ...(projectName ? { projectName } : {}),
      },
      { timeout: 60000 }
    );
    if (!response.data?.success) {
      throw new Error(response.data?.error || '새 사업장 등록에 실패했습니다.');
    }
    return extractNoticeCandidateDetail(response.data);
  },

  /** 새 사업장 입력 칸에 미리 채울 사업명·자치구·대표지번 */
  suggestNewSite: async (id: string): Promise<NoticeNewSiteSuggestion> => {
    const response = await apiClient.get<{ success: boolean; newSite?: NoticeNewSiteSuggestion; error?: string }>(
      `/api/admin/seoul-notices/candidates/${id}`,
      { params: { newSite: 1 }, timeout: 40000 }
    );
    if (!response.data?.success || !response.data.newSite) {
      throw new Error(response.data?.error || '신규 사업장 추가 기능이 아직 서버에 배포되지 않았습니다.');
    }
    return response.data.newSite;
  },

  /** 새 사업장을 만들어 rowIndex 행에 연결하고 초안으로 저장한다. rowIndex가 -1이면 행을 더한다. */
  createNewSite: async (
    id: string,
    newSite: NoticeNewSiteInput & { rowIndex: number; confirmDuplicate?: boolean },
    updates: NoticeCandidateUpdateItem[],
    content?: string
  ): Promise<{ candidate: NoticeCandidate; createdSite: NoticeCreatedSite }> => {
    const response = await apiClient.patch<NoticeCandidateUpdateResponse & { createdSite?: NoticeCreatedSite }>(
      `/api/admin/seoul-notices/candidates/${id}`,
      {
        status: 'REVIEWING',
        editsMarked: true,
        updates,
        newSite,
        ...(content != null ? { content } : {}),
      },
      { timeout: 60000 }
    );
    const candidate = extractNoticeCandidateDetail(response.data);
    if (!response.data?.success || !candidate || !response.data.createdSite) {
      throw new Error(response.data?.error || '새 사업장을 만들지 못했습니다.');
    }
    return { candidate, createdSite: response.data.createdSite };
  },

  /** 시보 후보에 사업장을 기억시키고 판독 수치로 변경값을 다시 만든다 */
  matchSite: async (
    id: string,
    originalId: string,
    siteId?: string
  ): Promise<NoticeCandidate | null> => {
    const response = await apiClient.patch<NoticeCandidateUpdateResponse>(
      `/api/admin/seoul-notices/candidates/${id}`,
      {
        status: 'REVIEWING',
        matchedOriginalId: originalId,
        originalId,
        ...(siteId ? { publicRenovationDataId: siteId, siteId } : {}),
      },
      { timeout: 60000 }
    );
    if (!response.data?.success) {
      throw new Error(response.data?.error || '사업장 매칭에 실패했습니다.');
    }
    const updated = extractNoticeCandidateDetail(response.data);
    if (updated) return updated;
    return seoulNoticeCandidatesApi.getCandidateById(id);
  },

  /** 사업장 검색 (반영 대상 선택) */
  searchSites: async (query: string): Promise<NoticeSiteSearchItem[]> => {
    const q = query.trim();
    if (!q) return [];

    const asArray = (value: unknown): NoticeSiteSearchItem[] =>
      Array.isArray(value) ? (value as NoticeSiteSearchItem[]) : [];

    const extractSites = (payload: NoticeSiteSearchResponse | any): NoticeSiteSearchItem[] => {
      if (!payload) return [];
      if (Array.isArray(payload)) return payload as NoticeSiteSearchItem[];
      const nested = payload.data;
      return (
        asArray(payload.sites).length ? asArray(payload.sites) :
        asArray(payload.items).length ? asArray(payload.items) :
        asArray(payload.results).length ? asArray(payload.results) :
        asArray(payload.submissions).length ? asArray(payload.submissions) :
        asArray(payload.renovations).length ? asArray(payload.renovations) :
        asArray(nested).length ? asArray(nested) :
        nested && typeof nested === 'object'
          ? (
              asArray(nested.sites).length ? asArray(nested.sites) :
              asArray(nested.items).length ? asArray(nested.items) :
              asArray(nested.results).length ? asArray(nested.results) :
              asArray(nested.submissions).length ? asArray(nested.submissions) :
              []
            )
          : []
      );
    };

    const normalizeSite = (site: NoticeSiteSearchItem): NoticeSiteSearchItem => {
      const record = site as NoticeSiteSearchItem & Record<string, unknown>;
      const pick = (...keys: string[]) => {
        for (const key of keys) {
          const value = record[key];
          if (typeof value === 'string' && value.trim()) return value.trim();
          if (typeof value === 'number') return String(value);
        }
        return '';
      };
      return {
        ...site,
        id: pick('id', 'publicRenovationDataId', 'siteId') || String(site.id),
        originalId: pick('originalId', 'original_id', 'businessNumber', 'bizNo') || undefined,
        businessNumber: pick('businessNumber', 'originalId', 'original_id') || undefined,
        renovationZoneName: pick('renovationZoneName', 'projectName', 'name', 'imprvZoneNm', 'title') || undefined,
        projectName: pick('projectName', 'renovationZoneName', 'name', 'imprvZoneNm') || undefined,
        district: pick('district', 'sigunNm', 'gu') || undefined,
        address: pick('address', 'representativeLotNumber', 'location') || undefined,
        currentStage: pick('currentStage', 'stage') || undefined,
      };
    };

    const endpoints = [
      { url: '/api/admin/seoul-sites', params: { q, search: q, keyword: q, limit: 20 } },
      { url: '/api/admin/public-renovation', params: { q, search: q, keyword: q, limit: 20 } },
    ];

    const collected: NoticeSiteSearchItem[] = [];
    const seen = new Set<string>();
    let lastError: any = null;

    for (const endpoint of endpoints) {
      try {
        const response = await apiClient.get<NoticeSiteSearchResponse>(endpoint.url, {
          params: endpoint.params,
        });
        extractSites(response.data).map(normalizeSite).forEach((site) => {
          const key = site.originalId || site.id;
          if (!key || seen.has(key)) return;
          seen.add(key);
          collected.push(site);
        });
      } catch (err: any) {
        lastError = err;
      }
    }

    if (collected.length === 0 && lastError?.response?.status === 401) throw lastError;
    return collected;
  },
};
