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
  NoticeCreatedSite,
  NoticeNewSiteInput,
  NoticeSiteSearchItem,
  OlderNoticeCheck,
} from '../../types';
import NewSiteForm from './NewSiteForm';
import { OlderNoticeDialog, OlderNoticePanel } from './OlderNoticeWarning';
import {
  EDITABLE_FIELD_KEYS,
  FIELD_LABELS,
  adjustOlderNotice,
  blankRow,
  editName,
  editNumber,
  editStage,
  getCandidateText,
  hasEdits,
  isEdited,
  isLinked,
  keepEditsAfterLink,
  linkByHand,
  readDiff,
  readRows,
  rowName,
  toRequestRows,
} from './noticeRows';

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

const STAGE_OPTIONS = [
  '통합심의통과',
  '조합설립인가',
  '사업시행인가',
  '관리처분인가',
  '착공',
  '정비구역지정',
  '추진위원회승인',
];

const formatDateTime = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('ko-KR');
};

const fillFromSiteDetail = async (
  item: NoticeCandidateUpdateItem
): Promise<NoticeCandidateUpdateItem> => {
  if (!item.publicRenovationDataId) return item;
  const site = await apiDataApi.getSiteDetail(String(item.publicRenovationDataId));
  if (!site) return item;
  const fields = { ...item.fields };
  EDITABLE_FIELD_KEYS.forEach((key) => {
    const diff = readDiff(item, key);
    const stored = site[key];
    if ((diff.before == null || diff.before === '') && stored != null && stored !== '') {
      fields[key] = { ...diff, before: stored as string | number };
    }
  });
  return {
    ...item,
    renovationZoneName:
      item.renovationZoneName ||
      (isEdited(item, 'projectName') ? '' : String(site.renovationZoneName || site.projectName || '')),
    district: item.district || String(site.district || ''),
    fromStage: item.fromStage || String(site.currentStage || ''),
    fields,
  };
};

const candidateVersion = (candidate: NoticeCandidate) =>
  `${candidate.id}|${candidate.updatedAt}|${candidate.status}`;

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
  const [savingDraft, setSavingDraft] = useState(false);
  const [savingLabel, setSavingLabel] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [siteQuery, setSiteQuery] = useState('');
  const debouncedSiteQuery = useDebounce(siteQuery, 350);
  const [siteResults, setSiteResults] = useState<NoticeSiteSearchItem[]>([]);
  const [siteSearching, setSiteSearching] = useState(false);
  const [matchingSite, setMatchingSite] = useState(false);
  const [creatingSite, setCreatingSite] = useState(false);
  const [hydrating, setHydrating] = useState(false);
  /** 신규 사업장을 만들 행. -1이면 행을 새로 더한다. */
  const [newSiteRow, setNewSiteRow] = useState<number | null>(null);
  const [createdSite, setCreatedSite] = useState<NoticeCreatedSite | null>(null);
  /** 창을 연 뒤 화면에서 값을 바꿨는지. 바꿨으면 오래된 고시 비교를 서버가 다시 한다. */
  const [changed, setChanged] = useState(false);
  const [olderNotice, setOlderNotice] = useState<{ check: OlderNoticeCheck; action: 'apply' | 'label' } | null>(null);

  const loadedCandidateId = useRef<string | null>(null);
  /** 화면에서 고친 값을 직접 이어 붙인 서버 응답. 이 응답으로 행을 다시 불러오면 고친 값이 사라진다. */
  const keptVersion = useRef<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (localError || detailError) {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [localError, detailError]);

  useEffect(() => {
    if (!candidate) {
      loadedCandidateId.current = null;
      keptVersion.current = null;
      return;
    }
    if (keptVersion.current === candidateVersion(candidate)) return;
    let cancelled = false;
    const sameCandidate = loadedCandidateId.current === candidate.id;
    loadedCandidateId.current = candidate.id;
    const next = readRows(candidate);

    setContent(getCandidateText(candidate));
    // 화면에서 고른 사업지는 같은 고시 안에서만 유지한다. 다른 고시로 넘어가면 엉뚱한 사업지에 반영될 수 있다.
    setUpdates((prev) => (sameCandidate && !next.some(isLinked) && prev.some(isLinked) ? prev : next));
    setChanged(false);
    setLocalError(null);
    setHydrating(false);
    setOlderNotice(null);
    setNewSiteRow(null);
    if (!sameCandidate) {
      setSiteQuery('');
      setSiteResults([]);
      setCreatedSite(null);
    }

    const hydrate = async () => {
      if (!next.some((item) => item.publicRenovationDataId)) return;
      setHydrating(true);
      try {
        const hydrated = await Promise.all(next.map(fillFromSiteDetail));
        if (!cancelled) setUpdates(hydrated);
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

  const busy = updating || savingDraft || savingLabel || matchingSite || creatingSite || hydrating;
  const vision = readVision(candidate);
  const canApply = updates.some(isLinked);
  const isApplied = candidate.status === 'APPLIED';
  const olderNoticeOnScreen =
    !isApplied && candidate.sourceDateNotice ? adjustOlderNotice(candidate.sourceDateNotice, updates) : null;
  /** 원문을 고쳤을 때만 보낸다. */
  const editedContent = content !== getCandidateText(candidate) ? content : undefined;

  const editRow = (index: number, edit: (row: NoticeCandidateUpdateItem) => NoticeCandidateUpdateItem) => {
    setChanged(true);
    setUpdates((prev) => prev.map((row, i) => (i === index ? edit(row) : row)));
  };

  const source = String(candidate.source || '').toUpperCase();
  // 지번까지 판독한 서울시보 고시는 기존 방식대로 판독 수치로 바로 만든다.
  const quickSiboCreate = source === 'SIBO' && vision?.isHousingProject === true && !!vision.dong && !!vision.jibeon;
  const canCreateSite = !isApplied && !quickSiboCreate && vision?.isHousingProject !== false;

  const removeUpdate = (index: number) => {
    setChanged(true);
    setNewSiteRow(null);
    setUpdates((prev) => prev.filter((_, i) => i !== index));
  };

  const showRows = async (rows: NoticeCandidateUpdateItem[]) => {
    const candidateId = candidate.id;
    const filled = await Promise.all(rows.map(fillFromSiteDetail));
    if (loadedCandidateId.current !== candidateId) return;
    setChanged(true);
    setUpdates(filled);
  };

  /** 사업장을 연결한 서버 응답을 받되, 화면에서 이미 고친 값과 원문은 남긴다. */
  const showLinkedCandidate = async (updated: NoticeCandidate, rows: NoticeCandidateUpdateItem[]) => {
    keptVersion.current = candidateVersion(updated);
    onCandidateChange(updated);
    if (editedContent === undefined) setContent(getCandidateText(updated));
    await showRows(rows);
  };

  const chooseSite = async (site: NoticeSiteSearchItem) => {
    setNewSiteRow(null);
    if (isApplied && canApply) {
      setLocalError('이미 사업장이 연결된 반영완료 고시입니다. 이름과 단계만 고칠 수 있습니다.');
      return;
    }
    if (updates.some((row) => isLinked(row) && String(row.publicRenovationDataId) === String(site.id))) {
      setLocalError('이미 아래에 있는 사업장입니다.');
      return;
    }
    const detected = updates.filter((row) => !row.added);
    // 이 고시의 사업장을 정하는 경우에만 서버가 판독 수치를 다시 붙인다. 함께 고칠 다른 사업장은 화면에서 행만 더한다.
    const isNoticeSite =
      !isApplied &&
      (source === 'SIBO' || source === 'IR_PRESS') &&
      !updates.some((row) => row.added && !isLinked(row)) &&
      (detected.length <= 1 || detected.some((row) => !isLinked(row)));
    const originalId = site.originalId || site.businessNumber;

    setMatchingSite(true);
    setLocalError(null);
    try {
      const updated =
        isNoticeSite && originalId
          ? await seoulNoticeCandidatesApi.matchSite(candidate.id, originalId, site.id)
          : null;
      const rows = (updated && keepEditsAfterLink(updates, updated, String(site.id))) || linkByHand(updates, site);
      if (updated) await showLinkedCandidate(updated, rows);
      else await showRows(rows);
      setSiteQuery('');
      setSiteResults([]);
    } catch (err: any) {
      setLocalError(err?.response?.data?.error || '사업장을 연결하지 못했습니다. 잠시 뒤 다시 골라 주세요.');
    } finally {
      setMatchingSite(false);
    }
  };

  const createSite = async () => {
    if (isApplied) {
      setLocalError('이미 반영된 고시입니다.');
      return;
    }
    const named = updates.find((item) => !item.added && rowName(item).trim());
    const projectName = (named ? rowName(named) : String(candidate.title || '')).trim();
    setCreatingSite(true);
    setLocalError(null);
    try {
      const updated = await seoulNoticeCandidatesApi.createSite(candidate.id, projectName || undefined);
      if (updated) await showLinkedCandidate(updated, keepEditsAfterLink(updates, updated) || readRows(updated));
      setSiteQuery('');
      setSiteResults([]);
    } catch (err: any) {
      setLocalError(err?.response?.data?.error || err?.message || '새 사업장 등록에 실패했습니다.');
    } finally {
      setCreatingSite(false);
    }
  };

  const createNewSite = async (input: NoticeNewSiteInput, confirmDuplicate: boolean) => {
    setCreatingSite(true);
    setLocalError(null);
    try {
      const result = await seoulNoticeCandidatesApi.createNewSite(
        candidate.id,
        { ...input, rowIndex: newSiteRow ?? -1, confirmDuplicate },
        toRequestRows(updates),
        editedContent
      );
      setNewSiteRow(null);
      setCreatedSite(result.createdSite);
      setSiteQuery('');
      setSiteResults([]);
      await showLinkedCandidate(result.candidate, readRows(result.candidate));
    } finally {
      setCreatingSite(false);
    }
  };

  const chooseExistingSite = async (site: NoticeSiteSearchItem) => {
    const target = newSiteRow != null && newSiteRow >= 0 ? updates[newSiteRow] : null;
    if (!target || updates.filter((row) => !isLinked(row)).length < 2) {
      await chooseSite(site);
      return;
    }
    // 연결 안 된 행이 여럿이면 지금 폼을 연 행에 연결한다.
    setNewSiteRow(null);
    if (updates.some((row) => isLinked(row) && String(row.publicRenovationDataId) === String(site.id))) {
      setLocalError('이미 아래에 있는 사업장입니다.');
      return;
    }
    setMatchingSite(true);
    try {
      const [linked] = linkByHand([target], site);
      await showRows(updates.map((row) => (row === target ? linked : row)));
    } finally {
      setMatchingSite(false);
    }
  };

  const newSiteButton = (index: number) => (
    <button
      type="button"
      disabled={busy}
      onClick={() => setNewSiteRow(index)}
      className="mt-2 mb-2 inline-flex items-center px-3 py-2 text-sm border border-blue-500 bg-white text-blue-700 rounded-md hover:bg-blue-50 disabled:opacity-50"
    >
      <PlusIcon className="h-4 w-4 mr-2" />
      신규 사업장 추가
    </button>
  );

  const newSiteForm = (index: number) => {
    const row = index >= 0 ? updates[index] : undefined;
    const name = row ? rowName(row).trim() : '';
    // 직접 적은 이름이나 통합심의 안건 이름을 먼저 쓴다. 그 밖의 행 이름은 고시 제목이라 서버 추천을 쓴다.
    const perRow = row && (isEdited(row, 'projectName') || (source === 'IR_PRESS' && name));
    return (
      <NewSiteForm
        candidateId={candidate.id}
        rowName={perRow ? name : undefined}
        rowDistrict={row?.district || undefined}
        busy={busy}
        onCreate={createNewSite}
        onChooseExisting={chooseExistingSite}
        onCancel={() => setNewSiteRow(null)}
      />
    );
  };

  const handleReadTextFile = async (file: File | null) => {
    if (!file) return;
    try {
      setContent(await file.text());
      setLocalError(null);
    } catch {
      setLocalError('파일을 읽지 못했습니다. 원문을 복사해 붙여넣어 주세요.');
    }
  };

  const handleApply = async (confirmed = false) => {
    const lost = updates.find((row) => !isLinked(row) && hasEdits(row));
    if (lost) {
      setLocalError(
        `"${rowName(lost) || '빈 사업 행'}"은(는) 사업장과 연결되지 않아 적은 값을 저장할 수 없습니다. 사업장을 고르거나 행을 지워 주세요.`
      );
      return;
    }
    setLocalError(null);
    const known = candidate.sourceDateNotice;
    if (!confirmed && !changed && known?.needsConfirmation) {
      setOlderNotice({ check: known, action: 'apply' });
      return;
    }
    const refused = await onStatusChange(candidate.id, 'APPLIED', {
      content: editedContent,
      updates: toRequestRows(updates),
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
      const result = await seoulNoticeCandidatesApi.correctAppliedLabel(candidate.id, updates, {
        confirmOlderNotice: confirmed,
      });
      setOlderNotice(null);
      if (result.candidate) {
        onCandidateChange(result.candidate);
        const saved = readRows(result.candidate);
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
        toRequestRows(updates),
        editedContent
      );
      if (updated) onCandidateChange(updated);
      alert('초안을 저장했습니다. 사이트에는 아직 반영되지 않았습니다.');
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
          {!isApplied && (
            <button
              type="button"
              disabled={busy || loading}
              onClick={handleSaveDraft}
              className="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 disabled:opacity-50"
            >
              {savingDraft ? '저장 중...' : '초안 저장'}
            </button>
          )}
          {isApplied && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSaveLabel()}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {savingLabel ? '저장 중...' : '이름·단계 저장'}
            </button>
          )}
          {!isApplied && (
            <button
              type="button"
              disabled={busy || loading || !canApply}
              onClick={() => handleApply()}
              className="px-4 py-2 text-sm bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
            >
              {updating ? '반영 중...' : '반영하기'}
            </button>
          )}
        </div>
      }
    >
      {/* 저장된 값을 불러오거나 저장하는 동안 고친 값이 덮이지 않게 입력을 막는다. */}
      <fieldset disabled={busy || loading} className="space-y-6" style={{ minWidth: 0 }}>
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
            {applyResult.applied?.map((site) => (
              <div key={site.publicRenovationDataId} className="mt-2">
                <p className="font-semibold">{site.projectName || '사업장'}</p>
                {site.changes?.length ? (
                  <ul className="mt-1 text-gray-700">
                    {site.changes.map((change) => (
                      <li key={change.field}>
                        {FIELD_LABELS[change.field] || change.label.replace(' (직접 입력)', '')}
                        {change.handEdited ? ' (직접 입력)' : ''}: {change.before} → {change.after}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-gray-700">바뀐 값이 없습니다.</p>
                )}
              </div>
            ))}
            {updates
              .filter(
                (row) =>
                  isLinked(row) &&
                  !applyResult.applied?.some(
                    (site) => String(site.publicRenovationDataId) === String(row.publicRenovationDataId)
                  )
              )
              .map((row) => (
                <p key={String(row.publicRenovationDataId)} className="mt-2 text-gray-700">
                  {rowName(row)}: 화면의 값이 이미 저장된 값과 같아 바뀐 것이 없습니다.
                </p>
              ))}
          </div>
        )}

        {candidate.draftSavedAt && (
          <p className="text-sm text-gray-700">
            {formatDateTime(candidate.draftSavedAt)}에 저장한 초안입니다. 사이트에는 아직 반영되지 않았습니다.
          </p>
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
          <h4 className="text-sm font-semibold text-gray-900 mb-2">1) 원문 내용</h4>
          <p className="text-xs text-gray-500 mb-2">
            참고로 남겨 두는 글입니다. 여기에 적은 내용에서 숫자를 자동으로 읽지 않으니, 사이트에 저장할 값은 아래 2)에 직접 적어 주세요.
          </p>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            readOnly={isApplied}
            rows={7}
            placeholder="원문 내용을 붙여넣으세요"
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {!isApplied && (
            <div className="mt-2 flex flex-wrap items-center space-x-2">
              <label className="inline-flex items-center px-3 py-2 text-sm border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50">
                글 파일 불러오기
                <input
                  type="file"
                  className="hidden"
                  accept=".txt,.csv,.md"
                  onChange={(e) => handleReadTextFile(e.target.files?.[0] || null)}
                />
              </label>
              <button
                type="button"
                disabled={busy || editedContent === undefined}
                onClick={handleSaveDraft}
                className="px-3 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
              >
                {savingDraft ? '저장 중...' : '원문 저장'}
              </button>
              <span className="text-xs text-gray-500">아래에서 고친 값도 초안으로 함께 저장됩니다.</span>
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-semibold text-gray-900">
              2) 반영할 사업·변경값 ({updates.length})
              {hydrating ? ' · 기존 사업지 상세를 불러오는 중' : ''}
            </h4>
          </div>

          {olderNoticeOnScreen && <OlderNoticePanel check={olderNoticeOnScreen} fieldLabels={WARNING_FIELD_LABELS} />}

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
            {quickSiboCreate && candidate.status !== 'APPLIED' && (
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

          {createdSite && !isApplied && (
            <div role="status" className="mb-4 rounded border-l-4 border-green-500 bg-green-100 p-3 text-sm text-green-800">
              <p className="font-semibold">{createdSite.projectName} 사업장을 추가했습니다.</p>
              <p className="mt-1">{createdSite.address}</p>
              <p className="mt-1">아래 단계와 값을 확인한 뒤 「반영하기」를 눌러 주세요.</p>
              {!createdSite.located && (
                <p className="mt-1">지도 위치는 아직 찾지 못했습니다. 매일 새벽에 다시 찾습니다.</p>
              )}
            </div>
          )}

          {newSiteRow === -1 && newSiteForm(-1)}

          {updates.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4 text-sm text-gray-600">
              아직 반영할 사업이 없습니다. 사업장을 검색해 매칭하거나, 새 사업장으로 등록하세요.
              {canCreateSite && newSiteRow === null && <div>{newSiteButton(-1)}</div>}
            </div>
          ) : (
            <div className="space-y-4">
              {updates.map((item, index) => (
                <div key={`${item.publicRenovationDataId || 'u'}-${index}`} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex-1 space-y-2">
                      {isApplied ? (
                        <p className="text-xs text-blue-700">
                          반영완료 후에도 이름과 반영 단계를 고칠 수 있습니다. 고친 뒤 아래 이름·단계 저장을 누르면 사이트에 반영되고, 세대수 등 다른 숫자는 그대로입니다.
                        </p>
                      ) : null}
                      {!isLinked(item) && (
                        <p className="text-sm text-red-700">
                          {canCreateSite
                            ? '사업장과 연결되지 않아 이 행은 저장되지 않습니다. 위 검색창에서 사업장을 고르거나 새로 추가해 주세요.'
                            : '사업장과 연결되지 않아 이 행은 저장되지 않습니다. 위 검색창에서 사업장을 골라 주세요.'}
                        </p>
                      )}
                      {canCreateSite && !isLinked(item) && newSiteRow !== index && newSiteButton(index)}
                      <input
                        type="text"
                        value={rowName(item)}
                        onChange={(e) => editRow(index, (row) => editName(row, e.target.value))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-medium"
                        placeholder="사업/구역명"
                      />
                      {isEdited(item, 'projectName') && (
                        <p className="text-xs text-blue-700">
                          {rowName(item).trim() ? '직접 입력' : '비워 두면 지금 이름을 그대로 둡니다.'}
                        </p>
                      )}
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

                  {newSiteRow === index && !isLinked(item) && newSiteForm(index)}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">현재 단계</label>
                      <input
                        type="text"
                        value={String(item.fromStage || '')}
                        readOnly
                        className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm bg-gray-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">반영 예정 단계</label>
                      <select
                        value={String(item.toStage || '')}
                        onChange={(e) => editRow(index, (row) => editStage(row, e.target.value))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                      >
                        <option value="">단계 그대로 두기</option>
                        {(item.toStage && !STAGE_OPTIONS.includes(item.toStage)
                          ? [item.toStage, ...STAGE_OPTIONS]
                          : STAGE_OPTIONS
                        ).map((stage) => (
                          <option key={stage} value={stage}>
                            {stage}
                          </option>
                        ))}
                      </select>
                      {isEdited(item, 'toStage') && <p className="mt-1 text-xs text-blue-700">직접 입력</p>}
                    </div>
                  </div>

                  {!isApplied && (
                    <p className="mb-2 text-xs text-gray-500">
                      비워 둔 반영값은 저장하지 않고 지금 값을 그대로 둡니다. 저장된 값을 지우지 않습니다.
                    </p>
                  )}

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
                          const diff = readDiff(item, fieldKey);
                          return (
                            <tr key={fieldKey}>
                              <td className="px-3 py-2 whitespace-nowrap text-gray-700">
                                {FIELD_LABELS[fieldKey]}
                              </td>
                              <td className="px-3 py-2">
                                {diff.before ?? '—'}
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  aria-label={`${rowName(item)} ${FIELD_LABELS[fieldKey]} 반영값`}
                                  value={diff.after ?? ''}
                                  readOnly={isApplied}
                                  onChange={(e) => editRow(index, (row) => editNumber(row, fieldKey, e.target.value))}
                                  className="w-full min-w-[90px] px-2 py-1 border border-gray-200 rounded text-sm"
                                />
                                {isEdited(item, fieldKey) && (
                                  <p className="mt-1 text-xs text-blue-700">
                                    {diff.after == null
                                      ? '비워 두면 이 항목은 저장하지 않고 지금 값을 그대로 둡니다.'
                                      : '직접 입력'}
                                  </p>
                                )}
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

          {!isApplied && (
            <button
              type="button"
              onClick={() => {
                setChanged(true);
                setUpdates((prev) => [...prev, blankRow()]);
              }}
              className="mt-3 inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
            >
              <PlusIcon className="h-4 w-4" />
              빈 사업 행 추가
            </button>
          )}
        </div>
      </fieldset>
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
