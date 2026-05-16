import { useEffect } from 'react';
import { useSessionStore } from '../../stores/sessionStore.js';
import { ProjectSidebar } from '../project/ProjectSidebar.js';

/**
 * Format an ISO date string into a Chinese relative time string.
 * e.g. "刚刚", "5分钟前", "2小时前", "3天前", or absolute date.
 */
function formatRelativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diffMs = now - then;

  if (diffMs < 60_000) return '刚刚';
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(diffMs / 86_400_000);
  if (days < 7) return `${days}天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}

export function Sidebar() {
  const sessions = useSessionStore((s) => s.sessions);
  const currentSessionId = useSessionStore((s) => s.currentSessionId);
  const isLoading = useSessionStore((s) => s.isLoading);
  const fetchSessions = useSessionStore((s) => s.fetchSessions);
  const newSession = useSessionStore((s) => s.newSession);
  const switchSession = useSessionStore((s) => s.switchSession);
  const deleteSession = useSessionStore((s) => s.deleteSession);

  // Fetch sessions on mount
  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  return (
    <aside
      role="complementary"
      className="w-[280px] h-screen overflow-y-auto border-r border-gray-200 bg-gray-50 flex flex-col"
    >
      {/* New Chat button */}
      <div className="p-4">
        <button
          type="button"
          onClick={() => newSession()}
          className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors"
        >
          新对话
        </button>
      </div>

      {/* Sessions section */}
      <div className="px-4 py-2 flex-1 overflow-y-auto">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          Sessions
        </h2>
        <div className="mt-2">
          {isLoading ? (
            <div className="text-sm text-gray-400">加载中...</div>
          ) : sessions.length === 0 ? (
            <div className="text-sm text-gray-400">暂无会话</div>
          ) : (
            <ul className="space-y-1" role="list">
              {sessions.map((session) => {
                const isCurrent = session.id === currentSessionId;
                return (
                  <li key={session.id}>
                    <div
                      onClick={() => switchSession(session.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          switchSession(session.id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className={`flex items-center justify-between px-2 py-1.5 rounded cursor-pointer text-sm ${
                        isCurrent
                          ? 'bg-blue-100 border-l-2 border-blue-500'
                          : 'hover:bg-gray-100 border-l-2 border-transparent'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="truncate text-gray-800">
                          {session.title || '新对话'}
                        </div>
                        <div className="text-xs text-gray-400">
                          {formatRelativeTime(session.updatedAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSession(session.id);
                        }}
                        className="ml-2 text-gray-400 hover:text-red-500 flex-shrink-0 px-1"
                        title="删除"
                        aria-label={`删除 ${session.title || '会话'}`}
                      >
                        &times;
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Projects section */}
      <div className="px-4 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          Projects
        </h2>
        <ProjectSidebar />
      </div>
    </aside>
  );
}
