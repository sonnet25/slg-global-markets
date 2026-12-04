import { sendJson } from './_lib/http.js';
import { addContentItem, deleteContentItem, getAllContent } from './_lib/store.js';

function isAuthorized(req) {
  const secret = process.env.ADMIN_PANEL_SECRET;
  if (!secret) return false;
  const provided = req.headers['x-admin-secret'] || '';
  return provided === secret;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const { data, persistence } = await getAllContent();
    return sendJson(res, 200, { persistence, ...data }, 5);
  }

  if (!isAuthorized(req)) {
    return sendJson(res, 401, {
      error: 'Unauthorized. Provide valid ADMIN_PANEL_SECRET in x-admin-secret header.'
    });
  }

  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const { bucket, payload } = body;

      if (!['articles', 'strategies', 'quizzes', 'seminars'].includes(bucket)) {
        return sendJson(res, 400, { error: 'Invalid content bucket.' });
      }
      if (!payload || typeof payload !== 'object') {
        return sendJson(res, 400, { error: 'Missing content payload.' });
      }

      const result = await addContentItem(bucket, payload);
      return sendJson(res, 201, { ok: true, ...result });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'DELETE') {
    const id = req.query?.id || req.body?.id;
    if (!id) return sendJson(res, 400, { error: 'Missing item id.' });
    const removed = await deleteContentItem(String(id));
    return sendJson(res, removed ? 200 : 404, { ok: removed, id });
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}
