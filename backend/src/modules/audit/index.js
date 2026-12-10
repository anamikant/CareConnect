import { createAuditRouter } from './audit.routes.js';
import { createAuditService } from './audit.service.js';

export { toAuditDto } from './audit.service.js';

/** Public API of the audit module. */
export function createAuditModule(deps) {
  const service = createAuditService(deps);
  return { service, createRouter: (guards) => createAuditRouter({ service, guards }) };
}

/** `{ ip, userAgent }` of a request, for audit entries. */
export function auditRequest(req) {
  return { ip: req.ip, userAgent: req.get('user-agent') };
}
