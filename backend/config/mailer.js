const nodemailer = require('nodemailer');

let transporter = null;
let isEthereal = false;

const getTransporter = async () => {
  if (transporter) return transporter;

  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    return transporter;
  }

  // Fallback to Ethereal test inbox in dev when no SMTP credentials are set
  if (process.env.NODE_ENV !== 'production') {
    try {
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      isEthereal = true;
      return transporter;
    } catch {
      return null;
    }
  }

  return null;
};

const sendTaskEmail = async ({ to, subject, text, html }) => {
  if (!to) return;

  try {
    const activeTransporter = await getTransporter();
    if (!activeTransporter) {
      console.log(`[Email skipped - SMTP not configured] To: ${to} | Subject: ${subject}`);
      return;
    }

    const info = await activeTransporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER || 'noreply@taskmanager.local',
      to,
      subject,
      text,
      html,
    });

    if (isEthereal) {
      console.log(`Email preview (${to}): ${nodemailer.getTestMessageUrl(info)}`);
    }
  } catch (err) {
    // Email failure shouldn't break the API response
    console.error('Email send failed:', err.message);
  }
};

module.exports = { sendTaskEmail };
