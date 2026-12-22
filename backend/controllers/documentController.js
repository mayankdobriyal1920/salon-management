const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { validateDocument, validateFolder } = require('../utils/documentValidation');
const { uploadDocument, deleteFileByUrl } = require('../utils/storage');

function salonId(req) {
  return req.user.salon_id;
}

const DOC_COLUMNS = `d.id, d.folder_id, d.staff_id, d.name, d.category, d.person,
                        d.file_type, d.file_url, d.mime_type, d.size_bytes,
                        to_char(d.expiry_date, 'YYYY-MM-DD') AS expiry_date,
                        to_char(d.created_at, 'YYYY-MM-DD') AS uploaded`;

function statusOf(expiry) {
  if (!expiry) return 'Active';
  const days = Math.ceil((new Date(`${expiry}T12:00:00`).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return 'Expired';
  if (days <= 30) return 'Expiring Soon';
  return 'Active';
}

function serializeDocument(row) {
  return {
    id: String(row.id),
    folderId: row.folder_id == null ? null : String(row.folder_id),
    staffId: row.staff_id == null ? null : String(row.staff_id),
    name: row.name,
    category: row.category,
    person: row.person,
    fileType: row.file_type,
    fileUrl: row.file_url,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    expiryDate: row.expiry_date,
    uploaded: row.uploaded,
    status: statusOf(row.expiry_date),
  };
}

async function serializeState(id) {
  const [docs, folders] = await Promise.all([
    query(
      `SELECT ${DOC_COLUMNS} FROM staff_documents d
        WHERE d.salon_id = $1 ORDER BY d.created_at DESC, d.id DESC`,
      [id],
    ),
    query(
      `SELECT id, name, to_char(created_at, 'YYYY-MM-DD') AS created_at
         FROM document_folders WHERE salon_id = $1 ORDER BY name`,
      [id],
    ),
  ]);
  return {
    documents: docs.rows.map(serializeDocument),
    folders: folders.rows.map((row) => ({
      id: String(row.id), name: row.name, createdAt: row.created_at,
    })),
  };
}

/** GET /api/v1/documents — documents + folders. */
async function list(req, res) {
  res.json(await serializeState(salonId(req)));
}

/** POST /api/v1/documents — multipart: `file` + metadata; uploads to R2 first. */
async function create(req, res) {
  const id = salonId(req);
  const input = validateDocument(req.body, req.file);
  if (!req.file) {
    throw new ApiError(400, 'Choose a file to upload.', {
      code: 'FILE_REQUIRED',
      fieldErrors: { file: 'Choose a file to upload.' },
    });
  }

  // Validate optional FK references before uploading to R2.
  if (input.folderId) {
    const { rows } = await query(
      'SELECT 1 FROM document_folders WHERE id = $1 AND salon_id = $2',
      [input.folderId, id],
    );
    if (!rows[0]) throw new ApiError(400, 'Invalid folder.', { code: 'VALIDATION_ERROR', fieldErrors: { folderId: 'Invalid folder.' } });
  }
  if (input.staffId) {
    const { rows } = await query(
      'SELECT 1 FROM staff WHERE id = $1 AND salon_id = $2',
      [input.staffId, id],
    );
    if (!rows[0]) throw new ApiError(400, 'Invalid staff member.', { code: 'VALIDATION_ERROR', fieldErrors: { staffId: 'Invalid staff member.' } });
  }

  const uploaded = await uploadDocument({
    folder: 'documents',
    salonId: id,
    buffer: req.file.buffer,
    mimeType: req.file.mimetype,
    originalName: req.file.originalname,
  });

  const { rows } = await query(
    `INSERT INTO staff_documents
       (salon_id, folder_id, staff_id, name, category, person,
        file_type, file_url, file_key, mime_type, size_bytes, expiry_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING id`,
    [id, input.folderId ?? null, input.staffId ?? null, input.name,
      input.category, input.person, input.fileType, uploaded.url, uploaded.key,
      input.mimeType, input.sizeBytes, input.expiryDate ?? null],
  );

  res.status(201).json({ id: String(rows[0].id), ...(await serializeState(id)) });
}

/** PATCH /api/v1/documents/:id — edit metadata and/or replace the file. */
async function update(req, res) {
  const docId = Number(req.params.id);
  if (!Number.isInteger(docId) || docId <= 0) {
    throw new ApiError(400, 'Invalid document id.', { code: 'INVALID_DOCUMENT_ID' });
  }
  const id = salonId(req);
  const { rows: existingRows } = await query(
    'SELECT * FROM staff_documents WHERE id = $1 AND salon_id = $2',
    [docId, id],
  );
  const existing = existingRows[0];
  if (!existing) throw new ApiError(404, 'Document not found.', { code: 'DOCUMENT_NOT_FOUND' });

  const input = validateDocument(req.body, req.file);
  const sets = [];
  const values = [];
  const set = (column, value) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  for (const [key, column] of Object.entries({
    name: 'name', category: 'category', person: 'person',
    folderId: 'folder_id', staffId: 'staff_id', expiryDate: 'expiry_date',
    fileType: 'file_type', mimeType: 'mime_type', sizeBytes: 'size_bytes',
  })) {
    if (key in input) set(column, input[key]);
  }
  let uploaded = null;
  if (req.file) {
    uploaded = await uploadDocument({
      folder: 'documents',
      salonId: id,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
    });
    set('file_url', uploaded.url);
    set('file_key', uploaded.key);
  }
  if (sets.length) {
    values.push(docId, id);
    await query(
      `UPDATE staff_documents SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${values.length - 1} AND salon_id = $${values.length}`,
      values,
    );
    if (uploaded) await deleteFileByUrl(existing.file_url);
  }
  res.json(await serializeState(id));
}

/** DELETE /api/v1/documents/:id — deletes row + R2 object. */
async function remove(req, res) {
  const docId = Number(req.params.id);
  if (!Number.isInteger(docId) || docId <= 0) {
    throw new ApiError(400, 'Invalid document id.', { code: 'INVALID_DOCUMENT_ID' });
  }
  const id = salonId(req);
  const { rows } = await query(
    'SELECT file_url FROM staff_documents WHERE id = $1 AND salon_id = $2',
    [docId, id],
  );
  if (!rows[0]) throw new ApiError(404, 'Document not found.', { code: 'DOCUMENT_NOT_FOUND' });
  await query('DELETE FROM staff_documents WHERE id = $1 AND salon_id = $2', [docId, id]);
  await deleteFileByUrl(rows[0].file_url);
  res.json(await serializeState(id));
}

/** POST /api/v1/documents/folders — create a folder. */
async function createFolder(req, res) {
  const input = validateFolder(req.body);
  const id = salonId(req);
  const { rows } = await query(
    `INSERT INTO document_folders (salon_id, name) VALUES ($1, $2) RETURNING id`,
    [id, input.name],
  );
  res.status(201).json({ id: String(rows[0].id), ...(await serializeState(id)) });
}

/** DELETE /api/v1/documents/folders/:id */
async function removeFolder(req, res) {
  const folderId = Number(req.params.id);
  if (!Number.isInteger(folderId) || folderId <= 0) {
    throw new ApiError(400, 'Invalid folder id.', { code: 'INVALID_FOLDER_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM document_folders WHERE id = $1 AND salon_id = $2',
    [folderId, salonId(req)],
  );
  if (!rowCount) throw new ApiError(404, 'Folder not found.', { code: 'FOLDER_NOT_FOUND' });
  res.json(await serializeState(salonId(req)));
}

module.exports = { list, create, update, remove, createFolder, removeFolder };