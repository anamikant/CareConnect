import { createAuditService } from './audit.service.js';

export { toAuditDto } from './audit.service.js';

/** Public API of the audit module. Its read endpoint arrives with the admin backend (T5.2). */
export function createAuditModule(deps) {
  return { service: createAuditService(deps) };
}

/** `{ ip, userAgent }` of a request, for audit entries. */
export function auditRequest(req) {
  return { ip: req.ip, userAgent: req.get('user-agent') };
}
