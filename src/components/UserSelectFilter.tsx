// src/components/UserSelectFilter.tsx

export const DEFAULT_USER_LIST = [
  '전체 수험자',
  '정진명',
  '정민규',
  '이예은',
  '이예찬',
  '오리온',
  '강지원',
  '강지우',
  '언노운',
] as const;

interface UserSelectFilterProps {
  users?: readonly string[];
  selectedUser: string;
  onChangeUser: (user: string) => void;
}

export default function UserSelectFilter({
  users = DEFAULT_USER_LIST,
  selectedUser,
  onChangeUser,
}: UserSelectFilterProps) {
  return (
    <div className="flex items-center gap-4">
      <span className="text-gray-600 font-medium min-w-[60px]">수험자</span>
      <div className="relative flex-1">
        <select
          value={selectedUser}
          onChange={(e) => onChangeUser(e.target.value)}
          className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-700 appearance-none outline-none focus:border-blue-500"
        >
          {users.map((user) => (
            <option key={user} value={user}>
              {user}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}