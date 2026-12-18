// src/exam/DetailedTab.tsx
// 
import { useState, useEffect } from 'react';
import DateRangeFilter from '../components/DateRangeFilter';
import UserSelectFilter from '../components/UserSelectFilter';
import { getScoreColor } from '../utils/scoreUtils'; // ⭐️ 공통 유틸 함수 임포트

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
  MODE?: string;
}

type QuestionType = '주' | '객';

interface DetailSummaryItem {
  title: string;
  count: number;
  subjectiveMaxScore: number | null; // 주관식 최고 점수
  objectiveMaxScore: number | null;  // 객관식 최고 점수
  overallMaxScore: number;           // 모드 구분 없을 때 대비 최고 점수
  status: string;
}

interface TesterDailyGroup {
  [date: string]: DetailSummaryItem[];
}

interface TesterProcessedData {
  weekly: DetailSummaryItem[];
  daily: TesterDailyGroup;
  totalTesterCount: number;
  weeklySubjectCount: number; // ⭐️ 주간 합계 과목 건수
  subjectiveCount: number;    // ⭐️ 주간 과목 기준 주관식 개수 (객+주 동시 존재 시 주 +1)
  objectiveCount: number;     // ⭐️ 주간 과목 기준 객관식 개수
}

interface GroupedData {
  [tester: string]: TesterProcessedData;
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

// 과목명 기준 정렬 (숫자/한글/영문 자연 정렬, 예: 800.32 -> 800.33 -> 800.34 -> 바빠34.44 -> 바빠34.45)
const sortBySubjectTitle = (a: DetailSummaryItem, b: DetailSummaryItem) => {
  const titleCompare = a.title.localeCompare(b.title, 'ko', {
    numeric: true,
    sensitivity: 'base',
  });
  if (titleCompare !== 0) return titleCompare;
  return a.title.localeCompare(b.title);
};

// MODE 값이 '주관식'으로 시작하면 '주', '객관식'으로 시작하면 '객'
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

// 주간 합계 옆 객/주 뱃지 + 건수 표기
function WeeklyModeCountDisplay({
  objectiveCount,
  subjectiveCount,
}: {
  objectiveCount: number;
  subjectiveCount: number;
}) {
  const hasObj = objectiveCount > 0;
  const hasSub = subjectiveCount > 0;

  if (!hasObj && !hasSub) return null;

  if (hasObj && hasSub) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
        <span className="inline-flex items-center gap-1 text-teal-600">
          <QuestionTypeBadge type="객" />
          <span>{objectiveCount}개</span>
        </span>
        <span className="text-gray-300">·</span>
        <span className="inline-flex items-center gap-1 text-violet-600">
          <QuestionTypeBadge type="주" />
          <span>{subjectiveCount}개</span>
        </span>
      </span>
    );
  }

  if (hasSub) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-600">
        <QuestionTypeBadge type="주" />
        <span>{subjectiveCount}개</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600">
      <QuestionTypeBadge type="객" />
      <span>{objectiveCount}개</span>
    </span>
  );
}

// 주/객 최고 점수 및 뱃지를 함께 렌더링하는 컴포넌트
function ScoreSummaryDisplay({ item }: { item: DetailSummaryItem }) {
  const hasSub = item.subjectiveMaxScore !== null;
  const hasObj = item.objectiveMaxScore !== null;

  // 둘 다 없는 경우(예외 데이터) 기존 최고 점수 표기
  if (!hasSub && !hasObj) {
    return (
      <span className={`font-bold text-sm ${getScoreColor(item.overallMaxScore)}`}>
        최고 {item.overallMaxScore}점
      </span>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {hasSub && (
        <div className="flex items-center gap-1.5">
          <QuestionTypeBadge type="주" />
          <span className={`font-bold text-xs ${getScoreColor(item.subjectiveMaxScore!)}`}>
            최고 {item.subjectiveMaxScore}점
          </span>
        </div>
      )}
      {hasObj && (
        <div className="flex items-center gap-1.5">
          <QuestionTypeBadge type="객" />
          <span className={`font-bold text-xs ${getScoreColor(item.objectiveMaxScore!)}`}>
            최고 {item.objectiveMaxScore}점
          </span>
        </div>
      )}
    </div>
  );
}

export default function DetailedTab() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedUser, setSelectedUser] = useState('전체 수험자');
  
  const [groupedData, setGroupedData] = useState<GroupedData>({});
  const [isLoading, setIsLoading] = useState(false);

  const { monday, sunday } = getWeekBoundaries(currentDate);
  const dateRangeText = `${monday.getMonth() + 1}/${String(monday.getDate()).padStart(2, '0')} ~ ${sunday.getMonth() + 1}/${String(sunday.getDate()).padStart(2, '0')}`;

  const fetchExamStatus = async () => {
    setIsLoading(true);
    try {
      const startDateStr = formatDate(monday);
      
      const apiEndDate = new Date(sunday);
      apiEndDate.setDate(apiEndDate.getDate() + 1);
      const endDateStr = formatDate(apiEndDate);

      const requestBody: any = {
        startDate: startDateStr,
        endDate: endDateStr,
      };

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
        const grouped: GroupedData = {};

        const updateSummary = (
          summary: DetailSummaryItem,
          score: number,
          status: string,
          qType: QuestionType | null
        ) => {
          summary.count += 1;

          if (score > summary.overallMaxScore) {
            summary.overallMaxScore = score;
            summary.status = status;
          }

          if (qType === '주') {
            if (summary.subjectiveMaxScore === null || score > summary.subjectiveMaxScore) {
              summary.subjectiveMaxScore = score;
            }
          } else if (qType === '객') {
            if (summary.objectiveMaxScore === null || score > summary.objectiveMaxScore) {
              summary.objectiveMaxScore = score;
            }
          }
        };

        result.data.forEach((item: ApiResponseItem) => {
          const tester = item.TESTER;
          const date = item.DIS_TEST_DATE;
          const title = item.TEST_GRP_NM;
          const score = Number(item.TEST_SCORE) || 0;
          const status = item.USE_YN === 'Y' ? '사용' : '미사용';
          const qType = parseQuestionType(item.MODE);

          if (!grouped[tester]) {
            grouped[tester] = {
              weekly: [],
              daily: {},
              totalTesterCount: 0,
              weeklySubjectCount: 0,
              subjectiveCount: 0,
              objectiveCount: 0,
            };
          }

          grouped[tester].totalTesterCount += 1;

          if (!grouped[tester].daily[date]) {
            grouped[tester].daily[date] = [];
          }

          let dailySummary = grouped[tester].daily[date].find(s => s.title === title);
          if (!dailySummary) {
            dailySummary = {
              title,
              count: 0,
              subjectiveMaxScore: null,
              objectiveMaxScore: null,
              overallMaxScore: -1,
              status: '미사용',
            };
            grouped[tester].daily[date].push(dailySummary);
          }
          updateSummary(dailySummary, score, status, qType);

          let weeklySummary = grouped[tester].weekly.find(s => s.title === title);
          if (!weeklySummary) {
            weeklySummary = {
              title,
              count: 0,
              subjectiveMaxScore: null,
              objectiveMaxScore: null,
              overallMaxScore: -1,
              status: '미사용',
            };
            grouped[tester].weekly.push(weeklySummary);
          }
          updateSummary(weeklySummary, score, status, qType);
        });

        // ⭐️ 과목명(title) 기준으로 weekly 및 daily 배열 정렬 + 과목당 최대 1개(객+주 동시 존재 시 주 +1) 집계
        Object.keys(grouped).forEach((tester) => {
          const testerData = grouped[tester];
          testerData.weekly.sort(sortBySubjectTitle);
          testerData.weeklySubjectCount = testerData.weekly.length;

          let objSubjects = 0;
          let subSubjects = 0;
          testerData.weekly.forEach((item) => {
            const hasObj = item.objectiveMaxScore !== null;
            const hasSub = item.subjectiveMaxScore !== null;

            if (hasObj && hasSub) {
              subSubjects += 1;
            } else if (hasSub) {
              subSubjects += 1;
            } else if (hasObj) {
              objSubjects += 1;
            }
          });
          testerData.objectiveCount = objSubjects;
          testerData.subjectiveCount = subSubjects;

          Object.keys(testerData.daily).forEach((date) => {
            testerData.daily[date].sort(sortBySubjectTitle);
          });
        });

        setGroupedData(grouped);
      }
    } catch (error) {
      console.error('API 호출 에러:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchExamStatus();
  }, [currentDate, selectedUser]);

  const handlePrevWeek = () => {
    const prev = new Date(currentDate);
    prev.setDate(prev.getDate() - 7);
    setCurrentDate(prev);
  };

  const handleNextWeek = () => {
    const next = new Date(currentDate);
    next.setDate(next.getDate() + 7);
    setCurrentDate(next);
  };

  const handleThisWeek = () => {
    setCurrentDate(new Date());
  };

  return (
    <div className="flex flex-col h-[calc(100vh-100px)]">
      {/* 상단 고정 영역 */}
      <div className="shrink-0">
        <div className="bg-white p-4 rounded-2xl shadow-sm mb-4 space-y-4">
          <DateRangeFilter
            dateRange={dateRangeText}
            onPrev={handlePrevWeek}
            onNext={handleNextWeek}
            onThisWeek={handleThisWeek}
          />
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <UserSelectFilter
                selectedUser={selectedUser}
                onChangeUser={setSelectedUser}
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
        </div>
      </div>

      {/* 하단 스크롤 영역 */}
      <div className="flex-1 overflow-y-auto min-h-0 pr-1 pb-4 space-y-4">
        {isLoading ? (
          <div className="text-center py-10 text-gray-400 bg-white rounded-2xl border border-gray-100">
            데이터를 처리하는 중입니다...
          </div>
        ) : Object.keys(groupedData).length > 0 ? (
          Object.entries(groupedData).map(([tester, data]) => (
            <div key={tester} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-5">
              
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h3 className="text-base font-bold text-gray-800 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                  {tester}
                </h3>
                <span className="text-xs text-gray-400 font-medium">
                  총 건수: {data.totalTesterCount}건
                </span>
              </div>

              {/* 주간 합계 영역 */}
              {data.weekly && data.weekly.length > 0 && (
                <div className="bg-blue-50/50 p-3.5 rounded-2xl border border-blue-100/80 space-y-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="text-xs font-bold text-blue-600 flex items-center gap-1.5 shrink-0">
                        <span>📊 주간 합계</span>
                      </div>
                      <WeeklyModeCountDisplay
                        objectiveCount={data.objectiveCount}
                        subjectiveCount={data.subjectiveCount}
                      />
                    </div>
                    <span className="inline-flex items-center shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100/80 text-blue-700">
                      {data.weeklySubjectCount}과목
                    </span>
                  </div>
                  <div className="space-y-2">
                    {data.weekly.map((item, idx) => (
                      <div 
                        key={idx} 
                        className="flex items-center justify-between gap-2 bg-white p-3 rounded-xl text-xs transition-all border border-blue-100/60 shadow-xs"
                      >
                        <div className="font-semibold text-gray-800 text-[13px] truncate">
                          {item.title}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-gray-500 font-medium">
                            {item.count}건
                          </span>
                          <ScoreSummaryDisplay item={item} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 일자별 상세 영역 */}
              <div className="space-y-4 pt-1">
                <div className="text-xs font-bold text-gray-400 px-1">
                  일자별 상세
                </div>
                {Object.entries(data.daily).map(([date, items]) => (
                  <div key={date} className="space-y-2 pt-3 border-t border-gray-50 first:border-t-0 first:pt-0">
                    
                    <div className="text-xs font-semibold text-gray-500 px-1">
                      {date}
                    </div>

                    <div className="space-y-2">
                      {items.map((item, idx) => (
                        <div 
                          key={idx} 
                          className="flex items-center justify-between gap-2 bg-gray-50/70 hover:bg-gray-50 p-3 rounded-xl text-xs transition-all border border-gray-100/50 w-full"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-medium text-gray-800 text-[13px] truncate">
                              {item.title}
                            </div>
                            <div className="text-gray-500 text-[11px]">
                              진행 건수: <span className="font-bold text-blue-600">{item.count}건</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <ScoreSummaryDisplay item={item} />
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                              item.status === '사용'
                                ? 'border-blue-300 text-blue-500 bg-blue-50'
                                : 'border-gray-200 text-gray-500 bg-gray-50'
                            }`}>
                              {item.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                  </div>
                ))}
              </div>

            </div>
          ))
        ) : (
          <div className="text-center py-10 text-gray-400 bg-white rounded-2xl border border-gray-100">
            해당 조건에 등록된 데이터가 없습니다.
          </div>
        )}
      </div>
    </div>
  );
}