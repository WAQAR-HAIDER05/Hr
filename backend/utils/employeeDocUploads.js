/**
 * Employee document files under uploads/employees/{companyId}/{employeeId}/
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const EMPLOYEE_ROOT = path.join(UPLOAD_ROOT, 'employees');
const MAX_FILE_BYTES = 8 * 1024 * 1024;

const DOC_SLOTS = [
  'passport',
  'nationalId',
  'visa',
  'workPermit',
  'medicalInsuranceCard',
  'noCriminalRecord',
  'cv',
  'educationCertificates',
  'employmentCertificates',
  'otherCertificates',
  'familyBook',
  'bankDetails',
];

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

const employeeDocUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter(req, file, cb) {
    if (!isAllowedFile(file)) {
      return cb(new Error('Only PDF or image files are allowed'));
    }
    return cb(null, true);
  },
});

function absoluteEmployeeDocPath(relativePath) {
  const normalized = path.normalize(String(relativePath || '')).replace(/^([/\\])+/, '');
  const full = path.join(UPLOAD_ROOT, normalized);
  if (!full.startsWith(UPLOAD_ROOT)) {
    throw new Error('Invalid document path');
  }
  return full;
}

function emptyDocSlot() {
  return { name: '', size: 0, type: '', path: '' };
}

function normalizeDocSlot(raw) {
  if (!raw) return emptyDocSlot();
  if (typeof raw === 'string') {
    const name = String(raw).trim();
    return name ? { name, size: 0, type: '', path: '' } : emptyDocSlot();
  }
  if (typeof raw === 'object') {
    return {
      name: String(raw.name || '').trim(),
      size: Number(raw.size) || 0,
      type: String(raw.type || '').trim(),
      path: String(raw.path || '').trim(),
    };
  }
  return emptyDocSlot();
}

function deleteEmployeeDocFile(doc) {
  const slot = normalizeDocSlot(doc);
  if (!slot.path) return;
  try {
    const full = absoluteEmployeeDocPath(slot.path);
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch {
    // ignore missing / invalid paths
  }
}

function saveEmployeeDocFile({ companyId, employeeId, slot, file }) {
  if (!DOC_SLOTS.includes(slot)) {
    throw new Error('Unknown document type');
  }
  if (!file) {
    throw new Error('Choose a file to upload');
  }

  const dir = path.join(EMPLOYEE_ROOT, String(companyId), String(employeeId));
  ensureDir(dir);

  const original = safeFileName(file.originalname);
  const stored = `${slot}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${original}`;
  const absolute = path.join(dir, stored);
  fs.writeFileSync(absolute, file.buffer);

  return {
    name: original,
    size: file.size || file.buffer?.length || 0,
    type: file.mimetype || '',
    path: path.join('employees', String(companyId), String(employeeId), stored).split(path.sep).join('/'),
  };
}

module.exports = {
  DOC_SLOTS,
  employeeDocUpload,
  saveEmployeeDocFile,
  deleteEmployeeDocFile,
  absoluteEmployeeDocPath,
  normalizeDocSlot,
  emptyDocSlot,
  MAX_FILE_BYTES,
};
