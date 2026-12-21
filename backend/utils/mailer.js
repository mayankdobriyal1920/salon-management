const nodemailer = require('nodemailer');
const config = require('../config');

// Matches the deployment's mail.caworld.org relay: plain SMTP on 587,
// upgraded to STARTTLS, IPv4, with a fixed EHLO/Message-ID domain.
const transporter = nodemailer.createTransport({
  host: config.mail.host,
  port: config.mail.port,
  secure: false,
  requireTLS: true,
  family: 4,
  name: config.mail.host,
  auth: { user: config.mail.user, pass: config.mail.pass },
  logger: config.mail.debug,
  debug: config.mail.debug,
});

// Overridable in tests so no real email is sent from the test suite.
let send = (message) => transporter.sendMail(message);
function setMailSender(fn) {
  send = fn;
}

async function sendOtpEmail({ to, otp, salonName, expiresInMinutes }) {
  const greeting = salonName ? ` for ${salonName}` : '';
  await send({
    from: config.mail.from,
    to,
    subject: 'Verify your SalonDesk email',
    text:
      `Your SalonDesk verification code${greeting} is ${otp}.\n` +
      `It expires in ${expiresInMinutes} minutes. ` +
      'If you did not request this, you can ignore this email.',
    html: `
      <div style="font-family:Arial,sans-serif;color:#140d25;max-width:520px">
        <h2 style="color:#7730bb">Verify your email</h2>
        <p>Your SalonDesk verification code${greeting} is:</p>
        <div style="font-size:32px;letter-spacing:8px;font-weight:700;margin:18px 0">${otp}</div>
        <p style="color:#48495c">This code expires in ${expiresInMinutes} minutes.</p>
        <p style="color:#48495c;font-size:12px">If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });
}

async function sendResetPasswordEmail({ to, otp, expiresInMinutes }) {
  await send({
    from: config.mail.from,
    to,
    subject: 'Reset your SalonDesk password',
    text:
      `Your SalonDesk password reset code is ${otp}.\n` +
      `It expires in ${expiresInMinutes} minutes. ` +
      'If you did not request this, you can ignore this email.',
    html: `
      <div style="font-family:Arial,sans-serif;color:#140d25;max-width:520px">
        <h2 style="color:#7730bb">Reset your password</h2>
        <p>Your SalonDesk password reset code is:</p>
        <div style="font-size:32px;letter-spacing:8px;font-weight:700;margin:18px 0">${otp}</div>
        <p style="color:#48495c">This code expires in ${expiresInMinutes} minutes.</p>
        <p style="color:#48495c">Enter this code on the reset screen, then choose a new password.</p>
        <p style="color:#48495c;font-size:12px">If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });
}

module.exports = {
  transporter,
  setMailSender,
  sendOtpEmail,
  sendResetPasswordEmail,
};
