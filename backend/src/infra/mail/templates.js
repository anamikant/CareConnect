/**
 * Email templates. Each returns `{ subject, text, html }` from template data. Values are escaped
 * for HTML; templates never include anything that was not passed in explicitly.
 */

const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );

function layout(title, paragraphs) {
  const body = paragraphs.map((p) => `<p>${p}</p>`).join('\n');
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#1f2937">
<h2 style="color:#5f6fff">${escapeHtml(title)}</h2>
${body}
<p style="color:#6b7280;font-size:12px">CareConnect. If you did not expect this email, you can ignore it.</p>
</body></html>`;
}

const OTP_PURPOSE_TEXT = {
  register: 'finish creating your CareConnect account',
  reset_password: 'reset your CareConnect password',
  admin_invite: 'accept your CareConnect admin invitation',
};

export const templates = {
  /** data: { code, purpose, expiresInMinutes } */
  otp({ code, purpose = 'register', expiresInMinutes = 10 }) {
    const action = OTP_PURPOSE_TEXT[purpose] ?? OTP_PURPOSE_TEXT.register;
    const subject = `Your CareConnect verification code: ${code}`;
    const text = `Use this code to ${action}: ${code}\nIt expires in ${expiresInMinutes} minutes. Never share it with anyone.`;
    const html = layout('Your verification code', [
      `Use this code to ${escapeHtml(action)}:`,
      `<strong style="font-size:24px;letter-spacing:4px">${escapeHtml(code)}</strong>`,
      `It expires in ${escapeHtml(expiresInMinutes)} minutes. Never share it with anyone.`,
    ]);
    return { subject, text, html };
  },

  /** data: { loginUrl } — sent when someone tries to register an email that already has an account. */
  'account-exists'({ loginUrl }) {
    const subject = 'You already have a CareConnect account';
    const text = `Someone (hopefully you) tried to create a CareConnect account with this email address, but you already have one.\nSign in at ${loginUrl}, or reset your password there if you forgot it.`;
    const html = layout('You already have an account', [
      'Someone (hopefully you) tried to create a CareConnect account with this email address, but you already have one.',
      `<a href="${escapeHtml(loginUrl)}">Sign in</a>, or reset your password there if you forgot it.`,
    ]);
    return { subject, text, html };
  },

  /** data: { inviterName, code, acceptUrl, expiresInMinutes } */
  'admin-invite'({ inviterName, code, acceptUrl, expiresInMinutes = 10 }) {
    const subject = 'You have been invited to administer CareConnect';
    const text = `${inviterName} invited you to become a CareConnect administrator.\nOpen ${acceptUrl} and enter this code: ${code}\nThe code expires in ${expiresInMinutes} minutes.`;
    const html = layout('Admin invitation', [
      `${escapeHtml(inviterName)} invited you to become a CareConnect administrator.`,
      `Open <a href="${escapeHtml(acceptUrl)}">${escapeHtml(acceptUrl)}</a> and enter this code:`,
      `<strong style="font-size:24px;letter-spacing:4px">${escapeHtml(code)}</strong>`,
      `The code expires in ${escapeHtml(expiresInMinutes)} minutes.`,
    ]);
    return { subject, text, html };
  },

  /** data: { name, decision: 'approved' | 'rejected', reason? } */
  'verification-decision'({ name, decision, reason }) {
    const approved = decision === 'approved';
    const subject = approved
      ? 'Your CareConnect verification was approved'
      : 'Your CareConnect verification needs attention';
    const lines = approved
      ? [`Hi ${name}, your identity verification was approved. Your profile is now verified.`]
      : [
          `Hi ${name}, we could not approve your identity verification.`,
          `Reason: ${reason || 'not specified'}`,
          'You can submit new documents from your verification page.',
        ];
    return {
      subject,
      text: lines.join('\n'),
      html: layout(subject, lines.map(escapeHtml)),
    };
  },
};

export const TEMPLATE_NAMES = Object.freeze(Object.keys(templates));

/** Renders a template by name; throws for an unknown name (a programming error). */
export function renderTemplate(name, data = {}) {
  const template = templates[name];
  if (!template) throw new Error(`Unknown mail template "${name}"`);
  return template(data);
}
