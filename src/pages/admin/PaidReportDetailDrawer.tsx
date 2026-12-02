import React, { Fragment, useEffect, useMemo, useState } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { XMarkIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';
import type { PaidReportDetail } from '../../types';
import {
  buildCompareMetricRows,
  buildCsAnswerText,
  copyText,
  extractAssumptionSummary,
  extractInputRows,
  formatDateTimeSeoul,
  formatWon,
  isAgreedComplete,
  isViewed,
  sitePairLabel,
} from '../../utils/paidReportHelpers';

type TabId = 'basis' | 'legal' | 'json';

interface PaidReportDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  report: PaidReportDetail | null;
  loading?: boolean;
}

const TAB_LABELS: Record<TabId, string> = {
  basis: '산출 근거 & 결과',
  legal: '결제·법적 증적',
  json: '원본 JSON',
};

const PaidReportDetailDrawer: React.FC<PaidReportDetailDrawerProps> = ({
  isOpen,
  onClose,
  report,
  loading = false,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('basis');
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab('basis');
      setCopyMessage(null);
    }
  }, [isOpen, report?.id]);

  const assumptions = useMemo(
    () => (report ? extractAssumptionSummary(report) : null),
    [report]
  );
  const inputRows = useMemo(() => (report ? extractInputRows(report) : []), [report]);
  const compare = useMemo(
    () => (report ? buildCompareMetricRows(report) : null),
    [report]
  );

  const handleCopyCs = async () => {
    if (!report) return;
    const ok = await copyText(buildCsAnswerText(report));
    setCopyMessage(ok ? 'CS 답변용 근거를 복사했습니다.' : '복사에 실패했습니다.');
    window.setTimeout(() => setCopyMessage(null), 2500);
  };

  const handleCopyJson = async (value: unknown, label: string) => {
    const text = JSON.stringify(value ?? null, null, 2);
    const ok = await copyText(text);
    setCopyMessage(ok ? `${label}을(를) 복사했습니다.` : '복사에 실패했습니다.');
    window.setTimeout(() => setCopyMessage(null), 2500);
  };

  return (
    <Transition.Root show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-in-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in-out duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-gray-500 bg-opacity-40 transition-opacity" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-hidden">
          <div className="absolute inset-0 overflow-hidden">
            <div className="pointer-events-none fixed inset-y-0 right-0 flex h-full max-h-[100dvh] max-w-full pl-0 sm:pl-10">
              <Transition.Child
                as={Fragment}
                enter="transform transition ease-in-out duration-300"
                enterFrom="translate-x-full"
                enterTo="translate-x-0"
                leave="transform transition ease-in-out duration-200"
                leaveFrom="translate-x-0"
                leaveTo="translate-x-full"
              >
                <Dialog.Panel className="pointer-events-auto flex h-full w-screen max-w-3xl flex-col">
                  <div className="flex h-full min-h-0 flex-col bg-white shadow-xl">
                    <div className="shrink-0 border-b border-gray-200 px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Dialog.Title className="text-lg font-semibold text-gray-900">
                            분석 근거 · 증적
                          </Dialog.Title>
                          {report && (
                            <p className="mt-1 text-sm text-gray-500 truncate">
                              {sitePairLabel(report)} · {report.orderId}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          className="rounded-md text-gray-400 hover:text-gray-600"
                          onClick={onClose}
                        >
                          <XMarkIcon className="h-6 w-6" />
                        </button>
                      </div>

                      {report && (
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                          <span
                            className={`px-2 py-1 rounded-full font-medium ${
                              isAgreedComplete(report)
                                ? 'bg-green-100 text-green-800'
                                : 'bg-yellow-100 text-yellow-800'
                            }`}
                          >
                            {isAgreedComplete(report) ? '동의완료' : '동의 미완'}
                          </span>
                          <span
                            className={`px-2 py-1 rounded-full font-medium ${
                              isViewed(report)
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            {isViewed(report)
                              ? `열람완료 (${report.viewCount}회)`
                              : '미열람'}
                          </span>
                          <span className="px-2 py-1 rounded bg-gray-100 text-gray-700">
                            {formatWon(report.paidAmount)}
                          </span>
                          <span className="px-2 py-1 rounded bg-gray-100 text-gray-700">
                            {formatDateTimeSeoul(report.createdAt)}
                          </span>
                        </div>
                      )}

                      <div className="mt-4 flex gap-1 border-b border-transparent">
                        {(Object.keys(TAB_LABELS) as TabId[]).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setActiveTab(tab)}
                            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${
                              activeTab === tab
                                ? 'border-blue-600 text-blue-700'
                                : 'border-transparent text-gray-500 hover:text-gray-700'
                            }`}
                          >
                            {TAB_LABELS[tab]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div
                      className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
                      style={{ WebkitOverflowScrolling: 'touch' }}
                    >
                      {copyMessage && (
                        <div className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
                          {copyMessage}
                        </div>
                      )}

                      {loading && !report ? (
                        <div className="py-16 text-center text-gray-500">상세 정보를 불러오는 중...</div>
                      ) : !report ? (
                        <div className="py-16 text-center text-gray-500">결제 정보를 불러오지 못했습니다.</div>
                      ) : activeTab === 'basis' ? (
                        <div className="space-y-6">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={handleCopyCs}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md bg-blue-600 text-white hover:bg-blue-700"
                            >
                              <ClipboardDocumentIcon className="h-4 w-4" />
                              CS 답변용 근거 복사
                            </button>
                          </div>

                          <section>
                            <h3 className="text-sm font-semibold text-gray-900 mb-2">
                              적용 기준값(가정치) 요약
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {[
                                { label: '분석 기준일', value: assumptions?.analyzedAt || '-' },
                                { label: '알고리즘 버전', value: assumptions?.engineVersion || '-' },
                                { label: '적용 평당 공사비', value: assumptions?.appliedCostLabel || '-' },
                                { label: '기타사업비율(추정)', value: assumptions?.otherBizLabel || '-' },
                                {
                                  label: '기준 신축 시세',
                                  value: assumptions?.baseMarketLabel || '-',
                                  wide: true,
                                },
                              ].map((item) => (
                                <div
                                  key={item.label}
                                  className={`rounded-md border border-gray-200 bg-gray-50 px-3 py-2 ${
                                    item.wide ? 'sm:col-span-2' : ''
                                  }`}
                                >
                                  <p className="text-xs text-gray-500">{item.label}</p>
                                  <p className="mt-0.5 text-sm font-medium text-gray-900 break-keep">
                                    {item.value}
                                  </p>
                                </div>
                              ))}
                            </div>
                            <p className="mt-2 text-xs text-gray-500">
                              모든 수익성 수치는 결제 당시 Current-to-Current 스냅샷이며, 미래 시세 상승을 가정하지 않습니다.
                            </p>
                          </section>

                          <section>
                            <h3 className="text-sm font-semibold text-gray-900 mb-2">
                              사용자 입력값 (결제 당시)
                            </h3>
                            {inputRows.length === 0 ? (
                              <p className="text-sm text-gray-500">입력 스냅샷이 없습니다.</p>
                            ) : (
                              <div className="overflow-x-auto border border-gray-200 rounded-md">
                                <table className="min-w-full divide-y divide-gray-200 text-sm">
                                  <tbody className="divide-y divide-gray-100">
                                    {inputRows.map((row) => (
                                      <tr key={row.key}>
                                        <td className="w-1/2 px-3 py-2 bg-gray-50 text-gray-600">
                                          {row.key}
                                        </td>
                                        <td className="px-3 py-2 text-gray-900">{row.value}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </section>

                          <section>
                            <h3 className="text-sm font-semibold text-gray-900 mb-2">
                              사업지 A vs B 산출 결과
                            </h3>
                            {compare ? (
                              <div className="overflow-x-auto border border-gray-200 rounded-md">
                                <table className="min-w-full divide-y divide-gray-200 text-sm">
                                  <thead className="bg-gray-50">
                                    <tr>
                                      <th className="px-3 py-2 text-left font-medium text-gray-500">
                                        항목
                                      </th>
                                      <th className="px-3 py-2 text-left font-medium text-gray-700">
                                        {compare.leftName}
                                      </th>
                                      <th className="px-3 py-2 text-left font-medium text-gray-700">
                                        {compare.rightName}
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100">
                                    {compare.rows.map((row) => (
                                      <tr key={row.label}>
                                        <td className="px-3 py-2 bg-gray-50 text-gray-600 whitespace-nowrap">
                                          {row.label}
                                        </td>
                                        <td className="px-3 py-2 text-gray-900">{row.left}</td>
                                        <td className="px-3 py-2 text-gray-900">{row.right}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="text-sm text-gray-500">산출 결과 스냅샷이 없습니다.</p>
                            )}
                          </section>
                        </div>
                      ) : activeTab === 'legal' ? (
                        <div className="space-y-5">
                          <section className="rounded-md border border-gray-200 p-4">
                            <h3 className="text-sm font-semibold text-gray-900 mb-3">PG 결제 정보</h3>
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                              <div>
                                <dt className="text-xs text-gray-500">orderId</dt>
                                <dd className="font-mono text-gray-900 break-all">{report.orderId}</dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">paymentKey</dt>
                                <dd className="font-mono text-gray-900 break-all">{report.paymentKey}</dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">paidAmount</dt>
                                <dd className="text-gray-900">{formatWon(report.paidAmount)}</dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">createdAt</dt>
                                <dd className="text-gray-900">{formatDateTimeSeoul(report.createdAt)}</dd>
                              </div>
                            </dl>
                          </section>

                          <section className="rounded-md border border-gray-200 p-4">
                            <h3 className="text-sm font-semibold text-gray-900 mb-3">약관 동의 기록</h3>
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                              <div>
                                <dt className="text-xs text-gray-500">disclaimerAgreed (면책)</dt>
                                <dd className="text-gray-900">{report.disclaimerAgreed ? 'true' : 'false'}</dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">refundPolicyAgreed (환불규정)</dt>
                                <dd className="text-gray-900">
                                  {report.refundPolicyAgreed ? 'true' : 'false'}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">termsVersion</dt>
                                <dd className="text-gray-900">{report.termsVersion || '-'}</dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">agreedAt</dt>
                                <dd className="text-gray-900">{formatDateTimeSeoul(report.agreedAt)}</dd>
                              </div>
                            </dl>
                          </section>

                          <section className="rounded-md border border-gray-200 p-4">
                            <h3 className="text-sm font-semibold text-gray-900 mb-3">열람 및 접속 환경</h3>
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                              <div>
                                <dt className="text-xs text-gray-500">firstViewedAt</dt>
                                <dd className="text-gray-900">
                                  {formatDateTimeSeoul(report.firstViewedAt)}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">viewCount</dt>
                                <dd className="text-gray-900">{report.viewCount ?? 0}</dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">userIp</dt>
                                <dd className="font-mono text-gray-900">{report.userIp || '-'}</dd>
                              </div>
                              <div className="sm:col-span-2">
                                <dt className="text-xs text-gray-500">userAgent</dt>
                                <dd className="text-gray-900 break-all text-xs leading-relaxed">
                                  {report.userAgent || '-'}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">회원</dt>
                                <dd className="text-gray-900">
                                  {report.user?.nickname || '-'} ({report.user?.email || report.userId})
                                </dd>
                              </div>
                              <div>
                                <dt className="text-xs text-gray-500">engineVersion</dt>
                                <dd className="text-gray-900">{report.engineVersion || '-'}</dd>
                              </div>
                            </dl>
                          </section>
                        </div>
                      ) : (
                        <div className="space-y-5">
                          <section>
                            <div className="mb-2 flex items-center justify-between">
                              <h3 className="text-sm font-semibold text-gray-900">inputSnapshot</h3>
                              <button
                                type="button"
                                onClick={() => handleCopyJson(report.inputSnapshot, 'inputSnapshot')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-gray-300 hover:bg-gray-50"
                              >
                                <ClipboardDocumentIcon className="h-3.5 w-3.5" />
                                JSON 복사
                              </button>
                            </div>
                            <pre className="max-h-72 overflow-auto rounded-md bg-gray-900 text-green-100 text-xs p-3 whitespace-pre-wrap break-all">
                              {JSON.stringify(report.inputSnapshot ?? null, null, 2)}
                            </pre>
                          </section>
                          <section>
                            <div className="mb-2 flex items-center justify-between">
                              <h3 className="text-sm font-semibold text-gray-900">resultSnapshot</h3>
                              <button
                                type="button"
                                onClick={() => handleCopyJson(report.resultSnapshot, 'resultSnapshot')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-gray-300 hover:bg-gray-50"
                              >
                                <ClipboardDocumentIcon className="h-3.5 w-3.5" />
                                JSON 복사
                              </button>
                            </div>
                            <pre className="max-h-[28rem] overflow-auto rounded-md bg-gray-900 text-green-100 text-xs p-3 whitespace-pre-wrap break-all">
                              {JSON.stringify(report.resultSnapshot ?? null, null, 2)}
                            </pre>
                          </section>
                        </div>
                      )}
                    </div>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </div>
      </Dialog>
    </Transition.Root>
  );
};

export default PaidReportDetailDrawer;
