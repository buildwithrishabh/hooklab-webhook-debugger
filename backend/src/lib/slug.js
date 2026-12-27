import crypto from 'node:crypto';

export function generateEndpointSlug() {
  const suffix = crypto.randomBytes(6).toString('hex');
  return `ep_${suffix}`;
}
