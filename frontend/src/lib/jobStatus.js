// Every application sits in exactly one pipeline stage, derived from its
// individual status fields. Moving a card on the board writes those fields back.

export const STAGES = [
  { id: 'not_applied', label: 'To apply', color: 'text-muted', dot: 'bg-muted', ring: 'border-muted/40' },
  { id: 'applied', label: 'Applied', color: 'text-info', dot: 'bg-info', ring: 'border-info/40' },
  { id: 'shortlisted', label: 'Shortlisted', color: 'text-violet', dot: 'bg-violet', ring: 'border-violet/40' },
  { id: 'interviewing', label: 'Interviewing', color: 'text-warn', dot: 'bg-warn', ring: 'border-warn/40' },
  { id: 'offer', label: 'Offer', color: 'text-ok', dot: 'bg-ok', ring: 'border-ok/40' },
  { id: 'rejected', label: 'Closed', color: 'text-bad', dot: 'bg-bad', ring: 'border-bad/40' },
];
export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s]));

export function getStage(job) {
  if (job.applied === 'no') return 'not_applied';
  if (job.selected === 'offer') return 'offer';
  if (job.selected === 'no' || job.interviews === 'not_selected' || job.shortlisted === 'no') return 'rejected';
  if (job.interviews === 'in_process' || job.interviews === 'done') return 'interviewing';
  if (job.shortlisted === 'yes') return 'shortlisted';
  return 'applied';
}

/** A more specific human label, e.g. which step a closed application ended at. */
export function getStatusLabel(job) {
  const stage = getStage(job);
  if (stage === 'rejected') {
    if (job.shortlisted === 'no') return 'Not shortlisted';
    if (job.interviews === 'not_selected') return 'No interview';
    return 'Not selected';
  }
  if (stage === 'interviewing' && job.interviews === 'done') return 'Awaiting result';
  if (stage === 'shortlisted') return 'Awaiting interview';
  return STAGE_BY_ID[stage].label;
}

/** Field values that put a job in the given stage. */
export function fieldsForStage(stage, job) {
  const base = { applied: 'yes', shortlisted: 'waiting', interviews: 'waiting', selected: 'waiting' };
  switch (stage) {
    case 'not_applied': return { ...base, applied: 'no' };
    case 'applied': return base;
    case 'shortlisted': return { ...base, shortlisted: 'yes' };
    case 'interviewing': return { ...base, shortlisted: 'yes', interviews: 'in_process' };
    case 'offer': return { ...base, shortlisted: 'yes', interviews: 'done', selected: 'offer' };
    case 'rejected': {
      const from = getStage(job);
      if (from === 'not_applied' || from === 'applied') return { ...base, shortlisted: 'no' };
      if (from === 'shortlisted') return { ...base, shortlisted: 'yes', interviews: 'not_selected' };
      return { ...base, shortlisted: 'yes', interviews: 'done', selected: 'no' };
    }
    default: return {};
  }
}

export const isActive = (job) => ['applied', 'shortlisted', 'interviewing'].includes(getStage(job));

export const OPTIONS = {
  applied: [['no', 'Not yet'], ['yes', 'Yes']],
  opening_type: [['public', 'Public'], ['internal', 'Internal']],
  referral: [['not_available', 'Not available'], ['yes', 'Yes'], ['no', 'No']],
  shortlisted: [['waiting', 'Waiting'], ['yes', 'Yes'], ['no', 'No']],
  interviews: [['waiting', 'Waiting'], ['in_process', 'In progress'], ['done', 'Done'], ['not_selected', 'Not selected']],
  selected: [['waiting', 'Waiting'], ['offer', 'Offer'], ['no', 'No']],
};
export const optionLabel = (field, value) => OPTIONS[field]?.find(([v]) => v === value)?.[1] ?? value;
