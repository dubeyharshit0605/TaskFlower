import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Field, Input, Modal, Select, Textarea } from './ui';

const empty = () => ({ title: '', description: '', priority: 'medium', tags: [], date: format(new Date(), 'yyyy-MM-dd'), job_id: '' });

export default function TaskDialog({ open, onClose, onSaved, task, jobs = [], defaults }) {
  const [form, setForm] = useState(empty);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(task ? { ...task, description: task.description ?? '', job_id: task.job_id ?? '' } : { ...empty(), ...defaults });
    setTagInput('');
  }, [open, task, defaults]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const addTag = () => {
    const t = tagInput.trim().replace(/,$/, '');
    if (t && !form.tags.includes(t)) setForm((f) => ({ ...f, tags: [...f.tags, t] }));
    setTagInput('');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error('Give the task a title');
    setSaving(true);
    try {
      const pending = tagInput.trim() && !form.tags.includes(tagInput.trim()) ? [tagInput.trim()] : [];
      const body = {
        title: form.title, description: form.description, priority: form.priority,
        tags: [...form.tags, ...pending], date: form.date, job_id: form.job_id || null,
      };
      const saved = task ? await api.put(`/tasks/${task.id}`, body) : await api.post('/tasks', body);
      toast.success(task ? 'Task updated' : 'Task added');
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : 'New task'}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button form="task-form" type="submit" loading={saving}>{task ? 'Save' : 'Add task'}</Button>
      </>}
    >
      <form id="task-form" onSubmit={submit} className="space-y-4">
        <Field label="Title">{(id) => <Input id={id} value={form.title} onChange={set('title')} placeholder="e.g. Practice system design" maxLength={200} />}</Field>
        <Field label="Notes">{(id) => <Textarea id={id} value={form.description} onChange={set('description')} placeholder="Optional details" rows={3} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due date">{(id) => <Input id={id} type="date" value={form.date} onChange={set('date')} required />}</Field>
          <Field label="Priority">{(id) => <Select id={id} value={form.priority} onChange={set('priority')} options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} />}</Field>
        </div>
        {jobs.length > 0 && (
          <Field label="Related application">
            {(id) => <Select id={id} value={form.job_id} onChange={set('job_id')} options={[['', 'None'], ...jobs.map((j) => [j.id, `${j.company} - ${j.role}`])]} />}
          </Field>
        )}
        <Field label="Tags" hint="Press Enter or comma to add">
          {(id) => (
            <div className="field flex flex-wrap gap-1.5 items-center min-h-10 py-1.5">
              {form.tags.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 text-xs">
                  {t}
                  <button type="button" onClick={() => setForm((f) => ({ ...f, tags: f.tags.filter((x) => x !== t) }))} aria-label={`Remove ${t}`}>
                    <X className="w-3 h-3 text-muted hover:text-fg" />
                  </button>
                </span>
              ))}
              <input
                id={id}
                className="flex-1 min-w-20 bg-transparent outline-none text-sm"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); }
                  if (e.key === 'Backspace' && !tagInput && form.tags.length) setForm((f) => ({ ...f, tags: f.tags.slice(0, -1) }));
                }}
                placeholder={form.tags.length ? '' : 'dsa, prep, networking'}
              />
            </div>
          )}
        </Field>
      </form>
    </Modal>
  );
}
