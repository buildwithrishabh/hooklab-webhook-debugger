import dns from 'node:dns/promises';
import net from 'node:net';
import { AppError } from './errors.js';

// ================= SSRF ERROR =================
function ssrfError(message) {
  return new AppError(message, {
    statusCode: 400,
    code: 'SSRF_BLOCKED',
  });
}

// ================= IP RANGE CHECKS =================
function isBlockedIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;

  if (a === 0) return true; // 0.0.0.0/8 (unspecified / this-network)
  if (a === 10) return true; // 10.0.0.0/8 (private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (private)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (private)

  return false;
}

function isBlockedIPv6(rawIp) {
  const ip = rawIp.toLowerCase().split('%')[0];

  if (ip === '::' || ip === '::1') return true; // unspecified / loopback

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    const embedded = ip.slice(7);
    if (net.isIPv4(embedded)) {
      return isBlockedIPv4(embedded);
    }
    return true;
  }

  // Unique local addresses (fc00::/7 -> fc.. or fd..)
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;

  // Link-local addresses (fe80::/10 -> fe80.. to febf..)
  if (/^fe[89ab][0-9a-f]/i.test(ip)) return true;

  return false;
}

export function isBlockedIp(ip) {
  const version = net.isIP(ip);
  if (version === 4) return isBlockedIPv4(ip);
  if (version === 6) return isBlockedIPv6(ip);
  return true;
}

// ================= URL VALIDATION =================
export async function validateReplayUrl(
  rawUrl,
  {
    allowLocalTargets = false,
    lookup = (hostname) => dns.lookup(hostname, { all: true, verbatim: true }),
  } = {}
) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw ssrfError('Replay target URL is required');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw ssrfError('Replay target URL is invalid');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw ssrfError('Replay target URL must use http or https protocol');
  }

  if (parsed.username || parsed.password) {
    throw ssrfError('Replay target URL must not contain embedded credentials');
  }

  if (allowLocalTargets) {
    return parsed.toString();
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');

  // Direct IP literal check
  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw ssrfError('Replay target IP address is not allowed');
    }
    return parsed.toString();
  }

  if (hostname.toLowerCase() === 'localhost' || hostname.toLowerCase().endsWith('.localhost')) {
    throw ssrfError('Replay target localhost is not allowed');
  }

  // Resolve DNS and block if any returned IP is private/loopback/metadata
  let records;
  try {
    records = await lookup(hostname);
  } catch {
    throw ssrfError('Unable to resolve replay target hostname');
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw ssrfError('Unable to resolve replay target hostname');
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw ssrfError('Replay target resolves to a disallowed IP address');
    }
  }

  return parsed.toString();
}
