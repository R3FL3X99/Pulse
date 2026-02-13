import { Link } from "react-router-dom";

export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mx-auto mb-4 flex w-fit items-center gap-0.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black text-sm font-bold text-white">
            P
          </span>
          <span className="font-display text-2xl font-semibold tracking-tight text-slate-900">ulse</span>
        </Link>
        <section className="rounded-3xl border border-black/10 bg-white p-6 shadow-[0_30px_80px_-45px_rgba(0,0,0,0.25)] md:p-7">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
          <div className="mt-6">{children}</div>
          {footer ? <div className="mt-5 text-sm text-slate-600">{footer}</div> : null}
        </section>
      </div>
    </main>
  );
}
