const nodemailer = require('nodemailer');
const { smtp } = require('./config');

let transporter;
if (smtp.host && smtp.user && smtp.pass) {
  transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port || 587,
    secure: false,
    auth: { user: smtp.user, pass: smtp.pass }
  });
}

async function sendEmail(to, subject, text) {
  if (!to) return;
  if (!transporter) {
    console.log('[email:mock]', { to, subject, text });
    return;
  }
  await transporter.sendMail({ from: smtp.from, to, subject, text });
}

module.exports = { sendEmail };