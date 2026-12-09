import { fileTypeFromBuffer } from 'file-type';
import multer from 'multer';
import { MAX_UPLOAD_BYTES } from '../../config/constants.js';
import { BadRequestError, PayloadTooLargeError, ValidationError } from '../errors/index.js';

/**
 * Multipart upload handling (plan A9, §8.2). Files stay in memory (never on disk unchecked), are
 * limited in size and count, and are identified by their **magic bytes**, never by the file name
 * or the client's Content-Type. A `.exe` renamed to `.jpg` is rejected.
 *
 * Usage: `router.post('/x', ...upload({ photo: { kinds: ['image'], required: true } }), handler)`.
 * Accepted files land on `req.uploads[field] = { buffer, mime, ext, size }`.
 */

const KINDS = {
  image: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' },
  pdf: { pdf: 'application/pdf' },
};

function allowedFor(kinds) {
  return Object.assign({}, ...kinds.map((kind) => KINDS[kind]));
}

function mapMulterError(err) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return new PayloadTooLargeError('The file is too large', { code: 'FILE_TOO_LARGE' });
    }
    return new BadRequestError('The upload is not valid', { code: 'INVALID_UPLOAD' });
  }
  return err;
}

/**
 * @param {Record<string, { kinds: Array<'image' | 'pdf'>, required?: boolean }>} fields
 * @param {object} [options]
 * @param {number} [options.maxBytes] Per-file limit (default 5 MB).
 */
export function upload(fields, { maxBytes = MAX_UPLOAD_BYTES } = {}) {
  const names = Object.keys(fields);
  const parser = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: names.length,
      fields: 30,
      fieldSize: 16 * 1024,
      parts: 40,
    },
  }).fields(names.map((name) => ({ name, maxCount: 1 })));

  function parse(req, res, next) {
    parser(req, res, (err) => next(err ? mapMulterError(err) : undefined));
  }

  async function verify(req, _res, next) {
    const uploads = {};
    const details = [];
    for (const [name, rule] of Object.entries(fields)) {
      const file = req.files?.[name]?.[0];
      if (!file) {
        if (rule.required) details.push({ path: `files.${name}`, message: 'A file is required' });
        continue;
      }
      const detected = await fileTypeFromBuffer(file.buffer);
      const allowed = allowedFor(rule.kinds);
      if (!detected || allowed[detected.ext] !== detected.mime) {
        details.push({
          path: `files.${name}`,
          message: `Unsupported file type; allowed: ${Object.keys(allowed).join(', ')}`,
        });
        continue;
      }
      uploads[name] = {
        buffer: file.buffer,
        mime: detected.mime,
        ext: detected.ext,
        size: file.size,
      };
    }
    delete req.files;
    if (details.length) return next(new ValidationError(details));
    req.uploads = uploads;
    return next();
  }

  return [parse, verify];
}
