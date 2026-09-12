type SendVioletEmailInput = {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  preheader: string;
  title: string;
  body: string;
  actionLabel: string;
  actionUrl: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export async function sendVioletEmail(input: SendVioletEmailInput) {
  if (!input.apiKey || !input.from) {
    throw new Error("Violet email delivery is not configured.");
  }

  const actionUrl = escapeHtml(input.actionUrl);
  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#fbf5ef;font-family:Arial,sans-serif;color:#2e2030">
    <div style="display:none;max-height:0;overflow:hidden">${escapeHtml(input.preheader)}</div>
    <div style="padding:40px 18px">
      <div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #eadfe8;border-radius:28px;padding:34px;box-sizing:border-box">
        <div style="font-size:26px;font-weight:800;letter-spacing:-1px;margin-bottom:28px">violet<span style="color:#e77763">✳</span></div>
        <div style="font-size:10px;font-weight:800;letter-spacing:1.6px;color:#946052;margin-bottom:9px">VIOLET ACCOUNT</div>
        <h1 style="font-size:32px;line-height:1.08;letter-spacing:-1.2px;margin:0 0 14px">${escapeHtml(input.title)}</h1>
        <p style="font-size:15px;line-height:1.65;color:#6d606c;margin:0 0 26px">${escapeHtml(input.body)}</p>
        <a href="${actionUrl}" style="display:inline-block;background:#2e2030;color:#fff;text-decoration:none;border-radius:999px;padding:14px 22px;font-size:13px;font-weight:800">${escapeHtml(input.actionLabel)}</a>
        <p style="font-size:11px;line-height:1.55;color:#968a95;margin:28px 0 0">If you did not request this, you can safely ignore this email.</p>
      </div>
    </div>
  </body>
</html>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
      "User-Agent": "Violet/1.0",
    },
    body: JSON.stringify({
      from: input.from,
      to: [input.to],
      subject: input.subject,
      html,
      text: `${input.title}\n\n${input.body}\n\n${input.actionLabel}: ${input.actionUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Violet email delivery failed", response.status, detail.slice(0, 500));
    throw new Error("Violet email delivery failed.");
  }
}
