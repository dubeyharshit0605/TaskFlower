import { useState } from 'react';
import { format, formatDistanceToNowStrict, isFuture } from 'date-fns';
import { CalendarClock, ExternalLink, Pencil, Trash2, UserCheck } from 'lucide-react';
import { getStage, getStatusLabel, optionLabel, STAGE_BY_ID, STAGES } from '../lib/jobStatus';
import CompanyLogo from './CompanyLogo';
import { Badge, Button, cx } from './ui';

export function StatusBadge({ job }) {
  const s = STAGE_BY_ID[getStage(job)];
  return <Badge className={cx('bg-surface-2 border', s.ring, s.color)}><span className={cx('w-1.5 h-1.5 rounded-full', s.dot)} />{getStatusLabel(job)}</Badge>;
}

function InterviewChip({ job }) {
  if (!job.interview_at) return null;
  const d = new Date(job.interview_at);
  if (!isFuture(d)) return null;
  return (
    <Badge className="bg-warn/15 text-warn" title={format(d, 'PPpp')}>
      <CalendarClock className="w-3 h-3" />in {formatDistanceToNowStrict(d)}
    </Badge>
  );
}

function Actions({ job, onEdit, onDelete }) {
  return (
    <div className="flex">
      {job.job_url && (
        <a href={job.job_url} target="_blank" rel="noopener noreferrer" className="h-8 w-8 grid place-items-center rounded-lg text-muted hover:text-fg hover:bg-surface-2" aria-label="Open job posting">
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      )}
      <Button variant="ghost" size="icon" onClick={() => onEdit(job)} aria-label="Edit"><Pencil className="w-3.5 h-3.5" /></Button>
      <Button variant="ghost" size="icon" onClick={() => onDelete(job)} aria-label="Delete" className="hover:text-bad"><Trash2 className="w-3.5 h-3.5" /></Button>
    </div>
  );
}

/* ---------- Kanban board ---------- */

export function Board({ jobs, onMove, onEdit, onDelete }) {
  const [over, setOver] = useState(null);
  const [dragId, setDragId] = useState(null);

  return (
    <div className="flex gap-3 overflow-x-auto pb-4 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x">
      {STAGES.map((stage) => {
        const col = jobs.filter((j) => getStage(j) === stage.id);
        return (
          <div
            key={stage.id}
            onDragOver={(e) => { e.preventDefault(); setOver(stage.id); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const job = jobs.find((j) => j.id === e.dataTransfer.getData('text/plain'));
              if (job && getStage(job) !== stage.id) onMove(job, stage.id);
            }}
            className={cx('snap-start shrink-0 w-64 rounded-xl border bg-surface/50 flex flex-col transition-colors',
              over === stage.id && 'border-brand/60 bg-brand/5')}
          >
            <div className="flex items-center gap-2 px-3 py-3 text-sm font-medium">
              <span className={cx('w-2 h-2 rounded-full', stage.dot)} />{stage.label}
              <span className="ml-auto text-xs text-muted">{col.length}</span>
            </div>
            <div className="flex-1 px-2 pb-2 space-y-2 min-h-32">
              {col.map((job) => (
                <div
                  key={job.id}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData('text/plain', job.id); e.dataTransfer.effectAllowed = 'move'; setDragId(job.id); }}
                  onDragEnd={() => setDragId(null)}
                  className={cx('group card p-3 cursor-grab active:cursor-grabbing hover:border-muted/40 transition',
                    dragId === job.id && 'opacity-40')}
                >
                  <div className="flex items-start gap-2.5">
                    <CompanyLogo name={job.company} src={job.company_logo} size="sm" />
                    <div className="flex-1 min-w-0">
                      <button onClick={() => onEdit(job)} className="text-sm font-medium truncate block text-left hover:text-brand max-w-full">{job.company}</button>
                      <div className="text-xs text-muted truncate">{job.role}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-2.5">
                    {stage.id === 'rejected' || stage.id === 'interviewing' || stage.id === 'shortlisted' ? <StatusBadge job={job} /> : null}
                    {job.referral === 'yes' && <Badge className="bg-ok/15 text-ok"><UserCheck className="w-3 h-3" />Referral</Badge>}
                    <InterviewChip job={job} />
                  </div>
                  <div className="flex items-center justify-between mt-2 -mb-1">
                    <select
                      value={stage.id}
                      onChange={(e) => onMove(job, e.target.value)}
                      aria-label={`Move ${job.company} to stage`}
                      className="text-[11px] bg-transparent text-muted hover:text-fg rounded px-0 py-1 cursor-pointer focus:outline-none"
                    >
                      {STAGES.map((s) => <option key={s.id} value={s.id} className="bg-surface">{s.id === stage.id ? `Move…` : s.label}</option>)}
                    </select>
                    <div className="sm:opacity-0 group-hover:opacity-100 transition-opacity"><Actions job={job} onEdit={onEdit} onDelete={onDelete} /></div>
                  </div>
                </div>
              ))}
              {col.length === 0 && <div className="h-full min-h-24 grid place-items-center text-xs text-muted/60 border border-dashed rounded-lg">Drop here</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Grouped by company ---------- */

export function CompanyGrid({ jobs, onEdit, onDelete }) {
  const groups = Object.values(jobs.reduce((acc, j) => {
    const key = j.company.trim().toLowerCase();
    (acc[key] ??= { name: j.company, logo: null, jobs: [] }).jobs.push(j);
    acc[key].logo ||= j.company_logo;
    return acc;
  }, {})).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {groups.map((g) => (
        <div key={g.name} className="card p-4">
          <div className="flex items-center gap-3 mb-3">
            <CompanyLogo name={g.name} src={g.logo} />
            <div className="min-w-0">
              <div className="font-semibold truncate">{g.name}</div>
              <div className="text-xs text-muted">{g.jobs.length} {g.jobs.length === 1 ? 'role' : 'roles'}</div>
            </div>
          </div>
          <div className="space-y-1.5">
            {g.jobs.map((j) => (
              <div key={j.id} className="group flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate">{j.role}</div>
                  <div className="flex flex-wrap gap-1 mt-1"><StatusBadge job={j} /><InterviewChip job={j} /></div>
                </div>
                <div className="sm:opacity-0 group-hover:opacity-100 transition-opacity"><Actions job={j} onEdit={onEdit} onDelete={onDelete} /></div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Table ---------- */

const SORTS = {
  company: (a, b) => a.company.localeCompare(b.company),
  date: (a, b) => b.date.localeCompare(a.date),
  status: (a, b) => STAGES.findIndex((s) => s.id === getStage(a)) - STAGES.findIndex((s) => s.id === getStage(b)),
};

export function JobTable({ jobs, onEdit, onDelete }) {
  const [sort, setSort] = useState('date');
  const rows = [...jobs].sort(SORTS[sort]);
  const th = (key, label) => (
    <th className="text-left font-medium px-4 py-3">
      {key ? <button onClick={() => setSort(key)} className={cx('hover:text-fg', sort === key && 'text-fg')}>{label}{sort === key && ' ↓'}</button> : label}
    </th>
  );
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-xs text-muted border-b">
          <tr>{th('company', 'Company')}{th(null, 'Role')}{th('date', 'Added')}{th('status', 'Status')}{th(null, 'Opening')}{th(null, 'Referral')}{th(null, 'Interview')}<th /></tr>
        </thead>
        <tbody>
          {rows.map((j) => (
            <tr key={j.id} className="border-b last:border-0 hover:bg-surface-2/50">
              <td className="px-4 py-2.5"><div className="flex items-center gap-2"><CompanyLogo name={j.company} src={j.company_logo} size="sm" /><span className="font-medium">{j.company}</span></div></td>
              <td className="px-4 py-2.5">{j.role}</td>
              <td className="px-4 py-2.5 text-muted font-mono text-xs whitespace-nowrap">{j.date}</td>
              <td className="px-4 py-2.5"><StatusBadge job={j} /></td>
              <td className="px-4 py-2.5 text-muted">{optionLabel('opening_type', j.opening_type)}</td>
              <td className={cx('px-4 py-2.5', j.referral === 'yes' ? 'text-ok' : 'text-muted')}>{optionLabel('referral', j.referral)}</td>
              <td className="px-4 py-2.5 text-muted text-xs whitespace-nowrap">{j.interview_at ? format(new Date(j.interview_at), 'MMM d, HH:mm') : '-'}</td>
              <td className="px-2 py-1.5"><Actions job={j} onEdit={onEdit} onDelete={onDelete} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
