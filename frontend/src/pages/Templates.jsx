import { useEffect, useMemo, useState } from 'react';
import { Copy, FileText, Mail, MessageSquare, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { useList } from '../lib/useData';
import { Badge, Button, ConfirmModal, EmptyState, Field, FullPageSpinner, Input, Modal, PageHeader, Select, Textarea } from '../components/ui';

const TYPES = {
  cold_message: {
    label: 'Cold outreach',
    types: [
      ['linkedin_referral', 'LinkedIn referral request', MessageSquare],
      ['linkedin_internal', 'Internal opening enquiry', MessageSquare],
      ['email_hr', 'Email to HR / recruiter', Mail],
      ['linkedin_hr', 'LinkedIn message to HR', MessageSquare],
    ],
  },
  application: {
    label: 'Application content',
    types: [
      ['role_fit', 'Why I fit this role', FileText],
      ['about_self', 'About me (3rd person)', FileText],
      ['cover_letter', 'Cover letter', FileText],
      ['follow_up', 'Follow up', Mail],
    ],
  },
};
const typeInfo = (cat, type) => TYPES[cat]?.types.find(([v]) => v === type);

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
const placeholders = (text) => [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))];
const fill = (text, values) => text.replace(PLACEHOLDER, (m, k) => values[k]?.trim() || m);
const pretty = (k) => k.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  } catch {
    toast.error('Could not access the clipboard');
  }
}

function TemplateEditor({ open, onClose, onSaved, template }) {
  const [form, setForm] = useState({ category: 'cold_message', template_type: 'linkedin_referral', title: '', content: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setForm(template ?? { category: 'cold_message', template_type: 'linkedin_referral', title: '', content: '' });
  }, [open, template]);

  const set = (k) => (e) => setForm((f) => {
    const next = { ...f, [k]: e.target.value };
    if (k === 'category') next.template_type = TYPES[next.category].types[0][0];
    return next;
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) return toast.error('Title and content are required');
    setSaving(true);
    try {
      const saved = template
        ? await api.put(`/templates/${template.id}`, { title: form.title, content: form.content })
        : await api.post('/templates', form);
      toast.success(template ? 'Template saved' : 'Template created');
      onSaved(saved);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const vars = placeholders(form.content);
  return (
    <Modal open={open} onClose={onClose} wide title={template ? 'Edit template' : 'New template'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button form="tpl-form" type="submit" loading={saving}>Save</Button></>}>
      <form id="tpl-form" onSubmit={submit} className="space-y-4">
        {!template && (
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Category">{(id) => <Select id={id} value={form.category} onChange={set('category')} options={Object.entries(TYPES).map(([k, v]) => [k, v.label])} />}</Field>
            <Field label="Type">{(id) => <Select id={id} value={form.template_type} onChange={set('template_type')} options={TYPES[form.category].types.map(([v, l]) => [v, l])} />}</Field>
          </div>
        )}
        <Field label="Title">{(id) => <Input id={id} value={form.title} onChange={set('title')} placeholder="e.g. Referral ask for startups" maxLength={120} />}</Field>
        <Field label="Content" hint="Use {{placeholders}} like {{company}} or {{role}} and fill them in when you use the template.">
          {(id) => <Textarea id={id} value={form.content} onChange={set('content')} rows={12} className="font-mono text-xs leading-relaxed" />}
        </Field>
        {vars.length > 0 && (
          <div className="flex flex-wrap gap-1.5">{vars.map((v) => <Badge key={v} className="bg-brand/15 text-brand font-mono">{`{{${v}}}`}</Badge>)}</div>
        )}
      </form>
    </Modal>
  );
}

function UseTemplate({ template, onClose }) {
  const vars = useMemo(() => (template ? placeholders(template.content) : []), [template]);
  const [values, setValues] = useState({});
  useEffect(() => {
    // Remember the user's own name etc. between templates
    if (template) setValues(JSON.parse(localStorage.getItem('tf:tpl-values') || '{}'));
  }, [template]);
  const update = (k, v) => setValues((prev) => {
    const next = { ...prev, [k]: v };
    localStorage.setItem('tf:tpl-values', JSON.stringify(next));
    return next;
  });
  if (!template) return null;
  const output = fill(template.content, values);
  const missing = vars.filter((v) => !values[v]?.trim());

  return (
    <Modal open onClose={onClose} wide title={template.title}
      footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button onClick={() => copy(output)}><Copy className="w-4 h-4" />Copy{missing.length ? ` (${missing.length} blank)` : ''}</Button></>}>
      {vars.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-3 mb-4">
          {vars.map((v) => <Field key={v} label={pretty(v)}>{(id) => <Input id={id} value={values[v] ?? ''} onChange={(e) => update(v, e.target.value)} />}</Field>)}
        </div>
      )}
      <div className="rounded-lg bg-surface-2 border p-4 text-sm whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">{output}</div>
    </Modal>
  );
}

export default function Templates() {
  const tpls = useList('/templates');
  const [editing, setEditing] = useState(null);
  const [using, setUsing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const confirmDelete = async () => {
    setBusy(true);
    try {
      await api.del(`/templates/${deleting.id}`);
      tpls.remove(deleting.id);
      toast.success('Template deleted');
      setDeleting(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (tpls.loading) return <FullPageSpinner />;

  return (
    <>
      <PageHeader title="Templates" subtitle="Reusable messages for outreach and applications."
        actions={<Button onClick={() => setEditing('new')}><Plus className="w-4 h-4" />New template</Button>} />

      {tpls.items.length === 0 && (
        <EmptyState icon={FileText} title="No templates yet" action={<Button onClick={() => setEditing('new')}><Plus className="w-4 h-4" />Create one</Button>}>
          Save the messages you send over and over.
        </EmptyState>
      )}

      {Object.entries(TYPES).map(([cat, { label }]) => {
        const items = tpls.items.filter((t) => t.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat} className="mb-8">
            <h2 className="text-sm font-semibold mb-3">{label} <span className="text-muted font-normal">· {items.length}</span></h2>
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
              {items.map((t) => {
                const [, typeLabel, Icon] = typeInfo(t.category, t.template_type) ?? [null, t.template_type, FileText];
                const vars = placeholders(t.content);
                return (
                  <div key={t.id} className="card p-4 flex flex-col">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-brand/10 grid place-items-center shrink-0"><Icon className="w-4 h-4 text-brand" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">{t.title}</div>
                        <div className="text-xs text-muted">{typeLabel}</div>
                      </div>
                    </div>
                    <p className="text-xs text-muted mt-3 line-clamp-4 whitespace-pre-line flex-1">{t.content}</p>
                    <div className="flex items-center gap-1 mt-4">
                      <Button size="sm" onClick={() => setUsing(t)}>
                        {vars.length ? <><Wand2 className="w-3.5 h-3.5" />Fill in</> : <><Copy className="w-3.5 h-3.5" />Use</>}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => copy(t.content)} aria-label="Copy raw template"><Copy className="w-3.5 h-3.5" /></Button>
                      <span className="flex-1" />
                      <Button size="icon" variant="ghost" onClick={() => setEditing(t)} aria-label="Edit"><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => setDeleting(t)} aria-label="Delete" className="hover:text-bad"><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <TemplateEditor open={editing !== null} template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={tpls.upsert} />
      <UseTemplate template={using} onClose={() => setUsing(null)} />
      <ConfirmModal open={!!deleting} title="Delete template?" message={`"${deleting?.title}" will be permanently removed.`}
        onConfirm={confirmDelete} onClose={() => setDeleting(null)} loading={busy} />
    </>
  );
}
