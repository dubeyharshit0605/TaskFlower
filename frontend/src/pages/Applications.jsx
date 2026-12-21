import { useMemo, useState } from 'react';
import { Briefcase, Building2, Columns3, Download, FileDown, Plus, Search, Table2, X, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { useList } from '../lib/useData';
import { fieldsForStage, getStage, STAGES, STAGE_BY_ID } from '../lib/jobStatus';
import { exportCsv, exportPdf } from '../lib/export';
import JobDialog from '../components/JobDialog';
import { Board, CompanyGrid, JobTable } from '../components/JobViews';
import { Button, ConfirmModal, EmptyState, FullPageSpinner, Input, PageHeader, Segmented, cx } from '../components/ui';

const VIEW_KEY = 'tf:applications-view';
const REMINDER_KEY = 'tf:to-apply-dismissed-at';

export default function Applications() {
  const jobs = useList('/jobs');
  const [view, setViewState] = useState(() => localStorage.getItem(VIEW_KEY) || 'board');
  const [stageFilter, setStageFilter] = useState('all');
  const [referralOnly, setReferralOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Reminder reappears once more "to apply" jobs exist than when it was dismissed
  const [dismissedAt, setDismissedAt] = useState(() => Number(localStorage.getItem(REMINDER_KEY) || 0));

  const setView = (v) => { setViewState(v); localStorage.setItem(VIEW_KEY, v); };

  const counts = useMemo(() => {
    const c = Object.fromEntries(STAGES.map((s) => [s.id, 0]));
    for (const j of jobs.items) c[getStage(j)]++;
    return c;
  }, [jobs.items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.items.filter((j) =>
      (stageFilter === 'all' || view === 'board' || getStage(j) === stageFilter)
      && (!referralOnly || j.referral === 'yes')
      && (!q || `${j.company} ${j.role} ${j.notes ?? ''}`.toLowerCase().includes(q)));
  }, [jobs.items, stageFilter, referralOnly, query, view]);

  const move = async (job, stage) => {
    const patch = fieldsForStage(stage, job);
    jobs.upsert({ ...job, ...patch });
    try {
      jobs.upsert(await api.put(`/jobs/${job.id}`, patch));
      toast.success(`${job.company} moved to ${STAGE_BY_ID[stage].label}`);
    } catch (err) {
      jobs.upsert(job);
      toast.error(err.message);
    }
  };

  const confirmDelete = async () => {
    setBusy(true);
    try {
      await api.del(`/jobs/${deleting.id}`);
      jobs.remove(deleting.id);
      toast.success('Application deleted');
      setDeleting(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const doExport = async (kind) => {
    if (!filtered.length) return toast.error('Nothing to export');
    setExporting(true);
    try {
      if (kind === 'pdf') await exportPdf(filtered);
      else exportCsv(filtered);
    } catch (err) {
      toast.error(`Export failed: ${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  if (jobs.loading) return <FullPageSpinner />;

  const toApply = counts.not_applied;
  const showReminder = toApply > 0 && toApply > dismissedAt;

  return (
    <>
      <PageHeader
        title="Applications"
        subtitle={`${jobs.items.length} total · ${counts.applied + counts.shortlisted + counts.interviewing} in progress · ${counts.offer} offers`}
        actions={<>
          <Button variant="secondary" onClick={() => doExport('csv')} disabled={exporting}><Download className="w-4 h-4" />CSV</Button>
          <Button variant="secondary" onClick={() => doExport('pdf')} loading={exporting}>{!exporting && <FileDown className="w-4 h-4" />}PDF</Button>
          <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4" />New application</Button>
        </>}
      />

      {showReminder && (
        <div className="mb-6 rounded-xl border border-warn/30 bg-warn/5 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-warn shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <p className="font-medium text-warn">{toApply} {toApply === 1 ? 'application is' : 'applications are'} waiting for you to apply</p>
            <p className="text-muted mt-0.5">Openings fill up fast. Knock one out today.</p>
          </div>
          {view !== 'board' && <Button size="sm" variant="secondary" onClick={() => setStageFilter('not_applied')}>Show them</Button>}
          <Button size="icon" variant="ghost" aria-label="Dismiss" onClick={() => { setDismissedAt(toApply); localStorage.setItem(REMINDER_KEY, String(toApply)); }}>
            <X className="w-4 h-4" />
          </Button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search company, role or notes" className="pl-9" />
        </div>
        <div className="flex gap-2 items-center">
          <button onClick={() => setReferralOnly(!referralOnly)}
            className={cx('h-9 px-3 rounded-lg border text-xs font-medium transition-colors', referralOnly ? 'bg-ok/15 border-ok/40 text-ok' : 'text-muted hover:text-fg')}>
            With referral
          </button>
          <Segmented value={view} onChange={setView} options={[
            { value: 'board', label: 'Board', icon: Columns3 },
            { value: 'companies', label: 'Companies', icon: Building2 },
            { value: 'table', label: 'Table', icon: Table2 },
          ]} />
        </div>
      </div>

      {view !== 'board' && (
        <div className="flex flex-wrap gap-1.5 mb-5">
          {[{ id: 'all', label: 'All', dot: 'bg-fg' }, ...STAGES].map((s) => (
            <button key={s.id} onClick={() => setStageFilter(s.id)}
              className={cx('inline-flex items-center gap-1.5 text-xs rounded-full px-3 py-1.5 border transition-colors',
                stageFilter === s.id ? 'bg-surface-2 border-muted/40 text-fg' : 'text-muted hover:text-fg')}>
              <span className={cx('w-1.5 h-1.5 rounded-full', s.dot)} />{s.label}
              <span className="text-muted">{s.id === 'all' ? jobs.items.length : counts[s.id]}</span>
            </button>
          ))}
        </div>
      )}

      {jobs.items.length === 0 ? (
        <EmptyState icon={Briefcase} title="No applications yet"
          action={<Button onClick={() => setEditing('new')}><Plus className="w-4 h-4" />Add your first application</Button>}>
          Add companies you've applied to, or ones you plan to apply to.
        </EmptyState>
      ) : view === 'board' ? (
        <Board jobs={filtered} onMove={move} onEdit={setEditing} onDelete={setDeleting} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="Nothing matches">Try a different filter or search.</EmptyState>
      ) : view === 'companies' ? (
        <CompanyGrid jobs={filtered} onEdit={setEditing} onDelete={setDeleting} />
      ) : (
        <JobTable jobs={filtered} onEdit={setEditing} onDelete={setDeleting} />
      )}

      <JobDialog open={editing !== null} job={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={jobs.upsert} />
      <ConfirmModal
        open={!!deleting}
        title="Delete application?"
        message={`${deleting?.company} - ${deleting?.role} will be permanently removed. Linked tasks are kept.`}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
        loading={busy}
      />
    </>
  );
}
