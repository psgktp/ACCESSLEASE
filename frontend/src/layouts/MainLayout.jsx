export default function MainLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">AccessLease</h1>
            <p className="text-xs text-slate-400">
              Time &amp; Usage-Bound Access Management — Phase 1 Foundation
            </p>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
            v0.1.0
          </span>
        </div>
      </header>
      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-10">{children}</main>
    </div>
  );
}
