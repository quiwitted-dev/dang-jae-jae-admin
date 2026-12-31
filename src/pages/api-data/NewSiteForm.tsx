import React, { useEffect, useState } from 'react';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { readSimilarSitesRefusal, seoulNoticeCandidatesApi } from '../../api';
import type { NoticeNewSiteInput, NoticeNewSiteSuggestion, NoticeSiteSearchItem } from '../../types';

const INPUT_CLASS =
  'w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';

const lotHint = (suggestion: NoticeNewSiteSuggestion) => {
  if (suggestion.lotSource === 'body') return '고시 본문에서 찾은 대표지번입니다. 맞는지 확인해 주세요.';
  if (suggestion.lotSource === 'title') return '고시 제목에서 찾은 지번입니다. 원문의 위치와 같은지 확인해 주세요.';
  if (suggestion.lookupFailed) return '원문을 불러오지 못했습니다. 원문을 열어 대표지번을 직접 적어 주세요.';
  return '고시에서 대표지번을 찾지 못했습니다. 원문을 보고 직접 적어 주세요.';
};

interface NewSiteFormProps {
  candidateId: string;
  /** 행에 이미 적힌 이름과 자치구. 있으면 서버 추천보다 먼저 쓴다. */
  rowName?: string;
  rowDistrict?: string;
  busy: boolean;
  onCreate: (input: NoticeNewSiteInput, confirmDuplicate: boolean) => Promise<void>;
  onChooseExisting: (site: NoticeSiteSearchItem) => void;
  onCancel: () => void;
}

const NewSiteForm: React.FC<NewSiteFormProps> = ({
  candidateId,
  rowName,
  rowDistrict,
  busy,
  onCreate,
  onChooseExisting,
  onCancel,
}) => {
  const [suggestion, setSuggestion] = useState<NoticeNewSiteSuggestion | null>(null);
  const [input, setInput] = useState<NoticeNewSiteInput>({
    projectName: '',
    district: '',
    representativeLot: '',
    projectType: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [similar, setSimilar] = useState<NoticeSiteSearchItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    seoulNoticeCandidatesApi
      .suggestNewSite(candidateId)
      .then((found) => {
        if (cancelled) return;
        setSuggestion(found);
        setInput({
          projectName: rowName?.trim() || found.projectName,
          district: rowDistrict && found.districts.includes(rowDistrict) ? rowDistrict : found.district,
          representativeLot: found.representativeLot,
          projectType: found.projectType,
        });
      })
      .catch((err) => {
        if (!cancelled) setError(err?.response?.data?.error || err?.message || '고시 정보를 불러오지 못했습니다.');
      });
    return () => {
      cancelled = true;
    };
    // 폼을 열 때 한 번만 채운다.
  }, [candidateId]);

  const change = (field: keyof NoticeNewSiteInput) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    setInput((prev) => ({ ...prev, [field]: e.target.value }));
    setSimilar([]);
    setError(null);
  };

  const ready = !!(input.projectName.trim() && input.district && input.representativeLot.trim());

  const submit = async (confirmDuplicate: boolean) => {
    setError(null);
    try {
      await onCreate(input, confirmDuplicate);
    } catch (err: any) {
      const refused = readSimilarSitesRefusal(err);
      if (refused) setSimilar(refused);
      else setError(err?.response?.data?.error || err?.message || '새 사업장을 만들지 못했습니다.');
    }
  };

  return (
    <div className="mb-4 rounded border-l-4 border-blue-500 bg-blue-50 p-4 text-sm">
      <p className="mb-2 font-semibold text-gray-900">신규 사업장 추가</p>

      {!suggestion && !error && (
        <p className="mb-2 flex items-center text-gray-600">
          <ArrowPathIcon className="h-4 w-4 animate-spin mr-2" />
          고시에서 대표지번을 찾는 중...
        </p>
      )}

      {suggestion && (
        <>
          <div className="mb-2">
            <label htmlFor="new-site-name" className="block text-xs text-gray-700 mb-1">사업명 (필수)</label>
            <input id="new-site-name" type="text" value={input.projectName} onChange={change('projectName')} className={INPUT_CLASS} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-2">
            <div>
              <label htmlFor="new-site-district" className="block text-xs text-gray-700 mb-1">자치구 (필수)</label>
              <select id="new-site-district" value={input.district} onChange={change('district')} className={INPUT_CLASS}>
                <option value="">선택</option>
                {suggestion.districts.map((district) => (
                  <option key={district} value={district}>{district}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-site-lot" className="block text-xs text-gray-700 mb-1">대표지번 (필수)</label>
              <input
                id="new-site-lot"
                type="text"
                value={input.representativeLot}
                onChange={change('representativeLot')}
                placeholder="예: 신도림동 290"
                className={INPUT_CLASS}
              />
              <p className={`mt-1 text-xs ${suggestion.lotSource === 'body' ? 'text-gray-600' : 'text-yellow-700'}`}>
                {lotHint(suggestion)}
              </p>
            </div>
          </div>
          <div className="mb-2">
            <label htmlFor="new-site-type" className="block text-xs text-gray-700 mb-1">사업구분</label>
            <select id="new-site-type" value={input.projectType} onChange={change('projectType')} className={INPUT_CLASS}>
              <option value="">비워 두기</option>
              {suggestion.projectTypes.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
          <p className="mb-2 text-xs text-gray-600">
            사업장은 바로 사이트에 추가됩니다. 단계와 세대수 같은 값은 아래에서 확인하고 「반영하기」를 눌러야 저장됩니다.
          </p>
        </>
      )}

      {error && <p role="alert" className="mb-2 text-red-700">{error}</p>}

      {similar.length > 0 && (
        <div role="alert" className="mb-2 rounded border-l-4 border-yellow-500 bg-yellow-100 p-3">
          <p className="mb-2 font-semibold text-gray-900">같은 지번이나 이름의 사업장이 이미 있습니다.</p>
          <div className="bg-white rounded divide-y divide-gray-200">
            {similar.map((site) => (
              <button
                key={site.id}
                type="button"
                disabled={busy}
                onClick={() => onChooseExisting(site)}
                className="block w-full text-left px-3 py-2 hover:bg-gray-50"
              >
                <span className="block font-medium text-gray-900">{site.renovationZoneName || site.projectName}</span>
                <span className="block text-xs text-gray-500">
                  {[site.currentStage, site.address].filter(Boolean).join(' · ')}
                </span>
                <span className="block text-xs text-blue-600">눌러서 이 사업장에 연결</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex justify-end space-x-2">
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="px-3 py-2 border border-gray-300 bg-white text-gray-700 rounded hover:bg-gray-50 disabled:opacity-50"
        >
          취소
        </button>
        {suggestion && (
          <button
            type="button"
            disabled={busy || !ready}
            onClick={() => submit(similar.length > 0)}
            className="px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? '추가 중...' : similar.length > 0 ? '그래도 새로 추가' : '사업장 추가'}
          </button>
        )}
      </div>
    </div>
  );
};

export default NewSiteForm;
