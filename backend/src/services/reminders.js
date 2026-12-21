import { col } from '../db.js';
import { config } from '../config.js';
import { enqueue, registerHandler } from './queue.js';
import { sendMail } from './mailer.js';

registerHandler('email', (payload) => sendMail(payload));

/**
 * Find interviews in the next 24 hours that have not had a reminder yet,
 * queue an email for each and mark them as reminded.
 */
export async function scanForReminders(at = new Date()) {
  const horizon = new Date(at.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const jobs = col('jobs');
  const due = await jobs
    .find({ reminder_sent: false, interview_at: { $gt: at.toISOString(), $lte: horizon } })
    .project({ company: 1, role: 1, interview_at: 1, user_id: 1 })
    .toArray();

  let queued = 0;
  for (const job of due) {
    // Claim the job atomically, so two server instances never send the same reminder
    const claimed = await jobs.updateOne(
      { _id: job._id, reminder_sent: false, interview_at: job.interview_at },
      { $set: { reminder_sent: true } },
    );
    if (!claimed.modifiedCount) continue;
    const user = await col('users').findOne({ _id: job.user_id }, { projection: { email: 1, name: 1 } });
    if (!user) continue;

    const when = new Date(job.interview_at).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
    await enqueue('email', {
      to: user.email,
      subject: `Interview reminder: ${job.company} - ${job.role}`,
      text: `Hi ${user.name},\n\nYou have an interview with ${job.company} for the ${job.role} role on ${when}.\n\nGood luck!\n- TaskFlower`,
    });
    queued++;
  }
  return queued;
}

let timer = null;

export function startReminderWorker() {
  const tick = async () => {
    try {
      const n = await scanForReminders();
      if (n) console.log(`[reminders] queued ${n} interview reminder(s)`);
    } catch (err) {
      console.error('[reminders] scan failed:', err.message);
    }
  };
  tick();
  timer = setInterval(tick, config.reminderIntervalMs);
  timer.unref?.();
}

export function stopReminderWorker() {
  if (timer) clearInterval(timer);
  timer = null;
}
