function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeHeaders(headers) {
  const result = {};
  if (!headers || typeof headers !== 'object') return result;

  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    result[lower] = Array.isArray(value) ? value.join(', ') : value;
  }
  return result;
}

function diffValues(left, right, path, out) {
  if (Object.is(left, right)) return;

  if (Array.isArray(left) && Array.isArray(right)) {
    const maxLen = Math.max(left.length, right.length);
    for (let i = 0; i < maxLen; i += 1) {
      const nextPath = path ? `${path}[${i}]` : `[${i}]`;
      if (i >= left.length) {
        out.added[nextPath] = right[i];
      } else if (i >= right.length) {
        out.removed[nextPath] = left[i];
      } else {
        diffValues(left[i], right[i], nextPath, out);
      }
    }
    return;
  }

  if (isPlainObject(left) && isPlainObject(right)) {
    const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
    for (const key of keys) {
      const nextPath = path ? `${path}.${key}` : key;
      const inLeft = Object.prototype.hasOwnProperty.call(left, key);
      const inRight = Object.prototype.hasOwnProperty.call(right, key);

      if (!inLeft && inRight) {
        out.added[nextPath] = right[key];
      } else if (inLeft && !inRight) {
        out.removed[nextPath] = left[key];
      } else {
        diffValues(left[key], right[key], nextPath, out);
      }
    }
    return;
  }

  out.changed[path || '$'] = { left, right };
}

function diffFlatMap(leftObj, rightObj) {
  const added = {};
  const removed = {};
  const changed = {};

  const keys = [...new Set([...Object.keys(leftObj), ...Object.keys(rightObj)])].sort();
  for (const key of keys) {
    const inLeft = Object.prototype.hasOwnProperty.call(leftObj, key);
    const inRight = Object.prototype.hasOwnProperty.call(rightObj, key);

    if (!inLeft && inRight) {
      added[key] = rightObj[key];
    } else if (inLeft && !inRight) {
      removed[key] = leftObj[key];
    } else if (!Object.is(leftObj[key], rightObj[key])) {
      changed[key] = { left: leftObj[key], right: rightObj[key] };
    }
  }

  return { added, removed, changed };
}

export function compareEvents(leftEvent, rightEvent) {
  const headersDiff = diffFlatMap(
    normalizeHeaders(leftEvent.headers),
    normalizeHeaders(rightEvent.headers)
  );

  const canDiffJson =
    leftEvent.parsedBody !== null &&
    rightEvent.parsedBody !== null &&
    typeof leftEvent.parsedBody === 'object' &&
    typeof rightEvent.parsedBody === 'object';

  const bodyDiff = { added: {}, removed: {}, changed: {} };
  if (canDiffJson) {
    diffValues(leftEvent.parsedBody, rightEvent.parsedBody, '', bodyDiff);
  }

  return {
    leftId: String(leftEvent.id ?? leftEvent._id),
    rightId: String(rightEvent.id ?? rightEvent._id),
    headers: headersDiff,
    body: {
      isJsonCompared: canDiffJson,
      rawBodyChanged: (leftEvent.rawBody ?? '') !== (rightEvent.rawBody ?? ''),
      ...bodyDiff,
    },
  };
}
