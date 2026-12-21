import React, { useCallback, useEffect, useState } from 'react';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { seoulUpdatesApi } from '../../api';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import type { SeoulUpdateBatch, SeoulUpdateBatchDetail } from '../../types';

const statusLabelMap: Record<string, string> = {
  COMPLETED: '완료',
  SUCCESS: '완료',
  FAILED: '실패',
  PROCESSING: '처리 중',
  IN_PROGRESS: '처리 중',
  PARTIAL: '부분 완료',
};

const statusBadgeMap: Record<string, string> = {
  COMPLETED: 'bg-green-100 text-green-800',
  SUCCESS: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800',
  PROCESSING: 'bg-yellow-100 text-yellow-800',
  IN_PROGRESS: 'bg-yellow-100 text-yellow-800',
  PARTIAL: 'bg-orange-100 text-orange-800',
};

const actionLabelMap: Record<string, string> = {
  INSERT: '추가',
  UPDATE: '수정',
  DELETE: '삭제',
};

const formatDateTime = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('ko-KR');
};

const PAGE_SIZE = 20;

const getBatchDate = (batch: SeoulUpdateBatch) =>
  batch.completedAt || batch.startedAt || batch.createdAt;

const getBatchTitle = (batch: SeoulUpdateBatch) =>
  batch.fileName || batch.label || batch.sourceLabel || batch.triggeredBy || '업데이트';

const SeoulUpdateHistoryPage: React.FC = () => {
  const [batches, setBatches] = useState<SeoulUpdateBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [batchDetail, setBatchDetail] = useState<SeoulUpdateBatchDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await seoulUpdatesApi.getBatches({ page, limit: PAGE_SIZE });
      const sorted = [...data.batches].sort((a, b) => {
        const aTime = new Date(getBatchDate(a) || 0).getTime();
        const bTime = new Date(getBatchDate(b) || 0).getTime();
        return bTime - aTime;
      });
      const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
      if (page > totalPages) {
        setPage(totalPages);
        return;
      }
      setBatches(sorted);
      setTotal(data.total);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 404) {
        setError('업데이트 히스토리 API가 아직 배포되지 않았습니다. EC2 백엔드 배포가 필요합니다.');
      } else {
        setError(err?.response?.data?.error || err?.message || '배치 목록을 불러오지 못했습니다.');
      }
      setBatches([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const openBatchDetail = async (batchId: string) => {
    setSelectedBatchId(batchId);
    setBatchDetail(null);
    setDetailError(null);
    setDetailLoading(true);

    try {
      const detail = await seoulUpdatesApi.getBatchById(batchId);
      setBatchDetail(detail);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 404) {
        setDetailError('배치 상세 API가 아직 배포되지 않았습니다. EC2 백엔드 배포가 필요합니다.');
      } else {
        setDetailError(err?.response?.data?.error || err?.message || '배치 상세를 불러오지 못했습니다.');
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const closeBatchDetail = () => {
    setSelectedBatchId(null);
    setBatchDetail(null);
    setDetailError(null);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const changedCount = (batch: SeoulUpdateBatch) =>
    (batch.updatedCount ?? 0) + (batch.insertedCount ?? 0) + (batch.deletedCount ?? 0);

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">업데이트 히스토리</h1>
          <p className="text-gray-600 mt-1">
            서울시 정비사업 엑셀 업로드 및 데이터 갱신 이력을 확인합니다.
            매칭 수는 조회된 사업장 수이고, 수정 수가 실제로 값이 바뀐 사업장 수입니다.
          </p>
        </div>
        <button
          onClick={fetchBatches}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
        >
          <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          새로고침
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 rounded mb-6" role="alert">
          <p className="font-semibold">오류</p>
          <p className="text-sm mt-1">{error}</p>
        </div>
      )}

      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="bg-white shadow rounded-lg p-6 text-center text-gray-500">불러오는 중...</div>
        ) : batches.length === 0 ? (
          <div className="bg-white shadow rounded-lg p-6 text-center text-gray-500">업데이트 이력이 없습니다.</div>
        ) : (
          batches.map((batch) => (
            <button
              key={batch.id}
              type="button"
              onClick={() => openBatchDetail(batch.id)}
              className="w-full text-left bg-white shadow rounded-lg p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-gray-900">{getBatchTitle(batch)}</p>
                  <p className="text-xs text-gray-500 mt-1">{formatDateTime(getBatchDate(batch))}</p>
                </div>
                <span
                  className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                    statusBadgeMap[batch.status] || 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {statusLabelMap[batch.status] || batch.status}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-gray-50 rounded p-2">
                  <div className="font-semibold text-gray-800">{batch.processedCount ?? 0}</div>
                  <div className="text-gray-500 mt-0.5">매칭</div>
                </div>
                <div className={`rounded p-2 ${changedCount(batch) > 0 ? 'bg-blue-50' : 'bg-gray-50'}`}>
                  <div className={`font-semibold ${changedCount(batch) > 0 ? 'text-blue-700' : 'text-gray-800'}`}>
                    {batch.updatedCount ?? 0}
                  </div>
                  <div className="text-gray-500 mt-0.5">수정</div>
                </div>
                <div className="bg-gray-50 rounded p-2">
                  <div className="font-semibold text-gray-800">{batch.skippedCount ?? 0}</div>
                  <div className="text-gray-500 mt-0.5">유지</div>
                </div>
              </div>
            </button>
          ))
        )}

        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              disabled={page === 1}
              className="px-3 py-2 text-sm border rounded-md disabled:text-gray-400"
            >
              이전
            </button>
            <span className="text-sm text-gray-600">{page} / {totalPages}</span>
            <button
              type="button"
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={page >= totalPages}
              className="px-3 py-2 text-sm border rounded-md disabled:text-gray-400"
            >
              다음
            </button>
          </div>
        )}
      </div>

      <div className="hidden md:block bg-white shadow rounded-lg p-6">
        <DataTable
          columns={[
            {
              header: '상태',
              accessor: (row) => (
                <span
                  className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                    statusBadgeMap[row.status] || 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {statusLabelMap[row.status] || row.status}
                </span>
              ),
            },
            {
              header: '작업',
              accessor: (row) => getBatchTitle(row),
            },
            {
              header: '매칭',
              accessor: (row) => row.processedCount ?? 0,
              className: 'text-right',
            },
            {
              header: '수정',
              accessor: (row) => row.updatedCount ?? 0,
              className: 'text-right',
            },
            {
              header: '추가',
              accessor: (row) => row.insertedCount ?? 0,
              className: 'text-right',
            },
            {
              header: '삭제',
              accessor: (row) => row.deletedCount ?? 0,
              className: 'text-right',
            },
            {
              header: '유지',
              accessor: (row) => row.skippedCount ?? 0,
              className: 'text-right',
            },
            {
              header: '완료 시각',
              accessor: (row) => formatDateTime(getBatchDate(row)),
            },
          ]}
          data={batches}
          loading={loading}
          emptyMessage="업데이트 이력이 없습니다."
          onRowClick={(row) => openBatchDetail(row.id)}
          pagination={{
            currentPage: page,
            pageSize: PAGE_SIZE,
            totalItems: total,
            onPageChange: setPage,
          }}
        />
      </div>

      <Modal
        isOpen={!!selectedBatchId}
        onClose={closeBatchDetail}
        title="배치 상세"
        size="2xl"
      >
        {detailLoading && (
          <div className="flex items-center justify-center py-10 text-gray-500">
            <ArrowPathIcon className="h-5 w-5 animate-spin mr-2" />
            상세 정보를 불러오는 중...
          </div>
        )}

        {detailError && (
          <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 rounded" role="alert">
            <p>{detailError}</p>
          </div>
        )}

        {!detailLoading && !detailError && batchDetail && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-500">상태</p>
                <p className="font-medium mt-1">
                  <span
                    className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                      statusBadgeMap[batchDetail.status] || 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {statusLabelMap[batchDetail.status] || batchDetail.status}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-gray-500">작업</p>
                <p className="font-medium mt-1">{getBatchTitle(batchDetail)}</p>
              </div>
              <div>
                <p className="text-gray-500">시작</p>
                <p className="font-medium mt-1">{formatDateTime(batchDetail.startedAt || batchDetail.createdAt)}</p>
              </div>
              <div>
                <p className="text-gray-500">완료</p>
                <p className="font-medium mt-1">{formatDateTime(batchDetail.completedAt)}</p>
              </div>
              <div>
                <p className="text-gray-500">실행</p>
                <p className="font-medium mt-1">{batchDetail.sourceLabel || batchDetail.triggeredBy || '-'}</p>
              </div>
              <div>
                <p className="text-gray-500">출처</p>
                <p className="font-medium mt-1">{batchDetail.source || '-'}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="bg-gray-50 rounded-lg p-3">
                <div className="text-2xl font-bold text-gray-800">{batchDetail.processedCount ?? 0}</div>
                <div className="text-xs text-gray-600 mt-1">매칭</div>
              </div>
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-2xl font-bold text-blue-700">{batchDetail.updatedCount ?? 0}</div>
                <div className="text-xs text-blue-600 mt-1">수정</div>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-2xl font-bold text-green-700">{batchDetail.insertedCount ?? 0}</div>
                <div className="text-xs text-green-600 mt-1">추가</div>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <div className="text-2xl font-bold text-red-700">{batchDetail.deletedCount ?? 0}</div>
                <div className="text-xs text-red-600 mt-1">삭제</div>
              </div>
            </div>

            {batchDetail.errorMessage && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded text-sm">
                {batchDetail.errorMessage}
              </div>
            )}

            {batchDetail.errors && batchDetail.errors.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-gray-900 mb-2">오류 목록</h4>
                <ul className="list-disc list-inside text-sm text-red-700 space-y-1">
                  {batchDetail.errors.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-3">변경 내역</h4>
              {batchDetail.changes && batchDetail.changes.length > 0 ? (
                <div className="space-y-3">
                  {batchDetail.changes.map((change, index) => (
                    <div key={index} className="border border-gray-200 rounded-lg p-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-medium text-gray-900">{change.projectName || '사업장명 없음'}</p>
                        <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700">
                          {actionLabelMap[change.action] || change.action}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">{change.businessNumber || '-'}</p>
                      <p className="text-sm text-gray-700 mt-2 whitespace-pre-wrap break-words">
                        {change.message || '변경 필드 기록이 없습니다.'}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm text-gray-600">
                  {(batchDetail.updatedCount ?? 0) + (batchDetail.insertedCount ?? 0) + (batchDetail.deletedCount ?? 0) > 0
                    ? `수정 ${batchDetail.updatedCount ?? 0}건, 추가 ${batchDetail.insertedCount ?? 0}건, 삭제 ${batchDetail.deletedCount ?? 0}건이 기록되었지만 사업장별 변경 목록이 비어 있습니다.`
                    : `이번 실행에서 값이 바뀐 사업장은 없습니다. 매칭 ${batchDetail.processedCount ?? 0}건은 조회만 되었고, 기존 값은 그대로 유지되었습니다.`}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SeoulUpdateHistoryPage;
