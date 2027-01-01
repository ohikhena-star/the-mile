export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendOtpEmail(to: string, name: string, code: string): Promise<void> {
  const { default: nodemailer } = await import('nodemailer');
  const host = process.env.SMTP_HOST!;
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER!;
  const pass = process.env.SMTP_PASS!;
  const from = process.env.SMTP_FROM || `"The Mile" <${user}>`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  const escapeHtml = (s: string) =>
    s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
  const safeName = name || 'there';
  const safeHtmlName = escapeHtml(safeName);
  await transporter.sendMail({
    from,
    to,
    subject: `Your The Mile reset code: ${code}`,
    text: `Hi ${safeName},\n\nUse this 6-digit code to reset your The Mile password:\n\n${code}\n\nThis code expires in 15 minutes. If you didn't request this, you can safely ignore this email.`,
    html: `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:460px;margin:0 auto;padding:24px;color:#111827;">
        <p style="font-size:14px;margin:0 0 12px;">Hi ${safeHtmlName},</p>
        <p style="font-size:14px;line-height:1.5;margin:0 0 18px;">Use the 6-digit code below to reset your <strong>The Mile</strong> password:</p>
        <div style="font-size:28px;font-weight:700;letter-spacing:6px;text-align:center;padding:16px 20px;background:#f4f4f5;border-radius:12px;margin:0 0 18px;">
          ${code}
        </div>
        <p style="font-size:12px;color:#6b7280;line-height:1.5;margin:0;">This code expires in 15 minutes. If you didn&apos;t request a password reset, you can safely ignore this email.</p>
      </div>
    `,
  });
}
