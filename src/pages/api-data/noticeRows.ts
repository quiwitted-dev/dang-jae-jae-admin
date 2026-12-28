import type {
  NoticeCandidate,
  NoticeCandidateUpdateItem,
  NoticeFieldDiff,
  NoticeSiteSearchItem,
  OlderNoticeCheck,
} from '../../types';

export const FIELD_LABELS: Record<string, string> = {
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

export const EDITABLE_FIELD_KEYS = Object.keys(FIELD_LABELS);

const isBlank = (value: unknown) => value == null || value === '';

const pickString = (item: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = item[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return '';
};

export const getCandidateText = (candidate: NoticeCandidate) =>
  typeof candidate.content === 'string'
    ? candidate.content
    : pickString(candidate, ['summary', 'body', 'rawContent', 'html']);

export const isLinked = (row: NoticeCandidateUpdateItem) => !!row.publicRenovationDataId && row.unmatched !== true;

export const isEdited = (row: NoticeCandidateUpdateItem, field: string) => !!row.editedFields?.includes(field);

export const hasEdits = (row: NoticeCandidateUpdateItem) => !!row.editedFields?.length;

export const readDiff = (row: NoticeCandidateUpdateItem, field: string): NoticeFieldDiff => {
  const value = row.fields?.[field];
  return value && typeof value === 'object' ? value : { before: null, after: value ?? null };
};

export const rowName = (row: NoticeCandidateUpdateItem) => String(row.renovationZoneName || row.projectName || '');

/** 서버가 보낸 행을 그대로 보여 준다. 서버가 보내지 않은 단계는 짐작해서 채우지 않는다. */
export const readRows = (candidate: NoticeCandidate): NoticeCandidateUpdateItem[] =>
  (candidate.updates || []).map((row) => ({
    ...row,
    fromStage: row.fromStage || '',
    toStage: row.toStage || '',
    renovationZoneName: pickString(row, ['renovationZoneName', 'projectName', 'name', 'title']),
  }));

const mark = (row: NoticeCandidateUpdateItem, fields: string[]) =>
  Array.from(new Set([...(row.editedFields || []), ...fields]));

export const editNumber = (row: NoticeCandidateUpdateItem, field: string, value: string): NoticeCandidateUpdateItem => ({
  ...row,
  fields: { ...row.fields, [field]: { ...readDiff(row, field), after: value === '' ? null : value } },
  editedFields: mark(row, [field]),
});

export const editStage = (row: NoticeCandidateUpdateItem, toStage: string): NoticeCandidateUpdateItem => ({
  ...row,
  toStage,
  editedFields: mark(row, ['toStage']),
});

export const editName = (row: NoticeCandidateUpdateItem, name: string): NoticeCandidateUpdateItem => ({
  ...row,
  renovationZoneName: name,
  projectName: name,
  editedFields: mark(row, ['projectName']),
});

export const blankRow = (): NoticeCandidateUpdateItem => ({
  renovationZoneName: '',
  fromStage: '',
  toStage: '',
  fields: {},
  editedFields: [],
  added: true,
});

/**
 * 고시와 자동으로 이어지지 않는 사업장을 관리자가 직접 연결한다.
 * 빈 행, 연결 안 된 고시 행, 하나뿐인 고시 행 순서로 채우고, 없으면 새 행을 붙인다.
 * 서버는 이런 사업장의 값을 다시 만들 수 없으므로 화면에 보이는 값을 모두 직접 입력으로 표시한다.
 */
export const linkByHand = (
  rows: NoticeCandidateUpdateItem[],
  site: NoticeSiteSearchItem
): NoticeCandidateUpdateItem[] => {
  const linked: NoticeCandidateUpdateItem = {
    publicRenovationDataId: site.id,
    originalId: site.originalId,
    businessNumber: site.businessNumber || site.originalId,
    renovationZoneName: site.renovationZoneName || site.projectName || site.address || '선택한 사업',
    projectName: site.projectName,
    district: site.district,
    fromStage: site.currentStage || '',
    unmatched: false,
    added: true,
  };
  const detected = rows.filter((row) => !row.added);
  const target =
    rows.find((row) => row.added && !isLinked(row)) ||
    detected.find((row) => !isLinked(row)) ||
    (detected.length === 1 ? detected[0] : undefined);
  if (!target) return [...rows, { ...blankRow(), ...linked }];

  const shown = EDITABLE_FIELD_KEYS.filter((field) => !isBlank(readDiff(target, field).after));
  if (target.toStage) shown.push('toStage');
  return rows.map((row) =>
    row === target
      ? {
          ...row,
          ...linked,
          fields: Object.fromEntries(
            EDITABLE_FIELD_KEYS.map((field) => [field, { before: null, after: readDiff(row, field).after ?? null }])
          ),
          editedFields: mark(row, shown).filter((field) => field !== 'projectName'),
        }
      : row
  );
};

const carryEdits = (from: NoticeCandidateUpdateItem, to: NoticeCandidateUpdateItem): NoticeCandidateUpdateItem => {
  const sameSite = isLinked(from) && String(from.publicRenovationDataId) === String(to.publicRenovationDataId);
  return (from.editedFields || []).reduce((row, field) => {
    if (field === 'toStage') return editStage(row, from.toStage || '');
    // 이름은 사업장마다 다르다. 다른 사업장으로 바꾸면 앞에서 적은 이름을 옮기지 않는다.
    if (field === 'projectName') return sameSite ? editName(row, rowName(from)) : row;
    return editNumber(row, field, String(readDiff(from, field).after ?? ''));
  }, to);
};

/** 사업장을 새로 연결한 서버 응답에, 화면에서 이미 고친 값과 추가한 행을 이어 붙인다. 연결된 행이 없으면 null */
export const keepEditsAfterLink = (
  rows: NoticeCandidateUpdateItem[],
  updated: NoticeCandidate,
  siteId?: string
): NoticeCandidateUpdateItem[] | null => {
  const fresh = readRows(updated).filter((row) => !row.added);
  const target = fresh.find((row) => isLinked(row) && (!siteId || String(row.publicRenovationDataId) === siteId));
  if (!target) return null;
  const detected = rows.filter((row) => !row.added);
  const source = detected.find((row) => !isLinked(row)) || detected[0];
  const kept = fresh.flatMap((row) => {
    if (row === target) return [source ? carryEdits(source, row) : row];
    if (!isLinked(row)) return [row];
    const local = detected.find((item) => String(item.publicRenovationDataId) === String(row.publicRenovationDataId));
    return local ? [carryEdits(local, row)] : [];
  });
  return [...kept, ...rows.filter((row) => row.added)];
};

/** 서버로 보낼 때는 화면에서 고칠 수 있는 칸만 보낸다. */
export const toRequestRows = (rows: NoticeCandidateUpdateItem[]): NoticeCandidateUpdateItem[] =>
  rows.map((row) => ({
    publicRenovationDataId: isLinked(row) ? row.publicRenovationDataId : undefined,
    originalId: isLinked(row) ? row.originalId : undefined,
    unmatched: !isLinked(row),
    added: row.added === true,
    editedFields: row.editedFields || [],
    renovationZoneName: row.renovationZoneName,
    projectName: row.projectName,
    district: row.district,
    fromStage: row.fromStage,
    toStage: row.toStage,
    fields: Object.fromEntries(EDITABLE_FIELD_KEYS.map((field) => [field, readDiff(row, field)])),
  }));

const sameValue = (left: unknown, right: unknown) => {
  const a = String(left ?? '').replace(/,/g, '').trim();
  const b = String(right ?? '').replace(/,/g, '').trim();
  return a === b || (a !== '' && b !== '' && Number(a) === Number(b));
};

/** 창을 열 때 받은 비교를 지금 화면 값에 맞춘다. 화면에서 지운 사업, 비운 칸, 저장값과 같게 고친 칸은 뺀다. */
export const adjustOlderNotice = (
  check: OlderNoticeCheck,
  rows: NoticeCandidateUpdateItem[]
): OlderNoticeCheck | null => {
  const sites = check.sites.flatMap((site) => {
    const row = rows.find((item) => isLinked(item) && String(item.publicRenovationDataId) === site.publicRenovationDataId);
    if (!row) return [];
    const adjust = (fields: typeof site.newer) =>
      fields.flatMap((field) => {
        const isStage = field.field === 'currentStage';
        if (!isEdited(row, isStage ? 'toStage' : field.field)) return [field];
        const typed = isStage ? row.toStage : readDiff(row, field.field).after;
        if (isBlank(typed) || sameValue(typed, field.storedValue)) return [];
        return [{ ...field, incomingValue: typed ?? null, handEdited: true }];
      });
    const next = { ...site, newer: adjust(site.newer), unknown: adjust(site.unknown) };
    return next.newer.length || next.unknown.length ? [next] : [];
  });
  return sites.length ? { ...check, sites } : null;
};
