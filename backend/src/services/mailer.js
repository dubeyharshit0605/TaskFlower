import nodemailer from 'nodemailer';
import { config } from '../config.js';

let transporter = null;

export function mailConfigured() {
  return Boolean(config.smtp.host && config.smtp.user);
}

function getTransporter() {
  if (!transporter && mailConfigured()) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

/**
 * Send an email. Without SMTP configured, the message is printed to the
 * server console so OTPs and reminders still work during local development.
 */
export async function sendMail({ to, subject, text }) {
  const t = getTransporter();
  if (!t) {
    console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n[mail:dev] ${text.replace(/\n/g, '\n[mail:dev] ')}\n`);
    return;
  }
  await t.sendMail({ from: config.smtp.from, to, subject, text });
}
