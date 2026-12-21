import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isFuture, isPast, isToday, parseISO } from 'date-fns';
import { ArrowRight, CalendarClock, CheckSquare, Plus } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useList, useToggleTask } from '../lib/useData';
import { getStage, isActive, STAGES } from '../lib/jobStatus';
import TaskDialog from '../components/TaskDialog';
import TaskRow from '../components/TaskRow';
import CompanyLogo from '../components/CompanyLogo';
import { Button, EmptyState, FullPageSpinner, cx } from '../components/ui';

function Stat({ label, value, sub, accent }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="text-xs text-muted">{label}</div>
      <div className={cx('text-3xl font-bold mt-1 tabular-nums', accent)}>{value}</div>
      {sub && <div className="text-xs text-muted mt-1">{sub}</div>}
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Dashboard() {
  const { user } = useAuth();
  const tasks = useList('/tasks');
  const jobs = useList('/jobs');
  const toggle = useToggleTask(tasks);
  const [adding, setAdding] = useState(false);

  const jobsById = useMemo(() => Object.fromEntries(jobs.items.map((j) => [j.id, j])), [jobs.items]);

  const { focus, doneToday, overdueCount } = useMemo(() => {
    const today = tasks.items.filter((t) => isToday(parseISO(t.date)));
    const overdue = tasks.items.filter((t) => !t.completed && isPast(parseISO(t.date)) && !isToday(parseISO(t.date)));
    return {
      focus: [...overdue, ...today.filter((t) => !t.completed)].sort((a, b) => a.date.localeCompare(b.date)),
      doneToday: today.filter((t) => t.completed).length,
      overdueCount: overdue.length,
    };
  }, [tasks.items]);

  const interviews = useMemo(() => jobs.items
    .filter((j) => j.interview_at && isFuture(new Date(j.interview_at)))
    .sort((a, b) => a.interview_at.localeCompare(b.interview_at))
    .slice(0, 5), [jobs.items]);

  const pipeline = useMemo(() => STAGES.map((s) => ({ ...s, n: jobs.items.filter((j) => getStage(j) === s.id).length })), [jobs.items]);
  const applied = jobs.items.filter((j) => j.applied === 'yes').length;
  const responded = jobs.items.filter((j) => j.shortlisted !== 'waiting').length;

  if (tasks.loading || jobs.loading) return <FullPageSpinner />;

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{greeting()}, {user.name.split(' ')[0]}</h1>
        <p className="text-sm text-muted mt-1">{format(new Date(), 'EEEE, MMMM d')}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Stat label="Tasks for today" value={focus.length} sub={`${doneToday} done${overdueCount ? ` · ${overdueCount} overdue` : ''}`} accent={overdueCount ? 'text-bad' : ''} />
        <Stat label="Active applications" value={jobs.items.filter(isActive).length} sub="Applied, shortlisted or interviewing" accent="text-violet" />
        <Stat label="Upcoming interviews" value={interviews.length} sub={interviews[0] ? `Next: ${interviews[0].company}` : 'None scheduled'} accent="text-warn" />
        <Stat label="Response rate" value={applied ? `${Math.round((responded / applied) * 100)}%` : '-'} sub={`${responded} of ${applied} applied heard back`} accent="text-ok" />
      </div>

      <div className="card p-4 sm:p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">Pipeline</h2>
          <Link to="/applications" className="text-xs text-muted hover:text-fg inline-flex items-center gap-1">Open board <ArrowRight className="w-3 h-3" /></Link>
        </div>
        {jobs.items.length === 0 ? (
          <p className="text-sm text-muted">No applications yet. <Link to="/applications" className="text-brand hover:underline">Add one</Link> to see your pipeline.</p>
        ) : (<>
          <div className="flex h-2.5 rounded-full overflow-hidden bg-surface-2 gap-0.5">
            {pipeline.filter((s) => s.n).map((s) => (
              <div key={s.id} className={s.dot} style={{ width: `${(s.n / jobs.items.length) * 100}%` }} title={`${s.label}: ${s.n}`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3">
            {pipeline.map((s) => (
              <span key={s.id} className="text-xs text-muted inline-flex items-center gap-1.5">
                <span className={cx('w-2 h-2 rounded-full', s.dot)} />{s.label} <span className="text-fg tabular-nums">{s.n}</span>
              </span>
            ))}
          </div>
        </>)}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Today's focus</h2>
            <Button size="sm" onClick={() => setAdding(true)}><Plus className="w-3.5 h-3.5" />Add task</Button>
          </div>
          {focus.length === 0 ? (
            <EmptyState icon={CheckSquare} title={doneToday ? 'All done for today' : 'Nothing due today'}>
              {doneToday ? 'Nice work. ' : ''}<Link to="/tasks" className="text-brand hover:underline">See all tasks</Link>
            </EmptyState>
          ) : (
            <div className="space-y-2">
              {focus.map((t) => <TaskRow key={t.id} task={t} job={jobsById[t.job_id]} onToggle={toggle} showDate={!isToday(parseISO(t.date))} />)}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-sm font-semibold mb-3">Upcoming interviews</h2>
          {interviews.length === 0 ? (
            <div className="card p-5 text-sm text-muted">
              <CalendarClock className="w-5 h-5 mb-2 text-muted/60" />
              Add an interview time to an application and it shows up here. You also get an email reminder the day before.
            </div>
          ) : (
            <div className="card divide-y divide-line">
              {interviews.map((j) => (
                <div key={j.id} className="flex items-center gap-3 p-3">
                  <CompanyLogo name={j.company} src={j.company_logo} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{j.company}</div>
                    <div className="text-xs text-muted truncate">{j.role}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-medium text-warn">{format(new Date(j.interview_at), 'MMM d')}</div>
                    <div className="text-xs text-muted">{format(new Date(j.interview_at), 'HH:mm')}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <TaskDialog open={adding} onClose={() => setAdding(false)} onSaved={tasks.upsert} jobs={jobs.items} />
    </>
  );
}
