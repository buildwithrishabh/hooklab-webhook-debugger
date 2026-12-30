export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return '—';
  const num = Number(bytes);
  if (num === 0) return '0 B';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeTime(value) {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString();
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function shortId(id, len = 8) {
  if (!id) return '—';
  const str = String(id);
  return str.length <= len ? str : str.slice(-len);
}

export function tryPrettyJson(input) {
  if (input === null || input === undefined) return '';
  if (typeof input === 'object') {
    try {
      return JSON.stringify(input, null, 2);
    } catch {
      return String(input);
    }
  }
  const str = String(input);
  try {
    return JSON.stringify(JSON.parse(str), null, 2);
  } catch {
    return str;
  }
}

export function buildCurlSnippet(webhookUrl, { signatureHeader, hasSignature } = {}) {
  const sigLine = hasSignature
    ? ` \\\n  -H "${signatureHeader || 'x-webhook-signature'}: sha256=<hmac_hex>"`
    : '';
  return `curl -X POST "${webhookUrl}" \\
  -H "Content-Type: application/json"${sigLine} \\
  -d '{"event":"payment.succeeded","data":{"id":"evt_123","amount":4200}}'`;
}

export function generateIdempotencyKey(eventId) {
  const suffix = Math.random().toString(36).slice(2, 8);
  return `replay-${shortId(eventId, 6)}-${Date.now()}-${suffix}`;
}
