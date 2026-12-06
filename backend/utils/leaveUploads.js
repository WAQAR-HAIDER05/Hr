/**
 * Save leave attachment files under uploads/leave/{companyId}/{leaveId}/
 * and build DB attachment records (original name + relative path).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const LEAVE_ROOT = path.join(UPLOAD_ROOT, 'leave');
const MAX_FILES = 5;
const MAX_FILE_BYTES = 8 * 1024 * 1024;

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeFileName(originalName) {
  const base = path.basename(String(originalName || 'file'))
    .replace(/[^\w.\-()+ ]+/g, '_')
    .slice(0, 100);
  return base || 'file';
}

function isAllowedFile(file) {
  if (ALLOWED_MIME.has(file.mimetype)) return true;
  return /\.(pdf|png|jpe?g|webp|gif)$/i.test(file.originalname || '');
}

const leaveUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES },
  fileFilter(req, file, cb) {
    if (!isAllowedFile(file)) {
      return cb(new Error('Only PDF or image files are allowed'));
    }
    return cb(null, true);
  },
});

/** Absolute path on disk for a stored relative attachment path. */
function absoluteLeavePath(relativePath) {
  const normalized = path.normalize(String(relativePath || '')).replace(/^([/\\])+/, '');
  const full = path.join(UPLOAD_ROOT, normalized);
  if (!full.startsWith(UPLOAD_ROOT)) {
    throw new Error('Invalid attachment path');
  }
  return full;
}

/**
 * Write uploaded multer files for a leave request.
 * Returns attachment docs: { name, size, type, path }.
 */
function saveLeaveFiles({ companyId, leaveId, files }) {
  const list = Array.isArray(files) ? files.slice(0, MAX_FILES) : [];
  if (!list.length) return [];

  const dir = path.join(LEAVE_ROOT, String(companyId), String(leaveId));
  ensureDir(dir);

  return list.map((file) => {
    const original = safeFileName(file.originalname);
    const stored = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${original}`;
    const absolute = path.join(dir, stored);
    fs.writeFileSync(absolute, file.buffer);
    return {
      name: original,
      size: file.size || file.buffer?.length || 0,
      type: file.mimetype || '',
      path: path.join('leave', String(companyId), String(leaveId), stored).split(path.sep).join('/'),
    };
  });
}

/** Delete stored files for attachment records (best-effort). */
function deleteLeaveFiles(attachments) {
  for (const item of attachments || []) {
    if (!item?.path) continue;
    try {
      const full = absoluteLeavePath(item.path);
      if (fs.existsSync(full)) fs.unlinkSync(full);
    } catch {
      // ignore missing / invalid paths
    }
  }
}

module.exports = {
  leaveUpload,
  saveLeaveFiles,
  deleteLeaveFiles,
  absoluteLeavePath,
  UPLOAD_ROOT,
  MAX_FILES,
};
