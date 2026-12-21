import { Router } from 'express';
import { col, out } from '../db.js';
import { ah, HttpError, newId, now, oneOf } from '../lib/ids.js';

const router = Router();

export const TEMPLATE_TYPES = {
  cold_message: ['linkedin_referral', 'linkedin_internal', 'email_hr', 'linkedin_hr'],
  application: ['role_fit', 'about_self', 'cover_letter', 'follow_up'],
};
const CATEGORIES = Object.keys(TEMPLATE_TYPES);

const DEFAULT_TEMPLATES = [
  {
    category: 'cold_message', template_type: 'linkedin_referral', title: 'Referral request',
    content: `Hi {{contact}},

I came across the {{role}} opening at {{company}} and I'm really excited about it. I have experience in {{skills}} that lines up well with the role.

Would you be open to referring me? I'm happy to share my resume and anything else that would help.

Thanks so much,
{{my_name}}`,
  },
  {
    category: 'cold_message', template_type: 'email_hr', title: 'Intro email to recruiter',
    content: `Subject: {{role}} application - {{my_name}}

Hi {{contact}},

I recently applied for the {{role}} position at {{company}} and wanted to briefly introduce myself. I bring {{skills}}, and I'd love the chance to contribute to the team.

My resume is attached. Would you have 15 minutes this week for a quick chat?

Best regards,
{{my_name}}`,
  },
  {
    category: 'application', template_type: 'follow_up', title: 'Post-interview follow up',
    content: `Hi {{contact}},

Thank you for taking the time to speak with me about the {{role}} role at {{company}}. I enjoyed learning more about the team and I'm even more excited about the opportunity.

Please let me know if there's anything else I can provide.

Best,
{{my_name}}`,
  },
];

export async function seedDefaultTemplates(userId) {
  const ts = now();
  await col('templates').insertMany(DEFAULT_TEMPLATES.map((t) => ({
    _id: newId('tpl'), user_id: userId, ...t, created_at: ts, updated_at: ts,
  })));
}

router.get('/', ah(async (req, res) => {
  const filter = { user_id: req.userId };
  if (req.query.category) filter.category = String(req.query.category);
  const rows = await col('templates').find(filter).sort({ updated_at: -1 }).toArray();
  res.json(rows.map(out));
}));

router.get('/:id', ah(async (req, res) => {
  const t = await col('templates').findOne({ _id: req.params.id, user_id: req.userId });
  if (!t) throw new HttpError(404, 'Template not found');
  res.json(out(t));
}));

router.post('/', ah(async (req, res) => {
  const { category, template_type, title, content } = req.body ?? {};
  if (!category || !template_type || !title?.trim() || !content?.trim()) {
    throw new HttpError(400, 'category, template_type, title and content are required');
  }
  oneOf('category', category, CATEGORIES);
  oneOf('template_type', template_type, TEMPLATE_TYPES[category]);

  const ts = now();
  const doc = { _id: newId('tpl'), user_id: req.userId, category, template_type, title: title.trim(), content, created_at: ts, updated_at: ts };
  await col('templates').insertOne(doc);
  res.status(201).json(out(doc));
}));

router.put('/:id', ah(async (req, res) => {
  const { title, content } = req.body ?? {};
  if (title !== undefined && !String(title).trim()) throw new HttpError(400, 'Title cannot be empty');
  if (content !== undefined && !String(content).trim()) throw new HttpError(400, 'Content cannot be empty');

  const set = { updated_at: now() };
  if (title !== undefined) set.title = String(title).trim();
  if (content !== undefined) set.content = String(content);
  const t = await col('templates').findOneAndUpdate(
    { _id: req.params.id, user_id: req.userId }, { $set: set }, { returnDocument: 'after' },
  );
  if (!t) throw new HttpError(404, 'Template not found');
  res.json(out(t));
}));

router.delete('/:id', ah(async (req, res) => {
  const r = await col('templates').deleteOne({ _id: req.params.id, user_id: req.userId });
  if (!r.deletedCount) throw new HttpError(404, 'Template not found');
  res.json({ message: 'Template deleted' });
}));

export default router;
