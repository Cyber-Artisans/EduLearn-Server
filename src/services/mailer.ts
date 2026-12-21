import nodemailer from 'nodemailer'
import { env } from '../config/env'

export interface MailMessage {
  from: string
  to: string
  subject: string
  text: string
  html: string
}

export interface MailTransport {
  sendMail(message: MailMessage): Promise<unknown>
}

let transport: MailTransport | null | undefined
let transportOverride: MailTransport | null = null

/** Test hook: inject a capturing transport instead of real SMTP. */
export function setMailTransportForTest(fake: MailTransport | null): void {
  transportOverride = fake
}

/** Reset emails can only be sent once SMTP_HOST and EMAIL_FROM are set. */
export function isEmailConfigured(): boolean {
  return Boolean(transportOverride || (env.SMTP_HOST && env.EMAIL_FROM))
}

function getTransport(): MailTransport | null {
  if (transportOverride) return transportOverride
  if (transport !== undefined) return transport
  if (!env.SMTP_HOST || !env.EMAIL_FROM) {
    transport = null
    return transport
  }
  const port = env.SMTP_PORT ?? 587
  transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    // Port 465 is implicit TLS; 587 upgrades via STARTTLS.
    secure: env.SMTP_SECURE ?? port === 465,
    ...(env.SMTP_USER
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } }
      : {}),
  })
  return transport
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/**
 * Sends the password-reset email. Returns false (and logs a warning) when
 * SMTP is not configured, so callers can keep responses generic either way.
 * The reset link/token is never logged.
 */
export async function sendPasswordResetEmail(
  to: string,
  name: string,
  resetUrl: string,
): Promise<boolean> {
  const mailer = getTransport()
  if (!mailer) {
    console.warn(
      'Password reset requested but email is not configured (set SMTP_HOST and EMAIL_FROM); no email sent.',
    )
    return false
  }
  const safeName = escapeHtml(name)
  const safeUrl = escapeHtml(resetUrl)
  await mailer.sendMail({
    from: env.EMAIL_FROM ?? 'EduLearn <no-reply@localhost>',
    to,
    subject: 'Reset your EduLearn password',
    text: [
      `Hi ${name},`,
      '',
      'We received a request to reset your EduLearn password.',
      `Open this link within 1 hour to choose a new password: ${resetUrl}`,
      '',
      "If you didn't request this, you can ignore this email — your password won't change.",
    ].join('\n'),
    html: `<p>Hi ${safeName},</p>
<p>We received a request to reset your EduLearn password.</p>
<p><a href="${safeUrl}">Choose a new password</a> — this link expires in 1 hour.</p>
<p>If you didn't request this, you can ignore this email — your password won't change.</p>`,
  })
  return true
}
