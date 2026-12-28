// T30 — message provider for reminders and promotions.
//
// In tests this records every "send" in memory and never contacts a real
// customer (no real messages are sent in tests). Override `send` in
// production to route through the real SMS / WhatsApp / email gateway,
// following the same pattern as utils/mailer.setMailSender.

const messages = [];

function send({ channel, to, subject, text }) {
  const record = {
    channel,
    to,
    subject,
    text,
    sentAt: new Date(),
  };
  messages.push(record);
  return record;
}

function sentMessages() {
  return [...messages];
}

function clearMessages() {
  messages.length = 0;
}

function setSender(fn) {
  // Production override: replace the in-memory sender with a real gateway.
  module.exports.send = fn;
}

module.exports = { send, sentMessages, clearMessages, setSender };