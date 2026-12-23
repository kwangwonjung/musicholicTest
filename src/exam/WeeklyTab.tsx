// src/exam/WeeklyTab.tsx
// 주별 Tab
import { useState, useEffect, useCallback, useMemo } from 'react';
import StatusFilter from '../components/StatusFilter';
import DateRangeFilter from '../components/DateRangeFilter';
import UserSelectFilter, { DEFAULT_USER_LIST } from '../components/UserSelectFilter';
import RecordList from '../components/RecordList';
import type { RecordType } from '../types/record';

type SortOrderType = 'time' | 'name';
type QuestionType = '주' | '객';

const ORDER_MAP: Record<SortOrderType, string> = {
  time: 'TEST_DATE.desc,TEST_SCORE.asc',
  name: 'DIS_TEST_DATE.desc,TEST_GRP_NM.asc,TEST_DATE.desc,TEST_SCORE.asc',
};

// DetailTab.tsx와 동일한 모드(주관식/객관식) 텍스트 및 배지 색상
export const MODE_TEXT_COLORS = {
  subjective: 'text-violet-600', // 주관식 (한 → 영), 주관식
  objective: 'text-teal-600',    // 객관식
} as const;

export const MODE_BADGE_CLASSES = {
  subjective: 'bg-violet-50 text-violet-600 border-violet-200/80',
  objective: 'bg-teal-50 text-teal-600 border-teal-200/80',
} as const;

export const getModeTextColor = (mode?: string): string => {
  const trimmed = (mode || '').trim();
  if (trimmed.startsWith('주관식')) return MODE_TEXT_COLORS.subjective;
  if (trimmed.startsWith('객관식')) return MODE_TEXT_COLORS.objective;
  return 'text-gray-700';
};

const parseQuestionType = (mode?: string): QuestionType | null => {
  const trimmed = (mode || '').trim();
  if (trimmed.startsWith('주관식')) return '주';
  if (trimmed.startsWith('객관식')) return '객';
  return null;
};

function QuestionTypeBadge({ type }: { type: QuestionType }) {
  const isSubjective = type === '주';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none border ${
        isSubjective
          ? 'bg-violet-50 text-violet-600 border-violet-200/80'
          : 'bg-teal-50 text-teal-600 border-teal-200/80'
      }`}
      title={isSubjective ? '주관식' : '객관식'}
    >
      {type}
    </span>
  );
}

interface ApiResponseItem {
  SEQ: number;
  TESTER: string;
  TEST_DATE: string;
  DIS_TEST_DATE: string;
  TEST_GRP_NM: string;
  TEST_SCORE: number;
  CORRECT_CNT: number;
  TOTAL_CNT: number;
  DURATION: string;
  CREATED_AT: string;
  USE_YN: string;
  MODE: string;
  HINT_CNT: number;
}

interface SelectTestRstRequestBody {
  startDate: string;
  endDate: string;
  order: string;
  useYn?: 'Y' | 'N';
  tester?: string;
}

const getWeekBoundaries = (date: Date) => {
  const target = new Date(date);
  const day = target.getDay();
  const diffToMonday = target.getDate() - day + (day === 0 ? -6 : 1);

  const monday = new Date(target);
  monday.setDate(diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return { monday, sunday };
};

const formatDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// URL의 쿼리 파라미터에서 tester 값을 가져오는 헬퍼 함수
const getInitialUser = () => {
  const params = new URLSearchParams(window.location.search);
  const tester = params.get('tester');
  return tester ? tester : '전체 수험자';
};

export default function WeeklyTab() {
  const [status, setStatus] = useState('전체');
  const [currentDate, setCurrentDate] = useState(new Date());

  // URL 쿼리 파라미터의 tester 값을 초기값으로 설정
  const [selectedUser, setSelectedUser] = useState(getInitialUser);
  const [sortOrder, setSortOrder] = useState<SortOrderType>('time');

  const [records, setRecords] = useState<RecordType[]>([]);
  const [originalRecords, setOriginalRecords] = useState<RecordType[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [isEditMode, setIsEditMode] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');

  const { monday, sunday } = getWeekBoundaries(currentDate);
  const startDateStr = formatDate(monday);

  const apiEndDate = new Date(sunday);
  apiEndDate.setDate(apiEndDate.getDate() + 1);
  const endDateStr = formatDate(apiEndDate);

  const dateRangeText = `${monday.getMonth() + 1}/${String(monday.getDate()).padStart(2, '0')} ~ ${sunday.getMonth() + 1}/${String(sunday.getDate()).padStart(2, '0')}`;

  const { objectiveCount, subjectiveCount } = useMemo(() => {
    let obj = 0;
    let sub = 0;
    records.forEach((record) => {
      const qType = parseQuestionType(record.mode);
      if (qType === '객') obj += 1;
      else if (qType === '주') sub += 1;
    });
    return { objectiveCount: obj, subjectiveCount: sub };
  }, [records]);

  const fetchExamStatus = useCallback(async () => {
    setIsLoading(true);
    try {
      const requestBody: SelectTestRstRequestBody = {
        startDate: startDateStr,
        endDate: endDateStr,
        order: ORDER_MAP[sortOrder],
      };

      if (status === '사용') {
        requestBody.useYn = 'Y';
      } else if (status === '미사용') {
        requestBody.useYn = 'N';
      }

      if (selectedUser !== '전체 수험자') {
        requestBody.tester = selectedUser;
      }

      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

      const response = await fetch(`${API_BASE_URL}/api/examstatus/selectTestRst`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || '데이터를 불러오는데 실패했습니다.');
      }

      if (Array.isArray(result.data)) {
        const mappedData: RecordType[] = result.data.map((item: ApiResponseItem) => ({
          id: item.SEQ,
          name: item.TESTER,
          date: item.DIS_TEST_DATE,
          title: item.TEST_GRP_NM,
          score: item.TEST_SCORE,
          time: item.DURATION,
          mode: item.MODE,
          hintCnt: item.HINT_CNT,
          status: item.USE_YN === 'Y' ? '사용' : '미사용',
        }));

        setRecords(mappedData);
        setOriginalRecords(mappedData.map((row) => ({ ...row })));
      }
    } catch (error) {
      console.error('API 호출 에러:', error);
    } finally {
      setIsLoading(false);
    }
  }, [startDateStr, endDateStr, sortOrder, status, selectedUser]);

  useEffect(() => {
    fetchExamStatus();
  }, [fetchExamStatus]);

  const confirmDiscardIfEditing = () => {
    if (!isEditMode) return true;
    const hasChanges = records.some((record) => {
      const original = originalRecords.find((orig) => orig.id === record.id);
      if (!original) return false;
      return record.name !== original.name || record.status !== original.status;
    });
    if (!hasChanges) {
      setIsEditMode(false);
      return true;
    }
    const confirmed = window.confirm('수정 중인 내용이 있습니다. 저장하지 않고 조건을 변경하시겠습니까?');
    if (confirmed) {
      setIsEditMode(false);
    }
    return confirmed;
  };

  const handleStatusChange = (nextStatus: string) => {
    if (!confirmDiscardIfEditing()) return;
    setStatus(nextStatus);
  };

  const handleUserFilterChange = (nextUser: string) => {
    if (!confirmDiscardIfEditing()) return;
    setSelectedUser(nextUser);
  };

  const handleSortOrderChange = (nextOrder: SortOrderType) => {
    if (!confirmDiscardIfEditing()) return;
    setSortOrder(nextOrder);
  };

  const handlePrevWeek = () => {
    if (!confirmDiscardIfEditing()) return;
    const prev = new Date(currentDate);
    prev.setDate(prev.getDate() - 7);
    setCurrentDate(prev);
  };

  const handleNextWeek = () => {
    if (!confirmDiscardIfEditing()) return;
    const next = new Date(currentDate);
    next.setDate(next.getDate() + 7);
    setCurrentDate(next);
  };

  const handleThisWeek = () => {
    if (!confirmDiscardIfEditing()) return;
    setCurrentDate(new Date());
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === '12340') {
      setIsEditMode(true);
      setIsPasswordModalOpen(false);
      setPasswordInput('');
    } else {
      alert('비밀번호가 일치하지 않습니다.');
    }
  };

  const handleUserChange = (id: number, newName: string) => {
    setRecords((prev) => prev.map((item) => (item.id === id ? { ...item, name: newName } : item)));
  };

  const handleStatusToggle = (id: number) => {
    setRecords((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const nextStatus = item.status === '사용' ? '미사용' : '사용';
          return { ...item, status: nextStatus };
        }
        return item;
      })
    );
  };

  const handleSaveComplete = async () => {
    const modifiedItems = records.filter((record) => {
      const original = originalRecords.find((orig) => orig.id === record.id);
      if (!original) return false;
      return record.name !== original.name || record.status !== original.status;
    });

    if (modifiedItems.length === 0) {
      setIsEditMode(false);
      return;
    }

    try {
      setIsLoading(true);
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

      const payload = modifiedItems.map((item) => ({
        SEQ: item.id,
        TESTER: item.name,
        USE_YN: item.status === '사용' ? 'Y' : 'N',
      }));

      const response = await fetch(`${API_BASE_URL}/api/examstatus/updateTestRst`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ items: payload }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || '데이터 수정에 실패했습니다.');
      }

      alert('성공적으로 수정되었습니다.');
      setIsEditMode(false);
      await fetchExamStatus();
    } catch (error) {
      console.error('수정 API 호출 에러:', error);
      alert('수정 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-100px)]">
      {/* 상단 고정 영역 (필터 + 좌측 총 건수 / 우측 수정모드 버튼) */}
      <div className="shrink-0">
        <div className="bg-white p-4 rounded-2xl shadow-sm mb-2 space-y-4">
          <StatusFilter selectedStatus={status} onChangeStatus={handleStatusChange} />
          <DateRangeFilter
            dateRange={dateRangeText}
            onPrev={handlePrevWeek}
            onNext={handleNextWeek}
            onThisWeek={handleThisWeek}
          />

          {/* UserSelectFilter와 독립된 돋보기 버튼 가로 배치 */}
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <UserSelectFilter
                selectedUser={selectedUser}
                onChangeUser={handleUserFilterChange}
              />
            </div>

            <button
              onClick={fetchExamStatus}
              className="shrink-0 flex items-center justify-center w-[36px] h-[36px] bg-blue-600 text-white rounded-xl shadow-sm hover:bg-blue-700 transition-colors cursor-pointer"
              title="조회"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </button>
          </div>

          {/* 정렬기준 라디오 박스 */}
          <div className="flex items-center gap-3 text-sm pt-0.5">
            <span className="w-16 shrink-0 font-medium text-gray-600">정렬기준</span>
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-gray-700">
                <input
                  type="radio"
                  name="weeklySortOrder"
                  value="time"
                  checked={sortOrder === 'time'}
                  onChange={() => handleSortOrderChange('time')}
                  className="accent-blue-600 cursor-pointer"
                />
                <span>시험시간</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-gray-700">
                <input
                  type="radio"
                  name="weeklySortOrder"
                  value="name"
                  checked={sortOrder === 'name'}
                  onChange={() => handleSortOrderChange('name')}
                  className="accent-blue-600 cursor-pointer"
                />
                <span>명칭</span>
              </label>
            </div>
          </div>
        </div>

        {/* 좌측 총 건수, 우측 수정모드 버튼 배치 */}
        <div className="flex justify-between items-center mb-3 px-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 flex-wrap">
            <span>
              총 건수: <span className="font-bold text-gray-800">{records.length}건</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span>(</span>
              <span className="inline-flex items-center gap-0.5 text-teal-600 font-semibold">
                <QuestionTypeBadge type="객" />
                <span>: {objectiveCount}건</span>
              </span>
              <span>,</span>
              <span className="inline-flex items-center gap-0.5 text-violet-600 font-semibold">
                <QuestionTypeBadge type="주" />
                <span>: {subjectiveCount}건</span>
              </span>
              <span>)</span>
            </span>
          </div>

          {isEditMode ? (
            <button
              onClick={handleSaveComplete}
              className="px-4 py-1.5 bg-red-500 text-white rounded-lg text-xs font-bold shadow-sm hover:bg-red-600 transition-all cursor-pointer"
            >
              수정 완료
            </button>
          ) : (
            <button
              onClick={() => setIsPasswordModalOpen(true)}
              className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold shadow-sm hover:bg-blue-700 transition-all cursor-pointer"
            >
              수정모드
            </button>
          )}
        </div>
      </div>

      {/* 하단 스크롤 영역 */}
      <div className="flex-1 overflow-y-auto min-h-0 pr-1 pb-4">
        {isLoading ? (
          <div className="text-center py-10 text-gray-400 bg-white rounded-2xl border border-gray-100">
            데이터를 처리하는 중입니다...
          </div>
        ) : records.length > 0 ? (
          <RecordList
            records={records}
            isEditMode={isEditMode}
            userList={[...DEFAULT_USER_LIST]}
            onUserChange={handleUserChange}
            onStatusToggle={handleStatusToggle}
            getModeTextColor={getModeTextColor}
          />
        ) : (
          <div className="text-center py-10 text-gray-400 bg-white rounded-2xl border border-gray-100">
            해당 조건에 등록된 데이터가 없습니다.
          </div>
        )}
      </div>

      {/* 비밀번호 입력 레이어 팝업 Modal */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="font-bold text-gray-800 text-base">수정모드 비밀번호 입력</h3>
            <p className="text-xs text-gray-500">수정 권한 비밀번호를 입력해주세요.</p>

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="비밀번호를 입력하세요"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                autoFocus
              />
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPasswordModalOpen(false);
                    setPasswordInput('');
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-600 rounded-lg text-xs font-bold hover:bg-gray-200 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 cursor-pointer"
                >
                  확인
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}