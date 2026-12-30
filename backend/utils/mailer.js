const config = require('../config');

// SalonStudio sends transactional email (OTP / password reset) through Resend.
// From address is the verified domain sender info@salonstudio.space.
const RESEND_API_KEY = config.mail.resendApiKey;
const RESEND_FROM = config.mail.from;

// Overridable in tests so no real email is sent from the test suite.
let send = (message) => fetch('https://api.resend.com/emails', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${RESEND_API_KEY}`,
  },
  body: JSON.stringify(message),
});
function setMailSender(fn) {
  send = fn;
}

async function sendOtpEmail({ to, otp, salonName, expiresInMinutes }) {
  const greeting = salonName ? ` for ${salonName}` : '';
  const res = await send({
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
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Resend API error: ${res.status} ${body}`);
  }
  return res.json();
}

async function sendResetPasswordEmail({ to, otp, expiresInMinutes }) {
  const res = await send({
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
        <p style="color:#48495c;font-size:12px">If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Resend API error: ${res.status} ${body}`);
  }
  return res.json();
}

module.exports = {
  setMailSender,
  sendOtpEmail,
  sendResetPasswordEmail,
};
