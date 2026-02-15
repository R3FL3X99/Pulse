const tabs = ["Home", "Explore", "Bookmarks", "Profile", "Messages"];

export function Sidebar({ activeTab, onTabChange, onLogout }) {
  return (
    <>
      <aside className="sticky top-5 hidden h-[calc(100vh-2.5rem)] w-60 rounded-3xl border border-black/10 bg-white p-5 lg:flex lg:flex-col">
        <div>
          <p className="font-display text-xl font-semibold text-slate-900">Pulse</p>
        </div>

        <nav className="mt-8 space-y-2">
          {tabs.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => onTabChange(tab)}
                className={`w-full rounded-2xl px-4 py-3 text-left text-sm font-medium transition ${
                  isActive
                    ? "bg-black text-white"
                    : "text-slate-600 hover:bg-black/5 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto">
          <button
            onClick={onLogout}
            className="w-full rounded-xl border border-black/15 bg-white px-3 py-2 text-sm font-medium text-slate-800 transition hover:border-black/40 hover:text-black"
          >
            Log Out
          </button>
        </div>
      </aside>

      <nav className="fixed inset-x-0 bottom-0 z-[120] w-full border-t border-black/10 bg-white/95 px-1.5 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop-blur lg:hidden pointer-events-auto">
        <div className="mx-auto grid w-full max-w-md grid-cols-5 items-center">
          {tabs.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => onTabChange(tab)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-[10px] font-medium transition ${
                  isActive ? "text-black" : "text-slate-500 hover:text-slate-800"
                }`}
                aria-label={tab}
              >
                <TabIcon tab={tab} active={isActive} />
                <span className="sr-only">{tab}</span>
                <span
                  aria-hidden="true"
                  className={`h-1 w-1 rounded-full ${isActive ? "bg-black" : "bg-transparent"}`}
                />
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function TabIcon({ tab, active }) {
  const className = `h-[18px] w-[18px] ${active ? "text-black" : "text-slate-500"}`;

  if (tab === "Home") {
    if (active) {
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M12 3.8l9 7.2v8.2a1 1 0 01-1 1h-5.3a1 1 0 01-1-1v-5.1h-3.4v5.1a1 1 0 01-1 1H4a1 1 0 01-1-1V11l9-7.2z" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M3 11.5L12 4l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6.5 10.5V20h11v-9.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (tab === "Explore") {
    if (active) {
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M10.8 3.8a7 7 0 105.18 11.7l3.06 3.06a1 1 0 001.41-1.41l-3.06-3.06A7 7 0 0010.8 3.8zm0 2a5 5 0 110 10 5 5 0 010-10z" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-4-4" strokeLinecap="round" />
      </svg>
    );
  }

  if (tab === "Bookmarks") {
    if (active) {
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M7 4.75A1.75 1.75 0 005.25 6.5v13a.4.4 0 00.64.32L12 15.3l6.1 4.52a.4.4 0 00.65-.32v-13A1.75 1.75 0 0017 4.75H7z" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M7 4.75h10A1.75 1.75 0 0118.75 6.5v12.9l-6.75-4.75-6.75 4.75V6.5A1.75 1.75 0 017 4.75z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (tab === "Messages") {
    if (active) {
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M4 5.5A2.5 2.5 0 016.5 3h11A2.5 2.5 0 0120 5.5v8A2.5 2.5 0 0117.5 16h-7.9l-4.4 4a.5.5 0 01-.84-.37V16A2.5 2.5 0 014 13.5v-8z" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M4 5.5A2.5 2.5 0 016.5 3h11A2.5 2.5 0 0120 5.5v8a2.5 2.5 0 01-2.5 2.5H9.8l-4.4 4V16A2.5 2.5 0 014 13.5v-8z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (active) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="M12 3.5a5 5 0 100 10 5 5 0 000-10zM4.5 20c1.5-3.2 4.3-5 7.5-5s6 1.8 7.5 5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c1.5-3.2 4-4.8 7-4.8s5.5 1.6 7 4.8" strokeLinecap="round" />
    </svg>
  );
}
