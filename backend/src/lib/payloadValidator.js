function getValueAtPath(obj, path) {
  if (!obj || typeof obj !== 'object') {
    return { exists: false, value: undefined };
  }

  const segments = path.split('.').filter(Boolean);
  let current = obj;

  for (const segment of segments) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== 'object' ||
      !Object.prototype.hasOwnProperty.call(current, segment)
    ) {
      return { exists: false, value: undefined };
    }
    current = current[segment];
  }

  return { exists: true, value: current };
}

function getJsonType(value) {
  if (Array.isArray(value)) return 'array';
  if (value === null) return 'null';
  return typeof value;
}

function enumContains(enumValues, value) {
  return enumValues.some((allowed) => Object.is(allowed, value));
}

export function validateWebhookPayload({ parsedBody, isJson, validationRules }) {
  if (!Array.isArray(validationRules) || validationRules.length === 0) {
    return { status: 'not_configured', errors: [] };
  }

  if (!isJson || parsedBody === null || typeof parsedBody !== 'object') {
    return { status: 'skipped_non_json', errors: [] };
  }

  const errors = [];

  for (const rule of validationRules) {
    const field = String(rule.field || '').trim();
    if (!field) continue;

    const { exists, value } = getValueAtPath(parsedBody, field);
    const isMissing = !exists || value === undefined;

    if (isMissing) {
      if (rule.required !== false) {
        errors.push({
          field,
          rule: 'required',
          message: `Field "${field}" is required`,
        });
      }
      continue;
    }

    const actualType = getJsonType(value);
    if (actualType !== rule.type) {
      errors.push({
        field,
        rule: 'type',
        message: `Field "${field}" must be of type "${rule.type}" (got "${actualType}")`,
      });
      continue;
    }

    if (Array.isArray(rule.enum) && rule.enum.length > 0 && !enumContains(rule.enum, value)) {
      errors.push({
        field,
        rule: 'enum',
        message: `Field "${field}" must be one of: ${rule.enum.join(', ')}`,
      });
    }
  }

  return {
    status: errors.length === 0 ? 'valid' : 'invalid',
    errors,
  };
}
