const encoder = new TextEncoder();
const duration = 7 * 24 * 60 * 60 * 1000;
const trackingDuration = 365 * 24 * 60 * 60 * 1000;
const keyFor = secret => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const message = (scope, reportId, expires) => encoder.encode(`${scope}:v1:${reportId}:${expires}`);

async function issue(scope, lifetime, reportId, secret, now) {
  const expires = now + lifetime;
  const signature = await crypto.subtle.sign('HMAC', await keyFor(secret), message(scope, reportId, expires));
  return `${expires}.${Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function verify(scope, lifetime, reportId, token, secret, now) {
  const [rawExpires, signature, extra] = String(token || '').split('.');
  const expires = Number(rawExpires);
  if (extra || !Number.isSafeInteger(expires) || expires <= now || expires > now + lifetime || !/^[a-f0-9]{64}$/.test(signature || '')) return false;
  const bytes = Uint8Array.from(signature.match(/../g), hex => parseInt(hex, 16));
  return crypto.subtle.verify('HMAC', await keyFor(secret), bytes, message(scope, reportId, expires));
}

export const issueReportMediaAccess = (reportId, secret, now = Date.now()) =>
  issue('report-media', duration, reportId, secret, now);

export const verifyReportMediaAccess = (reportId, token, secret, now = Date.now()) =>
  verify('report-media', duration, reportId, token, secret, now);

export const issueAnonymousReportTracking = (reportId, secret, now = Date.now()) =>
  issue('report-tracking', trackingDuration, reportId, secret, now);

export const verifyAnonymousReportTracking = (reportId, token, secret, now = Date.now()) =>
  verify('report-tracking', trackingDuration, reportId, token, secret, now);
