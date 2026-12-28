import React from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import Modal from '../../components/Modal';
import type { OlderNoticeCheck, OlderNoticeField } from '../../types';

interface OlderNoticeProps {
  check: OlderNoticeCheck;
  fieldLabels: Record<string, string>;
}

const formatValue = (value: OlderNoticeField['storedValue']) => {
  if (value == null || value === '') return '—';
  return typeof value === 'number' ? value.toLocaleString('ko-KR') : String(value);
};

const formatSource = (row: OlderNoticeField) =>
  [row.storedSourceName || row.storedSource, row.storedDateLabel, row.storedDate].filter(Boolean).join(' · ');

const FieldTable: React.FC<{
  rows: OlderNoticeField[];
  fieldLabels: Record<string, string>;
  incomingHeader: string;
}> = ({ rows, fieldLabels, incomingHeader }) => (
  <div className="mt-2 overflow-x-auto rounded border border-gray-200 bg-white">
    <table className="min-w-full text-sm text-gray-900">
      <thead className="bg-gray-50 text-left text-xs text-gray-500">
        <tr>
          <th className="px-3 py-2 font-medium">항목</th>
          <th className="px-3 py-2 font-medium">지금 저장된 값</th>
          <th className="px-3 py-2 font-medium">{incomingHeader}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
        {rows.map((row) => (
          <tr key={row.field}>
            <td className="whitespace-nowrap px-3 py-2">{fieldLabels[row.field] || row.label}</td>
            <td className="px-3 py-2">
              <p className="max-h-96 overflow-y-auto whitespace-pre-wrap font-semibold">
                {formatValue(row.storedValue)}
              </p>
              <p className="text-xs text-gray-500">{formatSource(row)}</p>
              {row.storedEntryDate && (
                <p className="text-xs text-gray-400">
                  수동 입력 {row.storedEntryDate} · {row.storedDateLabel || '고시일'} 기준으로 비교
                </p>
              )}
              {row.reason && <p className="text-xs text-gray-500">{row.reason}</p>}
            </td>
            <td className="px-3 py-2">
              <p className="max-h-96 overflow-y-auto whitespace-pre-wrap">
                {formatValue(row.incomingValue)}
              </p>
              {row.handEdited && <p className="text-xs text-gray-500">직접 입력한 값</p>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** 저장값이 이 고시보다 새 값이거나 앞뒤를 확인할 수 없는 항목 */
export const OlderNoticeDetails: React.FC<OlderNoticeProps> = ({ check, fieldLabels }) => {
  const noticeDate = check.noticeDate ? `${check.noticeDateLabel} ${check.noticeDate}` : '날짜 모름';
  const incomingHeader = `반영할 값 (${noticeDate})`;
  return (
    <div className="space-y-4">
      {check.sites.map((site) => (
        <div key={site.publicRenovationDataId}>
          <p className="text-sm font-semibold text-gray-900">{site.projectName || '사업장'}</p>
          {site.newer.length > 0 && (
            <div className="mt-2">
              <p className="text-sm font-medium text-red-700">
                이 고시보다 새로운 저장값 {site.newer.length}개
              </p>
              <FieldTable rows={site.newer} fieldLabels={fieldLabels} incomingHeader={incomingHeader} />
            </div>
          )}
          {site.unknown.length > 0 && (
            <div className="mt-3">
              <p className="text-sm font-medium text-gray-700">
                앞뒤를 확인할 수 없는 저장값 {site.unknown.length}개
              </p>
              <FieldTable rows={site.unknown} fieldLabels={fieldLabels} incomingHeader={incomingHeader} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

const hasNewer = (check: OlderNoticeCheck) => check.sites.some((site) => site.newer.length > 0);

export const OlderNoticePanel: React.FC<OlderNoticeProps> = ({ check, fieldLabels }) => {
  const count = check.sites.reduce((sum, site) => sum + site.newer.length + site.unknown.length, 0);
  if (!check.needsConfirmation) {
    return (
      <details className="mb-4 rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
        <summary className="cursor-pointer">
          저장값의 날짜를 몰라 이 고시와 앞뒤를 확인할 수 없는 항목이 {count}개 있습니다.
        </summary>
        <div className="mt-3">
          <OlderNoticeDetails check={check} fieldLabels={fieldLabels} />
        </div>
      </details>
    );
  }
  return (
    <div className="mb-4 rounded border-l-4 border-yellow-500 bg-yellow-100 p-4">
      <p className="mb-2 flex items-center text-sm font-semibold text-gray-900">
        <ExclamationTriangleIcon className="mr-2 h-5 w-5 flex-shrink-0 text-yellow-700" />
        {hasNewer(check)
          ? '사이트에 이 고시보다 새로운 값이 저장되어 있습니다. 반영하면 예전 값으로 바뀝니다.'
          : '저장값과 이 고시 중 어느 쪽이 새 값인지 확인할 수 없습니다. 반영하기 전에 값을 비교해 주세요.'}
      </p>
      <OlderNoticeDetails check={check} fieldLabels={fieldLabels} />
    </div>
  );
};

interface OlderNoticeDialogProps {
  check: OlderNoticeCheck | null;
  fieldLabels: Record<string, string>;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const OlderNoticeDialog: React.FC<OlderNoticeDialogProps> = ({
  check,
  fieldLabels,
  busy,
  onCancel,
  onConfirm,
}) => {
  if (!check) return null;
  const newer = hasNewer(check);
  return (
    <Modal
      isOpen
      onClose={busy ? () => undefined : onCancel}
      title={newer ? '저장된 값보다 오래된 고시입니다' : '어느 쪽이 새 값인지 확인할 수 없습니다'}
      size="xl"
      footer={
        <div className="flex justify-end space-x-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            취소
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="rounded bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? '반영 중...' : '확인했습니다. 반영하기'}
          </button>
        </div>
      }
    >
      <p className="mb-4 text-sm text-gray-700">
        {newer
          ? '반영하면 아래의 새로운 저장값이 오른쪽 값으로 바뀝니다. 취소하면 사이트 값은 그대로입니다.'
          : '반영하면 아래 저장값이 오른쪽 값으로 바뀝니다. 취소하면 사이트 값은 그대로입니다.'}
      </p>
      <OlderNoticeDetails check={check} fieldLabels={fieldLabels} />
    </Modal>
  );
};
