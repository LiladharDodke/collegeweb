// middleware/email.js
const nodemailer = require('nodemailer');

// Configure your email transport here
// For development: uses Ethereal (fake SMTP) or configure real SMTP
let transporter;

async function getTransporter() {
  if (transporter) return transporter;

  if (process.env.SMTP_HOST) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  } else {
    // Development: use Ethereal fake SMTP
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    console.log('📧 Using Ethereal test email. Preview at: https://ethereal.email');
    console.log('   User:', testAccount.user);
  }

  return transporter;
}

async function sendOTPEmail(email, name, otp) {
  try {
    const transport = await getTransporter();

    const info = await transport.sendMail({
      from: '"CampusLink" <noreply@campuslink.edu>',
      to: email,
      subject: 'Your CampusLink Verification Code',
      html: `
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #f8f9ff; padding: 40px 20px;">
          <div style="background: white; border-radius: 16px; padding: 40px; box-shadow: 0 4px 24px rgba(99,102,241,0.08);">
            <div style="text-align: center; margin-bottom: 32px;">
              <div style="display: inline-block; background: linear-gradient(135deg, #6366f1, #8b5cf6); border-radius: 12px; padding: 12px 20px;">
                <span style="color: white; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">CampusLink</span>
              </div>
            </div>
            <h2 style="color: #1e1b4b; font-size: 22px; margin: 0 0 12px; font-weight: 700;">Hi ${name} 👋</h2>
            <p style="color: #6b7280; font-size: 15px; line-height: 1.6; margin: 0 0 28px;">
              Welcome to your campus community! Use the verification code below to complete your registration.
            </p>
            <div style="background: linear-gradient(135deg, #eef2ff, #f5f3ff); border-radius: 12px; padding: 28px; text-align: center; margin-bottom: 28px; border: 1px solid #c7d2fe;">
              <p style="color: #6366f1; font-size: 13px; font-weight: 600; letter-spacing: 2px; text-transform: uppercase; margin: 0 0 12px;">Verification Code</p>
              <p style="color: #1e1b4b; font-size: 42px; font-weight: 800; letter-spacing: 10px; margin: 0; font-family: 'Courier New', monospace;">${otp}</p>
            </div>
            <p style="color: #9ca3af; font-size: 13px; text-align: center; margin: 0;">
              This code expires in <strong>10 minutes</strong>. Do not share it with anyone.
            </p>
          </div>
        </div>
      `,
    });

    // Log preview URL in development
    if (!process.env.SMTP_HOST) {
      console.log('📧 OTP Email Preview URL:', nodemailer.getTestMessageUrl(info));
    }

    return true;
  } catch (err) {
    console.error('Email send error:', err);
    return false;
  }
}

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

module.exports = { sendOTPEmail, generateOTP };
