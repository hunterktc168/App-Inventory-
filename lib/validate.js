'use strict';

function validateEntryPayload(body) {
  const { name, type, purpose, stack } = body ?? {};
  const errors = [];
  if (typeof name !== 'string' || !name.trim()) errors.push('name is required');
  if (typeof type !== 'string' || !type.trim()) errors.push('type is required');
  if (typeof purpose !== 'string' || !purpose.trim()) errors.push('purpose is required');
  if (stack !== undefined && !Array.isArray(stack)) errors.push('stack must be an array of strings');
  if (Array.isArray(stack) && stack.some((s) => typeof s !== 'string')) {
    errors.push('stack must contain only strings');
  }
  if (errors.length) return { errors };

  return {
    value: {
      name: name.trim(),
      type: type.trim(),
      purpose: purpose.trim(),
      stack: (stack ?? []).map((s) => s.trim()).filter(Boolean)
    }
  };
}

module.exports = { validateEntryPayload };
