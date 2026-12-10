import { ValidationError } from '../errors/index.js';

const PARTS = ['params', 'query', 'body'];

/** Zod issues → `[{ path, message }]` with the request part first, e.g. `body.email`. */
export function formatIssues(part, issues) {
  return issues.map((issue) => ({
    path: [part, ...issue.path].join('.'),
    message: issue.message,
  }));
}

/**
 * Validates `req.params`, `req.query` and `req.body` against Zod schemas (plan §8.2).
 * Object schemas strip unknown keys, so handlers only ever see declared fields. The parsed values
 * go to `req.valid.{params,query,body}`; controllers read only from there.
 *
 * @param {{ params?: import('zod').ZodType, query?: import('zod').ZodType, body?: import('zod').ZodType }} schemas
 */
export function validate(schemas) {
  const unknown = Object.keys(schemas).filter((key) => !PARTS.includes(key));
  if (unknown.length)
    throw new TypeError(`validate(): unknown request parts ${unknown.join(', ')}`);

  return async function validateMiddleware(req, _res, next) {
    const valid = { ...req.valid };
    const details = [];
    for (const part of PARTS) {
      const schema = schemas[part];
      if (!schema) continue;
      const input = part === 'body' ? (req.body ?? {}) : req[part];
      const result = await schema.safeParseAsync(input);
      if (result.success) valid[part] = result.data;
      else details.push(...formatIssues(part, result.error.issues));
    }
    if (details.length) return next(new ValidationError(details));
    req.valid = valid;
    return next();
  };
}
