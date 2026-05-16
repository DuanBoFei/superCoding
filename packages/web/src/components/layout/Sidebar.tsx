export function Sidebar() {
  return (
    <aside
      role="complementary"
      className="w-[280px] h-screen overflow-y-auto border-r border-gray-200 bg-gray-50 flex flex-col"
    >
      {/* New Chat button */}
      <div className="p-4">
        <button
          type="button"
          className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors"
        >
          新对话
        </button>
      </div>

      {/* Sessions section */}
      <div className="px-4 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          Sessions
        </h2>
        <div className="mt-2 text-sm text-gray-400">暂无会话</div>
      </div>

      {/* Projects section */}
      <div className="px-4 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          Projects
        </h2>
        <div className="mt-2 text-sm text-gray-400">暂无项目</div>
      </div>
    </aside>
  );
}
