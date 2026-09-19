type SendTunuEmailInput = {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  preheader: string;
  title: string;
  body: string;
  actionLabel: string;
  actionUrl: string;
  categoryLabel?: string;
  footer?: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export async function sendTunuEmail(input: SendTunuEmailInput) {
  if (!input.apiKey || !input.from) {
    throw new Error("TUNU email delivery is not configured.");
  }

  const actionUrl = escapeHtml(input.actionUrl);
  const categoryLabel = escapeHtml(input.categoryLabel || "TUNU ACCOUNT");
  const footer = escapeHtml(input.footer || "If you did not request this, you can safely ignore this email.");
  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#fef6f4;font-family:Arial,sans-serif;color:#33203a">
    <div style="display:none;max-height:0;overflow:hidden">${escapeHtml(input.preheader)}</div>
    <div style="padding:40px 18px">
      <div style="max-width:520px;margin:0 auto;background:#fffdf9;border:1px solid rgba(51,32,58,.10);border-radius:28px;padding:34px;box-sizing:border-box">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:28px">
          <span style="display:inline-block;width:28px;height:28px;border-radius:9px;background:#f18aa4"></span>
          <span style="font-size:25px;font-weight:800;letter-spacing:-1px;color:#404040">TUNU</span>
        </div>
        <div style="font-size:10px;font-weight:800;letter-spacing:1.6px;color:#8f67b5;margin-bottom:9px">${categoryLabel}</div>
        <h1 style="font-size:32px;line-height:1.08;letter-spacing:-1.2px;margin:0 0 14px;color:#33203a">${escapeHtml(input.title)}</h1>
        <p style="font-size:15px;line-height:1.65;color:#6f626d;margin:0 0 26px">${escapeHtml(input.body)}</p>
        <a href="${actionUrl}" style="display:inline-block;background:#33203a;color:#fff;text-decoration:none;border-radius:999px;padding:14px 22px;font-size:13px;font-weight:800">${escapeHtml(input.actionLabel)}</a>
        <p style="font-size:11px;line-height:1.55;color:#968a95;margin:28px 0 0">${footer}</p>
      </div>
    </div>
  </body>
</html>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
      "User-Agent": "TUNU/1.0",
    },
    body: JSON.stringify({
      from: input.from,
      to: [input.to],
      subject: input.subject,
      html,
      text: `${input.title}\n\n${input.body}\n\n${input.actionLabel}: ${input.actionUrl}\n\n${input.footer || "If you did not request this, you can safely ignore this email."}`,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("TUNU email delivery failed", response.status, detail.slice(0, 500));
    throw new Error("TUNU email delivery failed.");
  }
}
