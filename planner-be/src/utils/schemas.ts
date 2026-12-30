import Joi from 'joi';

/** The shapes every route shares. Text is trimmed; anything not listed is refused. */
export const id = Joi.string().hex().length(24);
export const date = Joi.string().pattern(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);
export const time = Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/);
export const color = Joi.string().pattern(/^#([0-9a-f]{6}|[0-9a-f]{8})$/i);
export const username = Joi.string()
  .trim()
  .lowercase()
  .pattern(/^[a-z0-9._-]{2,60}$/);
export const text = (max: number) => Joi.string().trim().max(max);
export const idParam = Joi.object({ id: id.required() });
/** "a,b,c" in the address -> a list of ids. */
export const idList = Joi.string().custom((v: string, h) => {
  const ids = v.split(',').filter(Boolean);
  return ids.length <= 200 && ids.every((i) => /^[0-9a-f]{24}$/.test(i)) ? ids : h.error('any.invalid');
});
export const range = Joi.object({ from: date.required(), to: date.required(), teams: idList });
export { Joi };
