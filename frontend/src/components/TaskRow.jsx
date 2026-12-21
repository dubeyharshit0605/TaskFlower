import { format, isPast, isToday, parseISO } from 'date-fns';
import { Briefcase, Pencil, Trash2 } from 'lucide-react';
import { Badge, Button, cx } from './ui';

const PRIORITY = {
  high: 'bg-bad/15 text-bad',
  medium: 'bg-warn/15 text-warn',
  low: 'bg-info/15 text-info',
};

export default function TaskRow({ task, job, onToggle, onEdit, onDelete, showDate = true }) {
  const d = parseISO(task.date);
  const overdue = !task.completed && isPast(d) && !isToday(d);
  return (
    <div className={cx('group card px-4 py-3 flex items-start gap-3 transition-colors hover:border-muted/30', task.completed && 'opacity-60')}>
      <input
        type="checkbox"
        checked={task.completed}
        onChange={() => onToggle(task)}
        className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
        aria-label={task.completed ? 'Mark as not done' : 'Mark as done'}
      />
      <div className="flex-1 min-w-0">
        <div className={cx('text-sm font-medium break-words', task.completed && 'line-through')}>{task.title}</div>
        {task.description && <div className="text-xs text-muted mt-0.5 break-words whitespace-pre-line">{task.description}</div>}
        <div className="flex flex-wrap items-center gap-1.5 mt-2">
          <Badge className={PRIORITY[task.priority]}>{task.priority}</Badge>
          {showDate && <Badge className={overdue ? 'bg-bad/15 text-bad' : 'bg-surface-2 text-muted'}>{format(d, 'EEE, MMM d')}</Badge>}
          {job && <Badge className="bg-violet/15 text-violet"><Briefcase className="w-3 h-3" />{job.company}</Badge>}
          {task.tags.map((t) => <Badge key={t} className="bg-surface-2 text-muted">#{t}</Badge>)}
        </div>
      </div>
      {(onEdit || onDelete) && (
        <div className="flex gap-0.5 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          {onEdit && <Button variant="ghost" size="icon" onClick={() => onEdit(task)} aria-label="Edit task"><Pencil className="w-3.5 h-3.5" /></Button>}
          {onDelete && <Button variant="ghost" size="icon" onClick={() => onDelete(task)} aria-label="Delete task" className="hover:text-bad"><Trash2 className="w-3.5 h-3.5" /></Button>}
        </div>
      )}
    </div>
  );
}
