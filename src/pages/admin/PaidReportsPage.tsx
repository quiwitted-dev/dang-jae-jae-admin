import React, { useEffect, useState } from 'react';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { adminApi } from '../../api';
import DataTable from '../../components/DataTable';
import ActionButton from '../../components/ActionButton';
import useDebounce from '../../lib/useDebounce';
import type {
  PaidReportDetail,
  PaidReportListItem,
  PaidReportPeriodFilter,
  PaidReportViewedFilter,
} from '../../types';
import {
  buildPaidReportsCsv,
  downloadBlob,
  formatDateTimeSeoul,
  formatWon,
  isAgreedComplete,
  isViewed,
  sitePairLabel,
} from '../../utils/paidReportHelpers';
import PaidReportDetailDrawer from './PaidReportDetailDrawer';

const PERIOD_OPTIONS: Array<{ value: PaidReportPeriodFilter; label: string }> = [
  { value: '7d', label: '최근 7일' },
  { value: '1m', label: '최근 1개월' },
  { value: 'all', label: '전체' },
  { value: 'custom', label: '직접 선택' },
];

const VIEWED_OPTIONS: Array<{ value: PaidReportViewedFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'viewed', label: '열람완료' },
  { value: 'unviewed', label: '미열람' },
];

const PaidReportsPage: React.FC = () => {
  const [reports, setReports] = useState<PaidReportListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const debouncedKeyword = useDebounce(keyword, 350);
  const [period, setPeriod] = useState<PaidReportPeriodFilter>('1m');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [viewed, setViewed] = useState<PaidReportViewedFilter>('all');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ all: 0, viewed: 0, unviewed: 0 });
  const [exporting, setExporting] = useState(false);

  const [selected, setSelected] = useState<PaidReportDetail | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [debouncedKeyword, period, fromDate, toDate, viewed]);

  useEffect(() => {
    fetchReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedKeyword, period, fromDate, toDate, viewed, page]);

  const buildParams = (withPaging = true) => {
    const params: Parameters<typeof adminApi.getPaidReports>[0] = {
      keyword: debouncedKeyword,
      period,
      viewed,
      ...(period === 'custom'
        ? {
            from: fromDate || undefined,
            to: toDate || undefined,
          }
        : {}),
    };
    if (withPaging) {
      params.page = page;
      params.limit = limit;
    }
    return params;
  };

  const fetchReports = async () => {
    if (period === 'custom' && (!fromDate || !toDate)) {
      setError('직접 선택 기간에는 시작일과 종료일을 모두 지정해 주세요.');
      setReports([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await adminApi.getPaidReports(buildParams(true));
      if (response.success && response.reports) {
        setReports(response.reports);
        setTotal(response.pagination?.total ?? response.reports.length);
        setCounts({
          all: response.counts?.all ?? response.pagination?.total ?? response.reports.length,
          viewed: response.counts?.viewed ?? 0,
          unviewed: response.counts?.unviewed ?? 0,
        });
      } else {
        setError(response.error || '결제 내역을 불러오는데 실패했습니다.');
        setReports([]);
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 404) {
        setError(
          '백엔드에 유료 리포트 결제 내역 API(/api/admin/paid-reports)가 아직 없습니다. 서버 API 배포 후 다시 조회해 주세요.'
        );
      } else {
        setError('결제 내역을 불러오는 중 오류가 발생했습니다.');
      }
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDetail = async (row: PaidReportListItem) => {
    setSelected(row as PaidReportDetail);
    setDrawerOpen(true);
    setDetailLoading(true);
    try {
      const response = await adminApi.getPaidReportById(row.id);
      if (response.success && response.report) {
        setSelected(response.report);
      }
    } catch {
      // 목록 데이터로라도 기본 증적은 확인 가능
    } finally {
      setDetailLoading(false);
    }
  };

  const handleExportCsv = async () => {
    if (period === 'custom' && (!fromDate || !toDate)) {
      alert('직접 선택 기간에는 시작일과 종료일을 모두 지정해 주세요.');
      return;
    }

    setExporting(true);
    try {
      const { blob, filename } = await adminApi.exportPaidReportsCsv(buildParams(false));
      // 서버가 JSON 에러를 blob으로 줄 수 있음
      if (blob.type && blob.type.includes('application/json')) {
        throw new Error('server_json_error');
      }
      downloadBlob(blob, filename);
    } catch {
      // 폴백: 현재 페이지 목록 기준 클라이언트 CSV
      const csv = buildPaidReportsCsv(reports);
      downloadBlob(
        new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
        `paid-reports-page${page}-${new Date().toISOString().slice(0, 10)}.csv`
      );
      alert(
        '서버 CSV API가 없어 현재 화면에 보이는 목록으로 CSV를 만들었습니다. 전체 필터 결과는 서버 export API 배포 후 받아 주세요.'
      );
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    {
      header: '결제일시',
      accessor: 'createdAt' as keyof PaidReportListItem,
      cell: (value: string) => formatDateTimeSeoul(value),
      className: 'whitespace-nowrap',
    },
    {
      header: '주문번호 / 회원정보',
      accessor: 'orderId' as keyof PaidReportListItem,
      cell: (_value: string, row: PaidReportListItem) => (
        <div className="min-w-[180px]">
          <div className="font-mono text-xs text-gray-800">{row.orderId}</div>
          <div className="mt-0.5 font-medium text-gray-900">
            {row.user?.nickname || '-'}
            {row.user?.isDeleted ? ' (탈퇴)' : ''}
          </div>
          <div className="text-xs text-gray-500 truncate max-w-[200px]">
            {row.user?.email || `회원ID ${row.userId}`}
          </div>
        </div>
      ),
    },
    {
      header: '분석 사업지',
      accessor: (row: PaidReportListItem) => sitePairLabel(row),
      cell: (_value: string, row: PaidReportListItem) => (
        <div className="max-w-[220px] whitespace-normal text-sm text-gray-900 break-keep">
          {sitePairLabel(row)}
        </div>
      ),
    },
    {
      header: '결제금액',
      accessor: 'paidAmount' as keyof PaidReportListItem,
      cell: (value: number) => (
        <span className="font-medium text-gray-900 whitespace-nowrap">{formatWon(value)}</span>
      ),
    },
    {
      header: '약관·면책 동의',
      accessor: 'disclaimerAgreed' as keyof PaidReportListItem,
      cell: (_value: boolean, row: PaidReportListItem) => (
        <div className="min-w-[140px]">
          <span
            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
              isAgreedComplete(row)
                ? 'bg-green-100 text-green-800'
                : 'bg-yellow-100 text-yellow-800'
            }`}
          >
            {isAgreedComplete(row) ? '동의완료' : '동의 미완'}
          </span>
          <div className="mt-1 text-[11px] text-gray-500 leading-snug">
            {row.termsVersion || '-'}
            <br />
            {formatDateTimeSeoul(row.agreedAt)}
          </div>
        </div>
      ),
    },
    {
      header: '열람 증적 (IP)',
      accessor: 'viewCount' as keyof PaidReportListItem,
      cell: (_value: number, row: PaidReportListItem) => (
        <div className="min-w-[150px]">
          <span
            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
              isViewed(row) ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-700'
            }`}
          >
            {isViewed(row) ? `열람완료 (${row.viewCount}회)` : '미열람'}
          </span>
          <div className="mt-1 text-[11px] text-gray-500 leading-snug">
            최초열람 {formatDateTimeSeoul(row.firstViewedAt)}
            <br />
            {row.userIp || '-'}
          </div>
        </div>
      ),
    },
    {
      header: '상세 / 응대',
      accessor: () => null as any,
      cell: (_value: any, row: PaidReportListItem) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleOpenDetail(row);
          }}
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 whitespace-nowrap"
        >
          분석 근거 · 증적 보기
        </button>
      ),
    },
  ];

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">리포트 결제 내역</h1>
          <p className="mt-1 text-sm text-gray-500">
            유료 비교 리포트 결제·약관 동의·열람 증적과 산출 근거를 한곳에서 확인하고 CS 응대에 활용하세요.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionButton action="refresh" label="새로고침" onClick={fetchReports} />
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting || loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-base font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <ArrowDownTrayIcon className="h-5 w-5" />
            {exporting ? '다운로드 중...' : '엑셀(CSV) 다운로드'}
          </button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-4">
          <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="paid-report-search">
            검색
          </label>
          <input
            id="paid-report-search"
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="닉네임 / 이메일 / 주문번호 / 사업지명"
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="lg:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">기간</label>
          <div className="flex flex-wrap gap-1.5">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPeriod(opt.value)}
                className={`px-2.5 py-1.5 text-xs rounded-md border ${
                  period === opt.value
                    ? 'bg-gray-800 text-white border-gray-800'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">열람 여부</label>
          <div className="flex flex-wrap gap-1.5">
            {VIEWED_OPTIONS.map((opt) => {
              const countLabel =
                opt.value === 'all'
                  ? counts.all
                  : opt.value === 'viewed'
                    ? counts.viewed
                    : counts.unviewed;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setViewed(opt.value)}
                  className={`px-2.5 py-1.5 text-xs rounded-md border ${
                    viewed === opt.value
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {opt.label}
                  {countLabel > 0 ? ` (${countLabel})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {period === 'custom' && (
          <div className="lg:col-span-12 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="paid-from">
                시작일
              </label>
              <input
                id="paid-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="paid-to">
                종료일
              </label>
              <input
                id="paid-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-md text-sm"
              />
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-amber-50 border-l-4 border-amber-500 text-amber-900 p-4 mb-6" role="alert">
          <p className="text-sm">{error}</p>
        </div>
      )}

      <div className="bg-white shadow rounded-lg overflow-hidden">
        <DataTable
          columns={columns}
          data={reports}
          loading={loading}
          emptyMessage="결제 내역이 없습니다."
          onRowClick={handleOpenDetail}
          pagination={{
            currentPage: page,
            pageSize: limit,
            totalItems: total,
            onPageChange: (newPage) => setPage(newPage),
          }}
        />
      </div>

      <PaidReportDetailDrawer
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setSelected(null);
        }}
        report={selected}
        loading={detailLoading}
      />
    </div>
  );
};

export default PaidReportsPage;
