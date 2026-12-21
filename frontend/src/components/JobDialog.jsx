import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Check, Search } from 'lucide-react';
import { api } from '../lib/api';
import { OPTIONS } from '../lib/jobStatus';
import { Button, Field, Input, Modal, Select, Textarea, cx } from './ui';
import CompanyLogo from './CompanyLogo';

const empty = () => ({
  company: '', role: '', date: format(new Date(), 'yyyy-MM-dd'),
  applied: 'no', opening_type: 'public', referral: 'not_available',
  shortlisted: 'waiting', interviews: 'waiting', selected: 'waiting',
  company_logo: null, company_domain: null, job_url: '', notes: '', interview_at: '',
});

// <input type="datetime-local"> wants local time without a zone
const toLocalInput = (iso) => (iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : '');

export default function JobDialog({ open, onClose, onSaved, job }) {
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState([]);

  useEffect(() => {
    if (!open) return;
    setForm(job ? { ...empty(), ...job, job_url: job.job_url ?? '', notes: job.notes ?? '', interview_at: toLocalInput(job.interview_at) } : empty());
    setMatches([]);
  }, [open, job]);

  const set = (k) => (e) => {
    const value = e.target.value;
    setForm((f) => {
      const next = { ...f, [k]: value };
      // Mirror the backend's pipeline rules so the form never shows impossible combos
      if (next.applied === 'no') Object.assign(next, { shortlisted: 'waiting', interviews: 'waiting', selected: 'waiting' });
      if (next.shortlisted !== 'yes') Object.assign(next, { interviews: 'waiting', selected: 'waiting' });
      if (next.interviews !== 'done') next.selected = 'waiting';
      // A new name invalidates a previously chosen logo
      if (k === 'company') Object.assign(next, { company_logo: null, company_domain: null });
      return next;
    });
  };

  const findCompany = async () => {
    if (form.company.trim().length < 2) return toast.error('Type at least 2 characters of the company name');
    setSearching(true);
    try {
      setMatches(await api.post('/companies/search', { company_name: form.company }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSearching(false);
    }
  };

  const pick = (c) => {
    setForm((f) => ({ ...f, company: c.name, company_logo: c.logo_url, company_domain: c.domain }));
    setMatches([]);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.company.trim() || !form.role.trim()) return toast.error('Company and role are required');
    setSaving(true);
    try {
      const body = { ...form, interview_at: form.interview_at ? new Date(form.interview_at).toISOString() : null };
      for (const k of ['id', 'user_id', 'created_at', 'updated_at', 'reminder_sent']) delete body[k];
      const saved = job ? await api.put(`/jobs/${job.id}`, body) : await api.post('/jobs', body);
      toast.success(job ? 'Application updated' : 'Application added');
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const sel = (k, label, disabled) => (
    <Field label={label}>{(id) => <Select id={id} value={form[k]} onChange={set(k)} options={OPTIONS[k]} disabled={disabled} className={disabled ? 'opacity-40' : ''} />}</Field>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={job ? 'Edit application' : 'New application'}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button form="job-form" type="submit" loading={saving}>{job ? 'Save' : 'Add application'}</Button>
      </>}
    >
      <form id="job-form" onSubmit={submit} className="space-y-4">
        <Field label="Company">
          {(id) => (
            <div className="relative">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  {form.company_logo && <span className="absolute left-2 top-1/2 -translate-y-1/2"><CompanyLogo name={form.company} src={form.company_logo} size="sm" /></span>}
                  <Input id={id} value={form.company} onChange={set('company')} placeholder="e.g. Stripe" className={form.company_logo ? 'pl-10' : ''} maxLength={100} />
                </div>
                <Button type="button" variant="secondary" onClick={findCompany} loading={searching} title="Find logo and website">
                  {!searching && <Search className="w-4 h-4" />}<span className="hidden sm:inline">Find</span>
                </Button>
              </div>
              {matches.length > 0 && (
                <div className="absolute z-10 mt-1 w-full card p-1 shadow-xl animate-pop">
                  {matches.map((c) => (
                    <button type="button" key={c.domain} onClick={() => pick(c)}
                      className="w-full flex items-center gap-3 px-2 py-2 rounded-md hover:bg-surface-2 text-left">
                      <CompanyLogo name={c.name} src={c.logo_url} size="sm" />
                      <span className="text-sm flex-1">{c.name}</span>
                      <span className="text-xs text-muted font-mono">{c.domain}</span>
                      {form.company_domain === c.domain && <Check className="w-4 h-4 text-ok" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </Field>

        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Role">{(id) => <Input id={id} value={form.role} onChange={set('role')} placeholder="e.g. Backend Engineer" maxLength={120} />}</Field>
          <Field label="Date added">{(id) => <Input id={id} type="date" value={form.date} onChange={set('date')} required />}</Field>
        </div>

        <div className="rounded-lg border p-3 space-y-3">
          <p className="text-xs font-medium text-muted uppercase tracking-wide">Progress</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {sel('applied', 'Applied')}
            {sel('opening_type', 'Opening')}
            {sel('referral', 'Referral')}
            {sel('shortlisted', 'Shortlisted', form.applied !== 'yes')}
            {sel('interviews', 'Interviews', form.shortlisted !== 'yes')}
            {sel('selected', 'Result', form.interviews !== 'done')}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Interview date & time" hint="You'll get an email reminder 24h before">
            {(id) => <Input id={id} type="datetime-local" value={form.interview_at} onChange={set('interview_at')} />}
          </Field>
          <Field label="Job posting URL">{(id) => <Input id={id} type="url" value={form.job_url} onChange={set('job_url')} placeholder="https://..." />}</Field>
        </div>
        <Field label="Notes">{(id) => <Textarea id={id} value={form.notes} onChange={set('notes')} rows={3} placeholder="Recruiter name, salary range, anything worth remembering" className={cx('min-h-20')} />}</Field>
      </form>
    </Modal>
  );
}
