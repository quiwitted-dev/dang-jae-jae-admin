import type { PaidReportDetail, PaidReportListItem } from '../types';

const SEOUL_TZ = 'Asia/Seoul';

/** YYYY-MM-DD HH:mm:ss (Asia/Seoul) */
export function formatDateTimeSeoul(value?: string | Date | null): string {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SEOUL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

export function formatWon(amount?: number | null): string {
  if (amount == null || Number.isNaN(Number(amount))) return '-';
  return `${Number(amount).toLocaleString('ko-KR')}원`;
}

export function formatEokFromWon(won?: number | null): string {
  if (won == null || !Number.isFinite(Number(won))) return '-';
  const eok = Number(won) / 100_000_000;
  const rounded = Math.round(eok * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${text}억`;
}

export function formatManFromWon(won?: number | null): string {
  if (won == null || !Number.isFinite(Number(won))) return '-';
  return `${Math.round(Number(won) / 10_000).toLocaleString('ko-KR')}만`;
}

export function isAgreedComplete(report: Pick<PaidReportListItem, 'disclaimerAgreed' | 'refundPolicyAgreed'>): boolean {
  // 구 스키마/API에서 refundPolicyAgreed가 null이면 면책 동의만으로 완료로 본다.
  if (report.disclaimerAgreed !== true) return false;
  if (report.refundPolicyAgreed == null) return true;
  return report.refundPolicyAgreed === true;
}

export function isViewed(report: Pick<PaidReportListItem, 'firstViewedAt' | 'viewCount'>): boolean {
  return Boolean(report.firstViewedAt) || (report.viewCount ?? 0) > 0;
}

export function sitePairLabel(report: PaidReportListItem): string {
  const a = report.siteAName?.trim() || (report.siteAId ? `사업지#${report.siteAId}` : '');
  const b = report.siteBName?.trim() || (report.siteBId ? `사업지#${report.siteBId}` : '');
  if (a && b) {
    if (a === b || report.siteAId === report.siteBId) return a;
    return `${a} vs ${b}`;
  }
  return a || b || '-';
}

type AnyObj = Record<string, any>;

function asObj(value: unknown): AnyObj | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as AnyObj;
}

/** resultSnapshot 구조가 CompareArchiveReport 또는 중첩 스냅샷일 수 있음 */
export function unwrapResultSides(resultSnapshot: unknown): {
  leftPreview: AnyObj | null;
  rightPreview: AnyObj | null;
  leftSim: AnyObj | null;
  rightSim: AnyObj | null;
  leftSite: AnyObj | null;
  rightSite: AnyObj | null;
  analyzedAt: string | null;
} {
  const root = asObj(resultSnapshot);
  if (!root) {
    return {
      leftPreview: null,
      rightPreview: null,
      leftSim: null,
      rightSim: null,
      leftSite: null,
      rightSite: null,
      analyzedAt: null,
    };
  }

  const nested = asObj(root.resultSnapshot);
  const leftPreview =
    asObj(nested?.leftPreview) ||
    asObj(root.leftPreview) ||
    null;
  const rightPreview =
    asObj(nested?.rightPreview) ||
    asObj(root.rightPreview) ||
    null;
  const leftSim =
    asObj(nested?.leftSim) ||
    asObj(root.leftSim) ||
    null;
  const rightSim =
    asObj(nested?.rightSim) ||
    asObj(root.rightSim) ||
    null;

  return {
    leftPreview,
    rightPreview,
    leftSim,
    rightSim,
    leftSite: asObj(root.left),
    rightSite: asObj(root.right),
    analyzedAt: typeof root.analyzedAt === 'string' ? root.analyzedAt : null,
  };
}

function siteDisplayName(
  preview: AnyObj | null,
  site: AnyObj | null,
  fallbackId?: string | null,
  fallbackName?: string | null
): string {
  return (
    preview?.raw?.name ||
    preview?.shortName ||
    site?.name ||
    fallbackName ||
    (fallbackId ? `사업지#${fallbackId}` : '-')
  );
}

export function extractAssumptionSummary(report: PaidReportDetail) {
  const sides = unwrapResultSides(report.resultSnapshot);
  const sims = [sides.leftSim, sides.rightSim].filter(Boolean) as AnyObj[];
  const previews = [sides.leftPreview, sides.rightPreview].filter(Boolean) as AnyObj[];

  const firstSim = sims[0];
  const costs = sims
    .map((s) => s.appliedCostPerPy ?? s.constructionCostPerPy)
    .filter((v) => typeof v === 'number' && Number.isFinite(v)) as number[];
  const appliedCostPerPy = costs.length ? Math.round(costs.reduce((a, b) => a + b, 0) / costs.length) : null;

  const multipliers = sims
    .map((s) => s.projectCostMultiplier)
    .filter((v) => typeof v === 'number' && Number.isFinite(v)) as number[];
  const avgMultiplier =
    multipliers.length > 0
      ? multipliers.reduce((a, b) => a + b, 0) / multipliers.length
      : null;
  const otherBizPct =
    avgMultiplier != null && avgMultiplier > 1
      ? Math.round((avgMultiplier - 1) * 1000) / 10
      : null;

  const marketPrices = previews
    .map((p) => p.raw?.nearbyNewConstPrice34Py)
    .filter((v) => typeof v === 'number' && v > 0) as number[];
  const currentNewConst = sims
    .map((s) => s.currentNewConstValue?.pricePerPyWon ?? s.currentNewConstValue?.totalPriceWon)
    .filter((v) => typeof v === 'number' && v > 0) as number[];

  let baseMarketLabel = '-';
  if (marketPrices.length) {
    const avg = Math.round(marketPrices.reduce((a, b) => a + b, 0) / marketPrices.length);
    baseMarketLabel = `평당 ${formatManFromWon(avg)} (주변 신축 실거래)`;
  } else if (currentNewConst.length && firstSim?.currentNewConstValue?.formattedPyWan) {
    baseMarketLabel = `평당 ${firstSim.currentNewConstValue.formattedPyWan} (현재 신축환산)`;
  } else if (currentNewConst.length) {
    baseMarketLabel = formatEokFromWon(currentNewConst[0]);
  }

  return {
    analyzedAt: sides.analyzedAt,
    engineVersion: report.engineVersion || '-',
    appliedCostPerPy,
    appliedCostLabel: appliedCostPerPy != null ? `평당 ${formatManFromWon(appliedCostPerPy)}` : '-',
    otherBizPct,
    otherBizLabel: otherBizPct != null ? `${otherBizPct}%` : '-',
    baseMarketLabel,
    leftName: siteDisplayName(sides.leftPreview, sides.leftSite, report.siteAId, report.siteAName),
    rightName: siteDisplayName(sides.rightPreview, sides.rightSite, report.siteBId, report.siteBName),
    sides,
  };
}

/** 사용자 입력값 Key-Value (inputSnapshot 우선, 없으면 preview.raw) */
export function extractInputRows(report: PaidReportDetail): Array<{ key: string; value: string }> {
  const input = report.inputSnapshot;
  const rows: Array<{ key: string; value: string }> = [];

  const pushObj = (prefix: string, obj: AnyObj | null) => {
    if (!obj) return;
    const raw = asObj(obj.raw) || obj;
    const fields: Array<[string, unknown]> = [
      ['사업지명', raw.name || obj.shortName || obj.name],
      ['주소', raw.address || obj.address],
      ['사업유형', raw.businessType],
      ['진행단계', raw.stage],
      ['매수가(시세 최저·억)', raw.siteMarketMinPriceEok ?? obj.marketPriceRange?.minEok],
      ['시세 최고(억)', obj.marketPriceRange?.maxEok],
      ['평당 일반분양가(원)', raw.genSalePricePerPy],
      ['평당 공사비(원)', raw.regionalMonthlyAvgCostPy],
      ['조합원 수', raw.totalOwners],
      ['분양세대수', raw.totalSaleUnits],
      ['임대세대수', raw.rentalUnits],
      ['택지/대지면적(㎡)', raw.siteAreaM2],
      ['정비구역면적(㎡)', raw.zoneAreaM2],
      ['건축연면적(㎡)', raw.totalFloorAreaM2],
      ['주변 신축 34평 실거래(원)', raw.nearbyNewConstPrice34Py],
    ];
    for (const [label, value] of fields) {
      if (value == null || value === '') continue;
      const display =
        typeof value === 'number' ? value.toLocaleString('ko-KR') : String(value);
      rows.push({ key: prefix ? `${prefix} · ${label}` : label, value: display });
    }
  };

  if (input && typeof input === 'object' && !Array.isArray(input)) {
    const obj = input as AnyObj;
    // 명시적 key-value 맵
    if (obj.left || obj.right || obj.siteA || obj.siteB || obj.leftPreview || obj.rightPreview) {
      pushObj('사업지 A', asObj(obj.leftPreview) || asObj(obj.left) || asObj(obj.siteA));
      pushObj('사업지 B', asObj(obj.rightPreview) || asObj(obj.right) || asObj(obj.siteB));
      return rows;
    }
    // 평면 객체면 그대로
    for (const [key, value] of Object.entries(obj)) {
      if (value == null || typeof value === 'object') continue;
      rows.push({ key, value: String(value) });
    }
    if (rows.length) return rows;
  }

  const sides = unwrapResultSides(report.resultSnapshot);
  pushObj('사업지 A', sides.leftPreview || sides.leftSite);
  pushObj('사업지 B', sides.rightPreview || sides.rightSite);
  return rows;
}

export type CompareMetricRow = {
  label: string;
  left: string;
  right: string;
};

export function buildCompareMetricRows(report: PaidReportDetail): {
  leftName: string;
  rightName: string;
  rows: CompareMetricRow[];
} {
  const summary = extractAssumptionSummary(report);
  const { leftSim, rightSim } = summary.sides;

  const cell = (sim: AnyObj | null, picker: (s: AnyObj) => string): string => {
    if (!sim) return '-';
    try {
      return picker(sim) || '-';
    } catch {
      return '-';
    }
  };

  const rows: CompareMetricRow[] = [
    {
      label: '완공시기 추정',
      left: cell(leftSim, (s) => s.expectedCompletion?.formatted || s.expectedCompletion?.yearText),
      right: cell(rightSim, (s) => s.expectedCompletion?.formatted || s.expectedCompletion?.yearText),
    },
    {
      label: '현재 신축환산가 (34평)',
      left: cell(
        leftSim,
        (s) =>
          s.currentNewConstValue?.viewPremium?.formattedDisplayEok ||
          s.currentNewConstValue?.formattedTotalEok ||
          formatEokFromWon(s.currentNewConstValue?.totalPriceWon)
      ),
      right: cell(
        rightSim,
        (s) =>
          s.currentNewConstValue?.viewPremium?.formattedDisplayEok ||
          s.currentNewConstValue?.formattedTotalEok ||
          formatEokFromWon(s.currentNewConstValue?.totalPriceWon)
      ),
    },
    {
      label: '완공 후 기대가 (34평)',
      left: cell(
        leftSim,
        (s) =>
          s.futureCompletionExpectedValue?.formattedEok ||
          formatEokFromWon(s.futureCompletionExpectedValue?.estimatedPriceWon)
      ),
      right: cell(
        rightSim,
        (s) =>
          s.futureCompletionExpectedValue?.formattedEok ||
          formatEokFromWon(s.futureCompletionExpectedValue?.estimatedPriceWon)
      ),
    },
    {
      label: '조합원 1인당 가상 수지 (환급/분담)',
      left: cell(
        leftSim,
        (s) =>
          s.perOwner34Result?.formattedWan ||
          (s.perOwner34Result
            ? `${s.perOwner34Result.type} ${formatEokFromWon(Math.abs(s.perOwner34Result.value))}`
            : '-')
      ),
      right: cell(
        rightSim,
        (s) =>
          s.perOwner34Result?.formattedWan ||
          (s.perOwner34Result
            ? `${s.perOwner34Result.type} ${formatEokFromWon(Math.abs(s.perOwner34Result.value))}`
            : '-')
      ),
    },
    {
      label: '공사비 +20% 스트레스 테스트',
      left: cell(
        leftSim,
        (s) =>
          s.stressTest20?.formattedWan ||
          (s.stressTest20
            ? `${s.stressTest20.type} ${formatEokFromWon(Math.abs(s.stressTest20.value))}`
            : '-')
      ),
      right: cell(
        rightSim,
        (s) =>
          s.stressTest20?.formattedWan ||
          (s.stressTest20
            ? `${s.stressTest20.type} ${formatEokFromWon(Math.abs(s.stressTest20.value))}`
            : '-')
      ),
    },
    {
      label: '적용 평당 공사비(총사업비)',
      left: cell(leftSim, (s) =>
        s.appliedCostPerPy != null ? formatManFromWon(s.appliedCostPerPy) : '-'
      ),
      right: cell(rightSim, (s) =>
        s.appliedCostPerPy != null ? formatManFromWon(s.appliedCostPerPy) : '-'
      ),
    },
    {
      label: '평균 대지지분',
      left: cell(leftSim, (s) => s.avgLandAreaFormatted || (s.avgLandAreaPy != null ? `${s.avgLandAreaPy} 평` : '-')),
      right: cell(rightSim, (s) => s.avgLandAreaFormatted || (s.avgLandAreaPy != null ? `${s.avgLandAreaPy} 평` : '-')),
    },
  ];

  return {
    leftName: summary.leftName,
    rightName: summary.rightName,
    rows,
  };
}

/** CS 답변용 근거 텍스트 */
export function buildCsAnswerText(report: PaidReportDetail): string {
  const assumptions = extractAssumptionSummary(report);
  const lines = [
    '[재재인포컴 유료 리포트 산출 근거 요약]',
    `· 결제일시: ${formatDateTimeSeoul(report.createdAt)}`,
    `· 주문번호: ${report.orderId}`,
    `· 분석 기준일: ${assumptions.analyzedAt || '-'}`,
    `· 알고리즘 버전: ${assumptions.engineVersion}`,
    `· 적용 평당 공사비: ${assumptions.appliedCostLabel}`,
    `· 기타사업비율(추정): ${assumptions.otherBizLabel}`,
    `· 기준 신축 시세: ${assumptions.baseMarketLabel}`,
    `· 분석 사업지: ${sitePairLabel(report)}`,
    `· 최초 열람시각: ${formatDateTimeSeoul(report.firstViewedAt)}`,
    `· 접속 IP: ${report.userIp || '-'}`,
    `· 열람 횟수: ${report.viewCount ?? 0}회`,
    '',
    '※ 위 수치는 결제 당시 스냅샷 기준이며, 이후 시세·규칙 변경으로 재계산하지 않습니다. (Current-to-Current)',
  ];
  return lines.join('\n');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** 현재 목록으로 클라이언트 CSV 생성 (서버 export 실패 시 폴백) */
export function buildPaidReportsCsv(reports: PaidReportListItem[]): string {
  const headers = [
    '결제일시',
    '주문번호',
    'paymentKey',
    '회원ID',
    '회원이메일',
    '회원닉네임',
    '사업지A',
    '사업지B',
    '결제금액',
    '면책동의',
    '환불규정동의',
    '약관버전',
    '동의시각',
    '접속IP',
    'UserAgent',
    '최초열람시각',
    '열람횟수',
    '엔진버전',
  ];

  const escape = (value: unknown) => {
    const text = value == null ? '' : String(value);
    if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  };

  const lines = [headers.join(',')];
  for (const r of reports) {
    lines.push(
      [
        formatDateTimeSeoul(r.createdAt),
        r.orderId,
        r.paymentKey,
        r.userId,
        r.user?.email || '',
        r.user?.nickname || '',
        r.siteAName || r.siteAId,
        r.siteBName || r.siteBId,
        r.paidAmount,
        r.disclaimerAgreed ? 'Y' : 'N',
        r.refundPolicyAgreed ? 'Y' : 'N',
        r.termsVersion,
        formatDateTimeSeoul(r.agreedAt),
        r.userIp || '',
        r.userAgent || '',
        formatDateTimeSeoul(r.firstViewedAt),
        r.viewCount ?? 0,
        r.engineVersion,
      ]
        .map(escape)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\n')}`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
