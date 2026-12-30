import { Types } from 'mongoose';

/** Database document -> plain answer: ids are text under `id`, no internal fields. */
// It takes any document; the caller knows the type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const toDto = (value: unknown): any => {
  if (value instanceof Types.ObjectId) return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toDto);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      if (key === '__v') continue;
      out[key === '_id' ? 'id' : key] = toDto(v);
    }
    return out;
  }
  return value;
};
