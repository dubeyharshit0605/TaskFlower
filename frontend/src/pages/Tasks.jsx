import { useMemo, useState } from 'react';
import { isPast, isToday, isTomorrow, parseISO } from 'date-fns';
import { CheckSquare, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { useList, useToggleTask } from '../lib/useData';
import TaskDialog from '../components/TaskDialog';
import TaskRow from '../components/TaskRow';
import { Button, ConfirmModal, EmptyState, FullPageSpinner, Input, PageHeader, Segmented } from '../components/ui';

const GROUPS = [
  ['overdue', 'Overdue', 'text-bad'],
  ['today', 'Today', 'text-brand'],
  ['tomorrow', 'Tomorrow', 'text-fg'],
  ['upcoming', 'Upcoming', 'text-fg'],
  ['earlier', 'Earlier (completed)', 'text-muted'],
];

function groupOf(task) {
  const d = parseISO(task.date);
  if (isToday(d)) return 'today';
  if (isTomorrow(d)) return 'tomorrow';
  if (isPast(d)) return task.completed ? 'earlier' : 'overdue';
  return 'upcoming';
}

export default function Tasks() {
  const tasks = useList('/tasks');
  const { items: jobs } = useList('/jobs');
  const toggle = useToggleTask(tasks);
  const [filter, setFilter] = useState('active');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState(null);
  const [editing, setEditing] = useState(null); // null | 'new' | task
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const jobsById = useMemo(() => Object.fromEntries(jobs.map((j) => [j.id, j])), [jobs]);
  const allTags = useMemo(() => [...new Set(tasks.items.flatMap((t) => t.tags))].sort(), [tasks.items]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = Object.fromEntries(GROUPS.map(([k]) => [k, []]));
    const sorted = [...tasks.items].sort((a, b) => a.date.localeCompare(b.date));
    for (const t of sorted) {
      if (filter === 'active' && t.completed) continue;
      if (filter === 'done' && !t.completed) continue;
      if (tag && !t.tags.includes(tag)) continue;
      if (q && !`${t.title} ${t.description ?? ''}`.toLowerCase().includes(q)) continue;
      out[groupOf(t)].push(t);
    }
    out.earlier.reverse(); // most recent first
    return out;
  }, [tasks.items, filter, query, tag]);

  const total = Object.values(grouped).reduce((a, g) => a + g.length, 0);

  const confirmDelete = async () => {
    setBusy(true);
    try {
      await api.del(`/tasks/${deleting.id}`);
      tasks.remove(deleting.id);
      toast.success('Task deleted');
      setDeleting(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (tasks.loading) return <FullPageSpinner />;

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle="Everything you need to do to land the job."
        actions={<Button onClick={() => setEditing('new')}><Plus className="w-4 h-4" />New task</Button>}
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tasks" className="pl-9" />
        </div>
        <Segmented value={filter} onChange={setFilter} options={[
          { value: 'active', label: 'To do' }, { value: 'done', label: 'Done' }, { value: 'all', label: 'All' },
        ]} />
      </div>
      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-6">
          {allTags.map((t) => (
            <button key={t} onClick={() => setTag(tag === t ? null : t)}
              className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${tag === t ? 'bg-brand/15 border-brand/40 text-brand' : 'text-muted hover:text-fg'}`}>
              #{t}
            </button>
          ))}
        </div>
      )}

      {total === 0 ? (
        <EmptyState icon={CheckSquare} title={tasks.items.length ? 'Nothing matches' : 'No tasks yet'}
          action={!tasks.items.length && <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4" />Add your first task</Button>}>
          {tasks.items.length ? 'Try a different filter or search.' : 'Add prep work, follow-ups, or anything else on your list.'}
        </EmptyState>
      ) : (
        <div className="space-y-8">
          {GROUPS.map(([key, label, color]) => grouped[key].length > 0 && (
            <section key={key}>
              <h2 className={`text-sm font-semibold mb-2 ${color}`}>{label} <span className="text-muted font-normal">· {grouped[key].length}</span></h2>
              <div className="space-y-2">
                {grouped[key].map((t) => (
                  <TaskRow key={t.id} task={t} job={jobsById[t.job_id]} onToggle={toggle} onEdit={setEditing} onDelete={setDeleting} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <TaskDialog
        open={editing !== null}
        task={editing === 'new' ? null : editing}
        jobs={jobs}
        onClose={() => setEditing(null)}
        onSaved={tasks.upsert}
      />
      <ConfirmModal
        open={!!deleting}
        title="Delete task?"
        message={`"${deleting?.title}" will be permanently removed.`}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
        loading={busy}
      />
    </>
  );
}
