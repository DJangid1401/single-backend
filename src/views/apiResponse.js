export function renderJson(res, payload, statusCode = 200) {
  return res.status(statusCode).json(payload);
}

export function renderCreated(res, payload) {
  return res.status(201).json(payload);
}

export function renderList(res, items, total, limit, skip) {
  return res.status(200).json({ items, total, limit, skip });
}

export function renderError(res, statusCode, error, message, details = undefined) {
  return res.status(statusCode).json({
    error,
    ...(message ? { message } : {}),
    ...(details ? { details } : {}),
  });
}
