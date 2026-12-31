const config = require('../config');
const nodemailer = require('nodemailer');

// Transactional email (OTP / password reset) is sent via SMTP using MAIL_SMTP,
// MAIL_USER and MAIL_PASS from the environment. No third-party mail API.
const SMTP_FROM = config.mail.from;

const transporter = nodemailer.createTransport({
  host: config.mail.smtpHost,
  port: config.mail.port,
  secure: Number(config.mail.port) === 465,
  auth: {
    user: config.mail.user,
    pass: config.mail.pass,
  },
});

// Overridable in tests so no real email is sent from the test suite.
let send = (message) => transporter.sendMail(message);
function setMailSender(fn) {
  send = fn;
}

async function deliver(message) {
  const result = await send({ from: SMTP_FROM, ...message });
  if (result && !result.ok) {
    const body = typeof result.text === 'function' ? await result.text() : '';
    throw new Error(`SMTP delivery error: ${result.status} ${body}`);
  }
  return result;
}

async function sendOtpEmail({ to, otp, salonName, expiresInMinutes }) {
  const greeting = salonName ? ` for ${salonName}` : '';
  return deliver({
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
