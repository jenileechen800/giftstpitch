// Outbound email (Resend) and text messages (Twilio), plus Twilio webhook signature checking.
// With no provider configured, messages are printed to the server log so development still works.
import crypto from 'node:crypto';

/** @returns {Promise<'sent'|'logged'|'failed'>} */
export async function sendMail(to, subject, text) {
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.log(`[mail] to=${to} | ${subject} | ${text}`); return 'logged'; }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'GiftsPitch <onboarding@resend.dev>', to, subject, text }),
    });
    if (!r.ok) { console.error('mail failed', r.status, await r.text()); return 'failed'; }
    return 'sent';
  } catch (e) { console.error('mail failed', e); return 'failed'; }
}

/** `to` must be E.164 (+15551234567). TWILIO_FROM is a number, or a Messaging Service SID starting with MG. */
export async function sendSms(to, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) { console.log(`[sms] to=${to} | ${body}`); return 'logged'; }
  try {
    const params = new URLSearchParams({ To: to, Body: body });
    params.set(from.startsWith('MG') ? 'MessagingServiceSid' : 'From', from);
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
    });
    if (!r.ok) { console.error('sms failed', r.status, await r.text()); return 'failed'; }
    return 'sent';
  } catch (e) { console.error('sms failed', e); return 'failed'; }
}

/** Twilio's X-Twilio-Signature: base64 HMAC-SHA1 of the full URL plus the sorted POST params (name then value). */
export const twilioSignature = (token, url, params) =>
  crypto.createHmac('sha1', token).update(url + Object.keys(params).sort().map((k) => k + params[k]).join('')).digest('base64');

export function validTwilioSignature(token, url, params, header) {
  const want = Buffer.from(twilioSignature(token, url, params)), got = Buffer.from(String(header || ''));
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

export const STOP_WORDS = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT'];
