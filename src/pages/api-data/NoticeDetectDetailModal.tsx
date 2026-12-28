import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowPathIcon, ArrowTopRightOnSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { apiDataApi, readOlderNoticeRefusal, seoulNoticeCandidatesApi } from '../../api';
import Modal from '../../components/Modal';
import useDebounce from '../../lib/useDebounce';
import type {
  NoticeCandidate,
  NoticeCandidateApplyResult,
  NoticeCandidateStatus,
  NoticeCandidateUpdateItem,
  NoticeFieldDiff,
  NoticeSiteSearchItem,
  OlderNoticeCheck,
} from '../../types';
import { OlderNoticeDialog, OlderNoticePanel } from './OlderNoticeWarning';

const FIELD_LABELS: Record<string, string> = {
  newConstructionUnits: '신축세대수',
  rentalUnits: '임대세대수',
  totalSaleUnits: '분양세대총수',
  generalSaleUnits: '일반분양 세대수',
  newConstructionFloors: '지상층수',
  undergroundFloors: '지하층수',
  projectAreaM2: '정비구역면적(㎡)',
  residentialLandAreaM2: '택지면적(㎡)',
  buildingFloorAreaM2: '건축연면적(㎡)',
  buildingCoverageRatio: '건폐율(%)',
  volumeRatio: '용적률(%)',
  buildingHeight: '건물높이(m)',
  unitsUnder60M2: '60㎡ 미만 분양',
  units60To85M2: '60~85㎡ 분양',
  unitsOver85M2: '85㎡ 초과 분양',
  rentalUnitsUnder40M2: '40㎡ 미만 임대',
  rentalUnits40To50M2: '40~50㎡ 임대',
  rentalUnitsOver50M2: '50㎡ 초과 임대',
  ownerCount: '토지등소유자',
};

const WARNING_FIELD_LABELS: Record<string, string> = {
  ...FIELD_LABELS,
  currentStage: '진행단계',
  usageZone: '용도지역',
  mainUsage: '주용도',
  constructionPlanNotes: '건축계획 비고',
  noticeContent: '고시 내용',
};

const VISION_ROWS: { key: string; label: string }[] = [
  { key: 'stageRaw', label: '판독 단계' },
  { key: 'areaSqm', label: '정비구역면적(㎡)' },
  { key: 'landAreaSqm', label: '택지면적(㎡)' },
  { key: 'floorAreaSqm', label: '건축연면적(㎡)' },
  { key: 'newConstructionTotal', label: '신축세대수' },
  { key: 'salesTotal', label: '분양세대수' },
  { key: 'salesUnder60', label: '60㎡ 미만 분양' },
  { key: 'sales60to85', label: '60~85㎡ 분양' },
  { key: 'salesOver85', label: '85㎡ 초과 분양' },
  { key: 'rentalTotal', label: '임대세대수' },
  { key: 'ownerCount', label: '토지등소유자' },
  { key: 'rentalUnder40', label: '40㎡ 미만 임대' },
  { key: 'rental40to50', label: '40~50㎡ 임대' },
  { key: 'rentalOver50', label: '50㎡ 초과 임대' },
  { key: 'far', label: '용적률(%)' },
  { key: 'bcr', label: '건폐율(%)' },
  { key: 'floorsAbove', label: '지상층수' },
  { key: 'floorsBelow', label: '지하층수' },
];

const formatReading = (value: unknown) => {
  if (value == null || value === '') return '—';
  return String(value);
};

const readVision = (candidate: NoticeCandidate) => {
  if (candidate.vision && typeof candidate.vision === 'object') return candidate.vision;
  const meta = candidate.metaJson;
  if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
    const vision = (meta as { vision?: NoticeCandidate['vision'] }).vision;
    if (vision && typeof vision === 'object') return vision;
  }
  return null;
};

const EDITABLE_FIELD_KEYS = Object.keys(FIELD_LABELS);

const STAGE_OPTIONS = [
  '통합심의통과',
  '조합설립인가',
  '사업시행인가',
  '관리처분인가',
  '착공',
  '정비구역지정',
  '추진위원회승인',
];

const UPDATE_COLLECTION_KEYS = [
  'updates',
  'unmatchedUpdates',
  'changes',
  'proposedChanges',
  'parsedItems',
  'parsedProjects',
  'projects',
  'matches',
  'items',
  'targets',
  'results',
  'siteUpdates',
] as const;

const formatDateTime = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('ko-KR');
};

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
};

const pickString = (item: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = item[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return '';
};

const getCandidateText = (candidate: NoticeCandidate) =>
  pickString(candidate, ['content', 'summary', 'body', 'rawContent', 'html']) || '';

const normalizeFields = (
  fields?: NoticeCandidateUpdateItem['fields']
): Record<string, NoticeFieldDiff> => {
  const next: Record<string, NoticeFieldDiff> = {};
  if (!fields) return next;
  Object.entries(fields).forEach(([key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const diff = value as NoticeFieldDiff;
      next[key] = {
        before: diff.before ?? null,
        after: diff.after ?? null,
      };
    } else if (value !== undefined) {
      next[key] = { before: null, after: value as string | number | null };
    }
  });
  return next;
};

export const collectUpdateItems = (candidate: NoticeCandidate): NoticeCandidateUpdateItem[] => {
  const collected: NoticeCandidateUpdateItem[] = [];

  const pushValue = (value: unknown) => {
    if (!value) return;
    if (Array.isArray(value)) {
      value.forEach((entry) => {
        const record = asRecord(entry);
        if (record) collected.push(record as NoticeCandidateUpdateItem);
      });
      return;
    }
    const record = asRecord(value);
    if (!record) return;
    let nested = false;
    for (const key of UPDATE_COLLECTION_KEYS) {
      if (Array.isArray(record[key])) {
        nested = true;
        pushValue(record[key]);
      }
    }
    if (!nested) collected.push(record as NoticeCandidateUpdateItem);
  };

  UPDATE_COLLECTION_KEYS.forEach((key) => pushValue(candidate[key]));
  return dedupeUpdateItems(collected);
};

const updateItemKey = (item: NoticeCandidateUpdateItem) =>
  String(
    item.publicRenovationDataId ||
      item.originalId ||
      item.businessNumber ||
      `${item.renovationZoneName || item.projectName || ''}|${item.district || ''}`
  );

const mergeUpdateItems = (
  current: NoticeCandidateUpdateItem,
  incoming: NoticeCandidateUpdateItem
): NoticeCandidateUpdateItem => ({
  ...current,
  ...incoming,
  publicRenovationDataId: incoming.publicRenovationDataId || current.publicRenovationDataId,
  originalId: incoming.originalId || current.originalId,
  businessNumber: incoming.businessNumber || current.businessNumber,
  renovationZoneName:
    incoming.renovationZoneName || current.renovationZoneName || incoming.projectName || current.projectName,
  fromStage: incoming.fromStage || current.fromStage,
  toStage: incoming.toStage || current.toStage,
  unmatched: incoming.publicRenovationDataId ? false : current.unmatched && incoming.unmatched,
  fields: {
    ...normalizeFields(current.fields),
    ...normalizeFields(incoming.fields),
  },
});

const dedupeUpdateItems = (items: NoticeCandidateUpdateItem[]): NoticeCandidateUpdateItem[] => {
  const merged = new Map<string, NoticeCandidateUpdateItem>();
  items.forEach((item) => {
    const key = updateItemKey(item);
    if (!key || key === '|') {
      merged.set(`anon-${merged.size}`, item);
      return;
    }
    const existing = merged.get(key);
    merged.set(key, existing ? mergeUpdateItems(existing, item) : item);
  });
  return Array.from(merged.values());
};

const inferStageFromText = (text: string) => {
  if (/사업시행\s*(계획)?인가/.test(text)) return '사업시행인가';
  if (/관리처분/.test(text)) return '관리처분인가';
  if (/조합설립/.test(text)) return '조합설립인가';
  if (/통합심의/.test(text)) return '통합심의통과';
  return '';
};

const defaultStageForCandidate = (candidate: NoticeCandidate) => {
  const inferred = inferStageFromText(`${candidate.title || ''} ${getCandidateText(candidate)}`);
  if (inferred) return inferred;
  return String(candidate.source || '').toUpperCase() === 'SIBO' ? '' : '통합심의통과';
};

const toEditableUpdates = (candidate: NoticeCandidate): NoticeCandidateUpdateItem[] => {
  const defaultStage = defaultStageForCandidate(candidate);
  return dedupeUpdateItems(collectUpdateItems(candidate)).map((item) => ({
    ...item,
    fromStage:
      pickString(item, ['fromStage', 'previousStage', 'oldStage', 'currentStage']) ||
      item.fromStage ||
      '',
    toStage:
      pickString(item, ['toStage', 'newStage', 'proposedStage', 'targetStage']) ||
      item.toStage ||
      defaultStage,
    renovationZoneName:
      pickString(item, ['renovationZoneName', 'projectName', 'name', 'title']) ||
      item.renovationZoneName ||
      '',
    fields: normalizeFields(item.fields),
  }));
};

const applySiteLocally = (
  candidate: NoticeCandidate,
  site: NoticeSiteSearchItem,
  currentUpdates: NoticeCandidateUpdateItem[]
): NoticeCandidateUpdateItem[] => {
  const defaultStage = defaultStageForCandidate(candidate);
  const matched: NoticeCandidateUpdateItem = {
    publicRenovationDataId: site.id,
    renovationZoneName: site.renovationZoneName || site.projectName || site.address || '선택한 사업',
    projectName: site.projectName,
    district: site.district,
    originalId: site.originalId,
    businessNumber: site.businessNumber || site.originalId,
    fromStage: site.currentStage || '',
    toStage: defaultStage,
    unmatched: false,
  };

  const emptyIndex = currentUpdates.findIndex(
    (item) =>
      !item.publicRenovationDataId ||
      item.unmatched === true ||
      !String(item.renovationZoneName || item.projectName || '').trim()
  );

  if (emptyIndex >= 0) {
    return currentUpdates.map((item, index) =>
      index === emptyIndex
        ? {
            ...item,
            ...matched,
            toStage: item.toStage || matched.toStage,
            fields: item.fields,
          }
        : item
    );
  }

  if (currentUpdates.some((item) => item.publicRenovationDataId === site.id)) {
    return currentUpdates;
  }
  return [...currentUpdates, matched];
};

const isLinked = (item: NoticeCandidateUpdateItem) =>
  !!item.publicRenovationDataId && item.unmatched !== true;

const fillFromSiteDetail = async (
  item: NoticeCandidateUpdateItem
): Promise<NoticeCandidateUpdateItem> => {
  if (!item.publicRenovationDataId) return item;
  const site = await apiDataApi.getSiteDetail(String(item.publicRenovationDataId));
  if (!site) return item;
  const fields = normalizeFields(item.fields);
  EDITABLE_FIELD_KEYS.forEach((key) => {
    const currentValue = site[key];
    const existing = fields[key] || { before: null, after: null };
    if (
      (existing.before == null || existing.before === '') &&
      currentValue != null &&
      currentValue !== ''
    ) {
      fields[key] = { ...existing, before: currentValue as string | number };
    }
  });
  return {
    ...item,
    renovationZoneName:
      item.renovationZoneName || String(site.renovationZoneName || site.projectName || ''),
    projectName: item.projectName || String(site.projectName || ''),
    district: item.district || String(site.district || ''),
    fromStage: item.fromStage || String(site.currentStage || ''),
    fields,
  };
};

interface NoticeDetectDetailModalProps {
  candidate: NoticeCandidate | null;
  loading?: boolean;
  detailError?: string | null;
  applyResult?: NoticeCandidateApplyResult | null;
  updating?: boolean;
  onClose: () => void;
  onCandidateChange: (candidate: NoticeCandidate) => void;
  onStatusChange: (
    id: string,
    status: NoticeCandidateStatus,
    options?: {
      content?: string;
      updates?: NoticeCandidateUpdateItem[];
      confirmOlderNotice?: boolean;
    }
  ) => Promise<OlderNoticeCheck | null>;
}

const NoticeDetectDetailModal: React.FC<NoticeDetectDetailModalProps> = ({
  candidate,
  loading = false,
  detailError = null,
  applyResult = null,
  updating = false,
  onClose,
  onCandidateChange,
  onStatusChange,
}) => {
  const [content, setContent] = useState('');
  const [updates, setUpdates] = useState<NoticeCandidateUpdateItem[]>([]);
  const [savingContent, setSavingContent] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savingLabel, setSavingLabel] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [siteQuery, setSiteQuery] = useState('');
  const debouncedSiteQuery = useDebounce(siteQuery, 350);
  const [siteResults, setSiteResults] = useState<NoticeSiteSearchItem[]>([]);
  const [siteSearching, setSiteSearching] = useState(false);
  const [matchingSite, setMatchingSite] = useState(false);
  const [creatingSite, setCreatingSite] = useState(false);
  const [hydrating, setHydrating] = useState(false);
  const [olderNotice, setOlderNotice] = useState<{ check: OlderNoticeCheck; action: 'apply' | 'label' } | null>(null);

  const loadedCandidateId = useRef<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (localError || detailError) {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [localError, detailError]);

  useEffect(() => {
    if (!candidate) {
      loadedCandidateId.current = null;
      return;
    }
    let cancelled = false;
    const sameCandidate = loadedCandidateId.current === candidate.id;
    loadedCandidateId.current = candidate.id;
    const next = toEditableUpdates(candidate);

    setContent(getCandidateText(candidate));
    // 화면에서 고른 사업지는 같은 고시 안에서만 유지한다. 다른 고시로 넘어가면 엉뚱한 사업지에 반영될 수 있다.
    setUpdates((prev) => (sameCandidate && !next.some(isLinked) && prev.some(isLinked) ? prev : next));
    setLocalError(null);
    setHydrating(false);
    setOlderNotice(null);
    if (!sameCandidate) {
      setSiteQuery('');
      setSiteResults([]);
    }

    const hydrate = async () => {
      if (!next.some((item) => item.publicRenovationDataId)) return;
      setHydrating(true);
      try {
        const hydrated = await Promise.all(next.map(fillFromSiteDetail));
        if (!cancelled) setUpdates(dedupeUpdateItems(hydrated));
      } finally {
        if (!cancelled) setHydrating(false);
      }
    };

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [candidate?.id, candidate?.updatedAt, candidate?.status]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!debouncedSiteQuery.trim()) {
        setSiteResults([]);
        return;
      }
      setSiteSearching(true);
      try {
        const results = await seoulNoticeCandidatesApi.searchSites(debouncedSiteQuery);
        if (!cancelled) setSiteResults(results);
      } catch (err: any) {
        if (!cancelled) {
          setSiteResults([]);
          setLocalError(err?.response?.data?.error || err?.message || '사업 검색에 실패했습니다.');
        }
      } finally {
        if (!cancelled) setSiteSearching(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [debouncedSiteQuery]);

  const statusLabel = useMemo(() => {
    if (!candidate) return '';
    const map: Record<string, string> = {
      NEW: '신규',
      REVIEWING: '검토중',
      APPLIED: '반영완료',
      SKIPPED: '제외',
    };
    return map[candidate.status] || candidate.status;
  }, [candidate]);

  if (!candidate) return null;

  const busy = updating || savingContent || savingDraft || savingLabel || uploading || matchingSite || creatingSite || hydrating;
  const vision = readVision(candidate);
  const canApply = updates.some(isLinked);

  const updateItemField = (index: number, patch: Partial<NoticeCandidateUpdateItem>) => {
    setUpdates((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const updateItemDiff = (
    index: number,
    fieldKey: string,
    side: 'before' | 'after',
    value: string
  ) => {
    setUpdates((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const fields = normalizeFields(item.fields);
        const current = fields[fieldKey] || { before: null, after: null };
        fields[fieldKey] = {
          ...current,
          [side]: value === '' ? null : value,
        };
        return { ...item, fields };
      })
    );
  };

  const removeUpdate = (index: number) => {
    setUpdates((prev) => prev.filter((_, i) => i !== index));
  };

  const showChosenSite = async (site: NoticeSiteSearchItem) => {
    const candidateId = candidate.id;
    const chosen = applySiteLocally(candidate, site, updates);
    setUpdates(chosen);
    const filled = await Promise.all(chosen.map(fillFromSiteDetail));
    if (loadedCandidateId.current === candidateId) setUpdates(filled);
  };

  const chooseSite = async (site: NoticeSiteSearchItem) => {
    if (candidate.status === 'APPLIED') {
      if (updates.some(isLinked)) {
        setLocalError('이미 사업장이 연결된 반영완료 고시입니다. 이름과 단계만 고칠 수 있습니다.');
        return;
      }
      // 사업장 연결 없이 반영완료가 된 고시는 화면에서 연결하고, 저장은 이름·단계 저장으로 한다.
      setMatchingSite(true);
      setLocalError(null);
      try {
        await showChosenSite(site);
        setSiteQuery('');
        setSiteResults([]);
      } finally {
        setMatchingSite(false);
      }
      return;
    }
    const originalId = site.originalId || site.businessNumber || site.id;
    if (!originalId) {
      setLocalError('선택한 사업에 고유번호가 없습니다.');
      return;
    }

    // 서버 매칭이 늦거나 실패해도, 고른 사업이 바로 아래 칸에 들어가게 한다.
    setMatchingSite(true);
    setLocalError(null);
    try {
      await showChosenSite(site);
      const updated = await seoulNoticeCandidatesApi.matchSite(candidate.id, originalId, site.id);
      if (updated) {
        onCandidateChange(updated);
        setUpdates((prev) => {
          const nextUpdates = toEditableUpdates(updated);
          return nextUpdates.some(isLinked) ? nextUpdates : applySiteLocally(candidate, site, prev);
        });
        setContent(getCandidateText(updated) || content);
      }
      setSiteQuery('');
      setSiteResults([]);
    } catch (err: any) {
      setLocalError(
        err?.response?.data?.error ||
          err?.message ||
          '서버 매칭은 실패했지만, 선택한 사업은 화면에 넣어 두었습니다. 값을 확인한 뒤 반영하기를 눌러 주세요.'
      );
      setSiteQuery('');
      setSiteResults([]);
    } finally {
      setMatchingSite(false);
    }
  };

  const createSite = async () => {
    if (candidate.status === 'APPLIED') {
      setLocalError('이미 반영된 고시입니다.');
      return;
    }
    const named = updates.find((item) => String(item.renovationZoneName || item.projectName || '').trim());
    const projectName = String(named?.renovationZoneName || named?.projectName || candidate.title || '').trim();
    setCreatingSite(true);
    setLocalError(null);
    try {
      const updated = await seoulNoticeCandidatesApi.createSite(candidate.id, projectName || undefined);
      if (updated) {
        onCandidateChange(updated);
        setUpdates(toEditableUpdates(updated));
        setContent(getCandidateText(updated) || content);
      }
      setSiteQuery('');
      setSiteResults([]);
    } catch (err: any) {
      setLocalError(err?.response?.data?.error || err?.message || '새 사업장 등록에 실패했습니다.');
    } finally {
      setCreatingSite(false);
    }
  };

  const handleSaveAndParse = async () => {
    setSavingContent(true);
    setLocalError(null);
    try {
      const updated = await seoulNoticeCandidatesApi.saveContent(candidate.id, content, {
        parse: true,
        status: 'REVIEWING',
      });
      if (updated) {
        onCandidateChange(updated);
        setUpdates(toEditableUpdates(updated));
        setContent(getCandidateText(updated) || content);
      }
    } catch (err: any) {
      setLocalError(err?.response?.data?.error || err?.message || '원문 저장/파싱에 실패했습니다.');
    } finally {
      setSavingContent(false);
    }
  };

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setLocalError(null);
    try {
      const updated = await seoulNoticeCandidatesApi.uploadContentFile(candidate.id, file, {
        parse: true,
      });
      if (updated) {
        onCandidateChange(updated);
        setUpdates(toEditableUpdates(updated));
        setContent(getCandidateText(updated) || content);
      }
    } catch (err: any) {
      // 서버 업로드 실패 시 텍스트 파일은 로컬로 읽어 붙여넣기란에 채움
      const status = err?.response?.status;
      if (file.type.startsWith('text/') || /\.(txt|csv|md)$/i.test(file.name)) {
        try {
          const text = await file.text();
          setContent(text);
          setLocalError(
            '파일 업로드 API 응답이 없어 텍스트만 불러왔습니다. [원문 저장·파싱]을 눌러 주세요.'
          );
        } catch {
          setLocalError(err?.response?.data?.error || err?.message || '파일 처리에 실패했습니다.');
        }
      } else if (status === 404) {
        setLocalError(
          '서버 파일 업로드 API가 아직 없거나 경로가 다릅니다. 원문 텍스트를 복사해 붙여넣기 후 [원문 저장·파싱]을 사용해 주세요.'
        );
      } else {
        setLocalError(err?.response?.data?.error || err?.message || '파일 업로드에 실패했습니다.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleApply = async (confirmed = false) => {
    const linkedIds = new Set(updates.filter(isLinked).map((item) => String(item.publicRenovationDataId)));
    const known = candidate.sourceDateNotice;
    // 화면에서 사업지를 바꿨으면 미리 받은 비교가 맞지 않는다. 그때는 서버가 다시 비교해 돌려준다.
    if (
      !confirmed &&
      known?.needsConfirmation &&
      known.sites.every((site) => linkedIds.has(site.publicRenovationDataId))
    ) {
      setOlderNotice({ check: known, action: 'apply' });
      return;
    }
    const refused = await onStatusChange(candidate.id, 'APPLIED', {
      content,
      updates: dedupeUpdateItems(updates),
      confirmOlderNotice: confirmed,
    });
    setOlderNotice(refused ? { check: refused, action: 'apply' } : null);
  };

  const handleSaveLabel = async (confirmed = false) => {
    const linked = updates.filter(isLinked);
    if (!linked.length) {
      setLocalError('연결된 사업장이 없습니다. 위 검색창에서 사업지를 먼저 골라 주세요.');
      return;
    }
    if (!confirmed && !window.confirm('사업장 이름과 반영 단계를 수정할까요?\n세대수 등 다른 숫자는 바뀌지 않습니다.')) return;
    setSavingLabel(true);
    setLocalError(null);
    try {
      const uniqueUpdates = dedupeUpdateItems(updates);
      const result = await seoulNoticeCandidatesApi.correctAppliedLabel(candidate.id, uniqueUpdates, {
        confirmOlderNotice: confirmed,
      });
      setOlderNotice(null);
      if (result.candidate) {
        onCandidateChange(result.candidate);
        const saved = toEditableUpdates(result.candidate);
        if (saved.some(isLinked)) setUpdates(saved);
      }
      // 서버 응답 문구만 믿지 않고, 사이트에 실제로 바뀐 단계를 다시 읽어 확인한다.
      const notChanged: string[] = [];
      for (const item of linked) {
        if (!item.toStage) continue;
        const site = await apiDataApi.getSiteDetail(String(item.publicRenovationDataId));
        if (site && site.currentStage !== item.toStage) {
          notChanged.push(`${item.renovationZoneName || item.projectName}: 현재 ${site.currentStage || '-'}`);
        }
      }
      if (result.applyResult?.appliedCount === 0 || notChanged.length > 0) {
        setLocalError(
          `저장 요청은 보냈지만 사이트 단계가 바뀌지 않았습니다. 서버 확인이 필요합니다. ${notChanged.join(', ')}`.trim()
        );
        return;
      }
      alert(result.message || '이름과 단계를 수정했습니다.');
    } catch (err: any) {
      const refused = readOlderNoticeRefusal(err);
      setOlderNotice(refused ? { check: refused, action: 'label' } : null);
      if (refused) return;
      setLocalError(err?.response?.data?.error || err?.message || '이름·단계 수정에 실패했습니다.');
    } finally {
      setSavingLabel(false);
    }
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setLocalError(null);
    try {
      const updated = await seoulNoticeCandidatesApi.saveUpdatesDraft(
        candidate.id,
        dedupeUpdateItems(updates),
        content
      );
      if (updated) onCandidateChange(updated);
      alert('검토중 초안이 저장되었습니다.');
    } catch (err: any) {
      setLocalError(err?.response?.data?.error || err?.message || '초안 저장에 실패했습니다.');
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <Modal
      isOpen={!!candidate}
      onClose={onClose}
      title="탐지 상세 · 확인 후 반영"
      size="2xl"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {candidate.url ? (
            <a
              href={String(candidate.url)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-4 py-2 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
            >
              원문 열기
              <ArrowTopRightOnSquareIcon className="h-4 w-4" />
            </a>
          ) : null}
          {candidate.status !== 'SKIPPED' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStatusChange(candidate.id, 'SKIPPED')}
              className="px-4 py-2 text-sm bg-gray-600 text-white rounded hover:bg-gray-700 disabled:opacity-50"
            >
              제외
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={handleSaveDraft}
            className="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 disabled:opacity-50"
          >
            {savingDraft ? '저장 중...' : '초안 저장'}
          </button>
          {candidate.status === 'APPLIED' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSaveLabel()}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {savingLabel ? '저장 중...' : '이름·단계 저장'}
            </button>
          )}
          {candidate.status !== 'APPLIED' && (
            <button
              type="button"
              disabled={busy || !canApply}
              onClick={() => handleApply()}
              className="px-4 py-2 text-sm bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
            >
              {updating ? '반영 중...' : '반영하기'}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {loading && (
          <div className="flex items-center text-sm text-gray-500">
            <ArrowPathIcon className="h-4 w-4 animate-spin mr-2" />
            상세 정보를 불러오는 중...
          </div>
        )}

        {(detailError || localError) && (
          <div
            ref={errorRef}
            role="alert"
            className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded text-sm"
          >
            {localError || detailError}
          </div>
        )}

        {applyResult && (
          <div className="bg-green-50 border border-green-200 text-green-800 p-3 rounded text-sm">
            <p className="font-medium">반영 결과</p>
            <p className="mt-1">
              {applyResult.message ||
                `적용 ${applyResult.appliedCount ?? 0}건` +
                  (applyResult.unmatchedCount != null
                    ? ` · 미매칭 ${applyResult.unmatchedCount}건`
                    : '')}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-gray-500">상태</p>
            <p className="font-medium mt-1">{statusLabel}</p>
          </div>
          <div>
            <p className="text-gray-500">출처</p>
            <p className="font-medium mt-1">{candidate.source || '-'}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-gray-500">제목</p>
            <p className="font-medium mt-1 break-words">
              {candidate.title || candidate.projectName || '-'}
            </p>
          </div>
          <div>
            <p className="text-gray-500">공고일</p>
            <p className="font-medium mt-1">
              {formatDateTime(candidate.noticeDate || candidate.publishedAt)}
            </p>
          </div>
          <div>
            <p className="text-gray-500">탐지 시각</p>
            <p className="font-medium mt-1">
              {formatDateTime(candidate.detectedAt || candidate.createdAt)}
            </p>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-2">1) 원문 내용 보완</h4>
          <p className="text-xs text-gray-500 mb-2">
            자동 파싱이 부족하면 원문 텍스트를 붙여넣거나 문서를 올린 뒤 저장·파싱하세요.
          </p>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={7}
            placeholder="원문 내용을 붙여넣으세요"
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50">
              파일 선택
              <input
                type="file"
                className="hidden"
                accept=".pdf,.hwp,.hwpx,.txt,.csv,.doc,.docx,image/*"
                onChange={(e) => handleUpload(e.target.files?.[0] || null)}
              />
            </label>
            <button
              type="button"
              disabled={busy || !content.trim()}
              onClick={handleSaveAndParse}
              className="px-3 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {savingContent || uploading ? '처리 중...' : '원문 저장·파싱'}
            </button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-semibold text-gray-900">
              2) 반영할 사업·변경값 ({updates.length})
              {hydrating ? ' · 기존 사업지 상세를 불러오는 중' : ''}
            </h4>
          </div>

          {candidate.status !== 'APPLIED' && candidate.sourceDateNotice && (
            <OlderNoticePanel check={candidate.sourceDateNotice} fieldLabels={WARNING_FIELD_LABELS} />
          )}

          {vision?.isHousingProject === false ? (
            <div className="mb-3 rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
              주거 분양 계획이 없어 수치를 반영하지 않습니다.
              {vision.housingSkipReason ? ` ${vision.housingSkipReason}` : ''}
            </div>
          ) : vision ? (
            <div className="mb-3 rounded-md border border-blue-100 bg-blue-50 p-3">
              <p className="text-sm font-medium text-gray-900">
                {vision.zoneLabel ? `${vision.zoneLabel} 수치` : '판독 수치'}
              </p>
              {vision.zoneLabel ? (
                <p className="mt-1 text-xs text-blue-800">
                  이 항목은 이 구역 숫자만 보여 줍니다. 지구·관리지역 전체 합계가 아닙니다.
                </p>
              ) : null}
              <p className="mt-1 text-xs text-gray-600">
                {[vision.dong, vision.jibeon].filter(Boolean).join(' ') || '위치 없음'}
                {vision.rentalUnconfirmed ? ' · 임대세대수 미확정' : ''}
              </p>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-3">
                {VISION_ROWS.map((row) => (
                  <div key={row.key} className="flex justify-between gap-2 border-b border-blue-100 py-1">
                    <dt className="text-gray-500">{row.label}</dt>
                    <dd className="font-medium text-gray-900">
                      {formatReading(vision[row.key as keyof typeof vision])}
                    </dd>
                  </div>
                ))}
              </dl>
              {!vision.zoneLabel && (vision.zones || []).filter((zone) => zone?.changed !== false).length >= 2 ? (
                <div className="mt-3 space-y-2">
                  <p className="text-xs text-blue-800">
                    모아주택은 구역마다 따로 항목이 됩니다. 위의 합계는 한 사업장에 넣지 않습니다. 숫자가 그대로인 구역은 빠집니다.
                  </p>
                  {(vision.zones || []).filter((zone) => zone?.changed !== false).map((zone) => (
                    <div key={zone.zoneLabel || zone.jibeon || 'zone'} className="rounded border border-blue-100 bg-white p-2">
                      <p className="text-xs font-semibold text-gray-900">{zone.zoneLabel || '구역'}</p>
                      <p className="text-xs text-gray-500">
                        {[zone.dong, zone.jibeon].filter(Boolean).join(' ') || '위치 없음'}
                      </p>
                      <p className="mt-1 text-xs text-gray-700">
                        면적 {formatReading(zone.areaSqm)}㎡ · 신축 {formatReading(zone.newConstructionTotal)} · 분양 {formatReading(zone.salesTotal)} · 임대 {formatReading(zone.rentalTotal)} · 소유자 {formatReading(zone.ownerCount)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
              <p className="mt-2 text-xs text-gray-500">
                사업을 고르면 이 지번이 그 사업장으로 기억되어 다음 고시부터 자동으로 붙습니다.
              </p>
            </div>
          ) : null}

          <div className="mb-3">
            <input
              type="text"
              value={siteQuery}
              onChange={(e) => setSiteQuery(e.target.value)}
              placeholder="사업명/구역명으로 검색해 매칭"
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {siteSearching && (
              <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" />
                검색 중...
              </p>
            )}
            {matchingSite && (
              <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" />
                사업장에 판독 수치를 붙이는 중...
              </p>
            )}
            {!siteSearching && debouncedSiteQuery.trim().length >= 2 && siteResults.length === 0 && (
              <p className="mt-1 text-xs text-gray-500">검색 결과가 없습니다. 아래 버튼으로 새 사업장을 등록할 수 있습니다.</p>
            )}
            {String(candidate.source || '').toUpperCase() === 'SIBO' && candidate.status !== 'APPLIED' && (
              <button
                type="button"
                disabled={busy}
                onClick={createSite}
                className="mt-2 inline-flex items-center gap-1 px-3 py-2 text-sm border border-blue-200 text-blue-700 rounded-md hover:bg-blue-50 disabled:opacity-50"
              >
                <PlusIcon className="h-4 w-4" />
                {creatingSite ? '등록 중...' : '새 사업장으로 등록'}
              </button>
            )}
            {siteResults.length > 0 && (
              <div className="mt-2 border border-gray-200 rounded-md max-h-40 overflow-y-auto">
                {siteResults.map((site) => (
                  <button
                    key={site.id}
                    type="button"
                    disabled={matchingSite}
                    onClick={() => chooseSite(site)}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 border-b border-gray-100 last:border-0"
                  >
                    <div className="font-medium text-gray-900">
                      {site.renovationZoneName || site.projectName || site.id}
                    </div>
                    <div className="text-xs text-gray-500">
                      {[site.district, site.currentStage, site.address].filter(Boolean).join(' · ')}
                    </div>
                    <div className="text-xs text-blue-600 mt-0.5">눌러서 이 사업에 적용</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {updates.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4 text-sm text-gray-600">
              아직 반영할 사업이 없습니다. 사업장을 검색해 매칭하거나, 새 사업장으로 등록하세요.
            </div>
          ) : (
            <div className="space-y-4">
              {updates.map((item, index) => (
                <div key={`${item.publicRenovationDataId || 'u'}-${index}`} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex-1 space-y-2">
                      {candidate.status === 'APPLIED' ? (
                        <p className="text-xs text-blue-700">
                          반영완료 후에도 이름과 반영 단계를 고칠 수 있습니다. 고친 뒤 아래 이름·단계 저장을 누르면 사이트에 반영되고, 세대수 등 다른 숫자는 그대로입니다.
                        </p>
                      ) : null}
                      <input
                        type="text"
                        value={String(item.renovationZoneName || item.projectName || '')}
                        onChange={(e) =>
                          updateItemField(index, {
                            renovationZoneName: e.target.value,
                            projectName: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-medium"
                        placeholder="사업/구역명"
                      />
                      <div className="text-xs text-gray-500">
                        {[
                          item.district,
                          item.businessNumber || item.originalId,
                          item.publicRenovationDataId
                            ? `ID ${item.publicRenovationDataId}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || '매칭 ID 없음'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeUpdate(index)}
                      className="p-2 text-gray-400 hover:text-red-600"
                      title="이 사업 제거"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">현재 단계</label>
                      <input
                        type="text"
                        value={String(item.fromStage || '')}
                        onChange={(e) => updateItemField(index, { fromStage: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">반영 예정 단계</label>
                      <select
                        value={String(item.toStage || '')}
                        onChange={(e) => updateItemField(index, { toStage: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                      >
                        <option value="">선택</option>
                        {STAGE_OPTIONS.map((stage) => (
                          <option key={stage} value={stage}>
                            {stage}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-gray-100 rounded-md">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-3 py-2 text-left text-gray-500 font-medium">항목</th>
                          <th className="px-3 py-2 text-left text-gray-500 font-medium">현재</th>
                          <th className="px-3 py-2 text-left text-gray-500 font-medium">반영값</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {EDITABLE_FIELD_KEYS.map((fieldKey) => {
                          const diff = normalizeFields(item.fields)[fieldKey] || {
                            before: null,
                            after: null,
                          };
                          return (
                            <tr key={fieldKey}>
                              <td className="px-3 py-2 whitespace-nowrap text-gray-700">
                                {FIELD_LABELS[fieldKey]}
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={diff.before ?? ''}
                                  onChange={(e) =>
                                    updateItemDiff(index, fieldKey, 'before', e.target.value)
                                  }
                                  className="w-full min-w-[90px] px-2 py-1 border border-gray-200 rounded text-sm"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={diff.after ?? ''}
                                  onChange={(e) =>
                                    updateItemDiff(index, fieldKey, 'after', e.target.value)
                                  }
                                  className="w-full min-w-[90px] px-2 py-1 border border-gray-200 rounded text-sm"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              setUpdates((prev) => [
                ...prev,
                {
                  renovationZoneName: '',
                  fromStage: '',
                  toStage: defaultStageForCandidate(candidate),
                  fields: EDITABLE_FIELD_KEYS.reduce<Record<string, NoticeFieldDiff>>((acc, key) => {
                    acc[key] = { before: null, after: null };
                    return acc;
                  }, {}),
                },
              ])
            }
            className="mt-3 inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
          >
            <PlusIcon className="h-4 w-4" />
            빈 사업 행 추가
          </button>
        </div>
      </div>
      <OlderNoticeDialog
        check={olderNotice?.check ?? null}
        fieldLabels={WARNING_FIELD_LABELS}
        busy={updating || savingLabel}
        onCancel={() => setOlderNotice(null)}
        onConfirm={() => (olderNotice?.action === 'label' ? handleSaveLabel(true) : handleApply(true))}
      />
    </Modal>
  );
};

export default NoticeDetectDetailModal;
