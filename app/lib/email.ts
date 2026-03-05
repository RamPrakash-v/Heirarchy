import nodemailer from "nodemailer";

type EmailPayload = { to: string; subject: string; html: string };

export async function sendEmail({ to, subject, html }: EmailPayload) {
  const host = process.env.SMTP_HOST || process.env.EMAIL_HOST;
  const portEnv = process.env.SMTP_PORT || process.env.EMAIL_PORT;
  let port = Number(portEnv);
  if (!port || Number.isNaN(port)) {
    port = 587;
  }
  const rawUser = process.env.SMTP_USER || process.env.EMAIL_USER || "";
  const rawPass = process.env.SMTP_PASS || process.env.EMAIL_PASSWORD || "";

  const user = rawUser.trim();
  let pass = rawPass.trim();

  const from = process.env.SMTP_FROM || process.env.EMAIL_FROM || user;

  // Gmail app passwords are sometimes written with spaces; strip them automatically.
  if (/@gmail\.com$/i.test(user) && pass.includes(" ")) {
    pass = pass.replace(/\s+/g, "");
  }

  if (!host || !port || !user || !pass) {
    throw new Error("SMTP settings are missing. Please set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.");
  }

  const isGmail = /gmail\.com$/i.test(host || "") || /gmail\.com$/i.test(user);

  // Force TLS-on-587 for Gmail to avoid nodemailer falling back to 465.
  if (isGmail && (!portEnv || Number(portEnv) === 465)) {
    port = 587;
  }

  const secure = port === 465;

  const sendOnce = async (opts: { port: number; secure: boolean }) => {
    const transporter = nodemailer.createTransport({
      host,
      port: opts.port,
      secure: opts.secure,
      auth: { user, pass },
      requireTLS: opts.port === 587,
      connectionTimeout: 15000,
      tls: { rejectUnauthorized: false },
    });

    await transporter.sendMail({
      from: `"AI Project Tracker" <${from}>`,
      to,
      subject,
      html,
    });
  };

  try {
    await sendOnce({ port, secure });
  } catch (err: any) {
    const transientNetError = ["ETIMEDOUT", "ECONNECTION", "ECONNRESET"].includes(err?.code);
    const canRetryWith465 = isGmail && port !== 465;

    if (transientNetError && canRetryWith465) {
      await sendOnce({ port: 465, secure: true });
      return;
    }

    throw err;
  }
}
