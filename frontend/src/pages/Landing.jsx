import { Link } from 'react-router-dom';
import { Bell, Briefcase, CheckSquare, Columns3, FileText, Search } from 'lucide-react';
import { Logo } from '../components/ui';
import { useAuth } from '../lib/auth';
import { STAGES } from '../lib/jobStatus';

const FEATURES = [
  { icon: Columns3, title: 'Pipeline board', body: 'Drag applications from "To apply" through to "Offer". Every stage change is saved instantly.' },
  { icon: CheckSquare, title: 'Daily tasks', body: 'Prep, follow-ups and practice, grouped into overdue, today, tomorrow and upcoming.' },
  { icon: Bell, title: 'Interview reminders', body: 'Add an interview time and get an email the day before, sent by a background worker.' },
  { icon: Search, title: 'Company lookup', body: 'Find a company\'s logo and website as you add it. Lookups are cached so repeats are instant.' },
  { icon: FileText, title: 'Outreach templates', body: 'Referral asks, HR emails and follow-ups with {{placeholders}} you fill in, then copy.' },
  { icon: Briefcase, title: 'Export', body: 'Download your applications as a PDF report or CSV whenever you need them.' },
];

const DEMO = [
  ['not_applied', ['Linear', 'Figma']],
  ['applied', ['Stripe', 'Vercel', 'Notion']],
  ['interviewing', ['Datadog']],
  ['offer', ['Cloudflare']],
];

export default function Landing() {
  const { user } = useAuth();
  const cta = user ? '/dashboard' : '/login?mode=register';
  return (
    <div className="min-h-screen overflow-hidden">
      <header className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          {user ? (
            <Link to="/dashboard" className="px-4 py-2 rounded-lg bg-brand text-bg font-semibold">Open app</Link>
          ) : (<>
            <Link to="/login" className="px-4 py-2 text-muted hover:text-fg">Log in</Link>
            <Link to="/login?mode=register" className="px-4 py-2 rounded-lg bg-brand text-bg font-semibold hover:bg-brand-strong">Sign up</Link>
          </>)}
        </nav>
      </header>

      <section className="relative max-w-6xl mx-auto px-6 pt-16 pb-20 text-center">
        <div className="absolute left-1/2 top-0 -translate-x-1/2 w-[40rem] h-[40rem] rounded-full bg-brand/10 blur-3xl -z-10" />
        <p className="inline-block text-xs font-medium text-brand bg-brand/10 rounded-full px-3 py-1 mb-6">Your job hunt, organised</p>
        <h1 className="text-4xl sm:text-6xl font-bold tracking-tight max-w-3xl mx-auto leading-[1.05]">
          Stop tracking applications in a <span className="text-brand">spreadsheet</span>.
        </h1>
        <p className="text-muted text-lg mt-6 max-w-xl mx-auto">
          TaskFlower keeps every application, interview and to-do in one place, so you always know what to do next.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to={cta} className="px-6 py-3 rounded-lg bg-brand text-bg font-semibold hover:bg-brand-strong">Get started free</Link>
        </div>

        <div className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-3 text-left max-w-4xl mx-auto" aria-hidden>
          {DEMO.map(([stageId, cos]) => {
            const s = STAGES.find((x) => x.id === stageId);
            return (
              <div key={stageId} className="card p-3 bg-surface/70">
                <div className="flex items-center gap-2 text-xs font-medium mb-3">
                  <span className={`w-2 h-2 rounded-full ${s.dot}`} />{s.label}
                  <span className="text-muted ml-auto">{cos.length}</span>
                </div>
                <div className="space-y-2">
                  {cos.map((c) => (
                    <div key={c} className="rounded-lg bg-surface-2 border px-3 py-2.5">
                      <div className="text-sm font-medium">{c}</div>
                      <div className="text-xs text-muted">Software Engineer</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 pb-24">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="card p-5">
              <Icon className="w-5 h-5 text-brand mb-3" />
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-muted mt-1">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t py-6 text-center text-xs text-muted">TaskFlower</footer>
    </div>
  );
}
