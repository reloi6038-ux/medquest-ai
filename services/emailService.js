'use strict';

/**
 * services/emailService.js
 * ---------------------------------------------------------------------------
 * Transactional email. Two modes:
 *   - STUB (development): prints the email to console instead of sending.
 *   - REAL (production): sends via nodemailer SMTP.
 *
 * Failures are logged but never break the calling flow — a signup should
 * succeed even if the email provider is temporarily down.
 * ---------------------------------------------------------------------------
 */

const nodemailer = require('nodemailer');
const appConfig = require('../config/app');

let transporter = null;

function getTransporter() {
  if (appConfig.email.stub) return null;
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: appConfig.email.host,
    port: appConfig.email.port,
    secure: appConfig.email.secure,
    auth: appConfig.email.user
      ? { user: appConfig.email.user, pass: appConfig.email.pass }
      : undefined,
  });
  return transporter;
}

/**
 * @param {{ to: string, subject: string, html: string, text?: string }} msg
 * @returns {Promise<{ ok: boolean, stubbed: boolean }>}
 */
async function send(msg) {
  const { to, subject, html, text } = msg;

  if (appConfig.email.stub) {
    console.log('\n══════════════════════════════════════════════════════');
    console.log('[email:stub] To      :', to);
    console.log('[email:stub] Subject :', subject);
    if (text) console.log('[email:stub] Text    :', String(text).slice(0, 500));
    else if (html) {
      const snippet = String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
      console.log('[email:stub] Preview :', snippet);
    }
    console.log('══════════════════════════════════════════════════════\n');
    return { ok: true, stubbed: true };
  }

  try {
    const t = getTransporter();
    await t.sendMail({
      from: appConfig.email.from,
      to,
      subject,
      html,
      text: text || undefined,
    });
    return { ok: true, stubbed: false };
  } catch (err) {
    console.error('[email] send failed:', err.message);
    return { ok: false, stubbed: false, error: err.message };
  }
}

// Templates -----------------------------------------------------------------

function layout({ title, heading, body, ctaLabel, ctaUrl }) {
  return `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#F4F8FB;font-family:Inter,Arial,sans-serif;color:#334155;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F8FB;padding:32px 0;">
    <tr><td align="center">
      <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="background:#FFFFFF;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(16,42,67,0.08);">
        <tr><td style="background:#102A43;padding:24px 32px;">
          <div style="color:#FFFFFF;font-size:20px;font-weight:700;">MedQuest AI</div>
          <div style="color:#DDF7F0;font-size:12px;margin-top:2px;">Medical &amp; Surgical Knowledge Challenge</div>
        </td></tr>
        <tr><td style="padding:32px;">
          <h1 style="margin:0 0 16px 0;color:#102A43;font-size:22px;">${heading}</h1>
          <div style="font-size:15px;line-height:1.6;">${body}</div>
          ${ctaLabel && ctaUrl ? `<div style="margin-top:24px;"><a href="${ctaUrl}" style="display:inline-block;background:#0D9488;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;">${ctaLabel}</a></div>` : ''}
        </td></tr>
        <tr><td style="padding:20px 32px;background:#F4F8FB;color:#334155;font-size:11px;line-height:1.6;">
          This email was sent by MedQuest AI. This is an educational platform — content is not accredited medical advice.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

async function sendVerificationEmail({ to, fullName, token }) {
  const url = `${appConfig.urls.client.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(token)}`;
  return send({
    to,
    subject: 'Verify your MedQuest AI account',
    html: layout({
      heading: `Welcome, ${fullName}!`,
      body: 'Confirm your email address to activate your account and unlock the full MedQuest AI experience. This link expires in 24 hours.',
      ctaLabel: 'Verify email',
      ctaUrl: url,
    }),
    text: `Verify your MedQuest AI account: ${url}`,
  });
}

async function sendPasswordResetEmail({ to, fullName, token }) {
  const url = `${appConfig.urls.client.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
  return send({
    to,
    subject: 'Reset your MedQuest AI password',
    html: layout({
      heading: 'Password reset requested',
      body: `Hi ${fullName}, use the button below to reset your password. This link expires in 1 hour. If you did not request this, you can safely ignore this email.`,
      ctaLabel: 'Reset password',
      ctaUrl: url,
    }),
    text: `Reset your MedQuest AI password: ${url}`,
  });
}

async function sendCertificateNotification({ to, fullName, certificateId, examinationTitle, score, grade }) {
  const url = `${appConfig.urls.client.replace(/\/$/, '')}/certificates/${encodeURIComponent(certificateId)}`;
  return send({
    to,
    subject: `Certificate issued — ${examinationTitle}`,
    html: layout({
      heading: 'You earned a certificate! 🎉',
      body: `Congratulations ${fullName}! You scored <strong>${Number(score).toFixed(1)}%</strong> (${grade}) on <em>${examinationTitle}</em>. Your certificate ID is <strong>${certificateId}</strong>. You can download the PDF from your certificate gallery.`,
      ctaLabel: 'View certificate',
      ctaUrl: url,
    }),
    text: `Certificate ${certificateId} for ${examinationTitle} — score ${score}% (${grade}). ${url}`,
  });
}

async function sendExamReminderEmail({ to, fullName, examinationTitle, expiresAt }) {
  const url = `${appConfig.urls.client.replace(/\/$/, '')}/dashboard`;
  return send({
    to,
    subject: 'Exam reminder — MedQuest AI',
    html: layout({
      heading: 'Your exam is still open',
      body: `Hi ${fullName}, your exam <em>${examinationTitle}</em> expires on ${new Date(expiresAt).toLocaleString()}. Don't miss it!`,
      ctaLabel: 'Resume exam',
      ctaUrl: url,
    }),
    text: `Your ${examinationTitle} expires at ${expiresAt}.`,
  });
}

module.exports = {
  send,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendCertificateNotification,
  sendExamReminderEmail,
};