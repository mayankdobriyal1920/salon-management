const config = require('../config');

// SalonStudio sends transactional email (OTP / password reset) through Resend,
// with an automatic SMTP fallback when Resend hits its daily quota or is down.
// From address is the verified domain sender info@salonstudio.space.
const RESEND_API_KEY = config.mail.resendApiKey;
const RESEND_FROM = config.mail.from;

let smtpTransporter = null;
function getSmtpTransporter() {
  if (!config.mail.user || !config.mail.pass) return null;
  if (!smtpTransporter) {
    const nodemailer = require('nodemailer');
    smtpTransporter = nodemailer.createTransport({
      host: config.mail.host || 'mail.caworld.org',
      port: Number(config.mail.port) || 587,
      secure: Number(config.mail.port) === 465,
      auth: { user: config.mail.user, pass: config.mail.pass },
      connectionTimeout: 10000,
    });
  }
  return smtpTransporter;
}

async function sendViaSmtp(message) {
  const transporter = getSmtpTransporter();
  if (!transporter) throw new Error('SMTP fallback is not configured');
  const info = await transporter.sendMail(message);
  return {
    ok: true,
    status: 250,
    json: async () => ({ id: info.messageId }),
    text: async () => 'OK',
  };
}

async function resendFetch(message) {
  if (!RESEND_API_KEY) return sendViaSmtp(message);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify(message),
    });
    if (res.ok) return res;
    const body = await res.text();
    // Quota exceeded (429) or upstream failure (5xx): try SMTP before giving up.
    if (res.status === 429 || res.status >= 500) {
      try {
        return await sendViaSmtp(message);
      } catch (smtpErr) {
        console.error('[mailer] SMTP fallback failed:', smtpErr.message);
      }
    }
    return {
      ok: false,
      status: res.status,
      text: async () => body,
      json: async () => ({}),
    };
  } catch (err) {
    try {
      return await sendViaSmtp(message);
    } catch (smtpErr) {
      console.error('[mailer] SMTP fallback failed:', smtpErr.message);
    }
    throw err;
  }
}

// Overridable in tests so no real email is sent from the test suite.
let send = resendFetch;
function setMailSender(fn) {
  send = fn;
}

async function deliver(message) {
  const res = await send(message);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Email delivery error: ${res.status} ${body}`);
  }
  return res.json();
}

async function sendOtpEmail({ to, otp, salonName, expiresInMinutes }) {
  const greeting = salonName ? ` for ${salonName}` : '';
  return deliver({
    from: RESEND_FROM,
    to,
    subject: 'Verify your SalonStudio email',
    text:
      `Your SalonStudio verification code${greeting} is ${otp}.\n` +
      `It expires in ${expiresInMinutes} minutes. ` +
      'If you did not request this, you can ignore this email.',
    html: `
      <div style="font-family:Arial,sans-serif;color:#140d25;max-width:520px">
        <h2 style="color:#7730bb">Verify your email</h2>
        <p>Your SalonStudio verification code${greeting} is:</p>
        <div style="font-size:32px;letter-spacing:8px;font-weight:700;margin:18px 0">${otp}</div>
        <p style="color:#48495c">This code expires in ${expiresInMinutes} minutes.</p>
        <p style="color:#48495c;font-size:12px">If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });
}

async function sendResetPasswordEmail({ to, otp, expiresInMinutes }) {
  return deliver({
    from: RESEND_FROM,
    to,
    subject: 'Reset your SalonStudio password',
    text:
      `Your SalonStudio password reset code is ${otp}.\n` +
      `It expires in ${expiresInMinutes} minutes. ` +
      'If you did not request this, you can ignore this email.',
    html: `
      <div style="font-family:Arial,sans-serif;color:#140d25;max-width:520px">
        <h2 style="color:#7730bb">Reset your password</h2>
        <p>Your SalonStudio password reset code is:</p>
        <div style="font-size:32px;letter-spacing:8px;font-weight:700;margin:18px 0">${otp}</div>
        <p style="color:#48495c">This code expires in ${expiresInMinutes} minutes.</p>
        <p style="color:#48495c">Enter this code on the reset screen, then choose a new password.</p>
      </div>
    `,
  });
}

module.exports = {
  setMailSender,
  sendOtpEmail,
  sendResetPasswordEmail,
};
