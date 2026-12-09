/**
 * Response helpers that enforce the API shape `{ data, meta? }` (plan §7).
 * Controllers use these instead of calling `res.json` directly.
 */

function body(data, meta) {
  return meta === undefined ? { data } : { data, meta };
}

export function ok(res, data, meta) {
  return res.status(200).json(body(data, meta));
}

export function created(res, data, meta) {
  return res.status(201).json(body(data, meta));
}

export function accepted(res, data = null, meta) {
  return res.status(202).json(body(data, meta));
}

export function noContent(res) {
  return res.status(204).end();
}
