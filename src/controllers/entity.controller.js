import { COMPANY_KEYS, normalizeCompanyKey } from "../config/env.js";
import { getCompanyModels } from "../models/index.js";
import { renderCreated, renderError, renderJson, renderList } from "../views/apiResponse.js";

const DASHBOARD_PRIMARY_ENTITIES = new Set(["Company", "CompanyAppLinks", "Task"]);
const DASHBOARD_VILAANO_ENTITIES = new Set(["CustomerLead", "CustomerActivity"]);
const DASHBOARD_COMPANY_SCOPED = new Set([
  "Product",
  "InwardBatch",
  "QRBagUnit",
  "MovementLog",
  "QRSettings",
]);

function parseSort(sortParam) {
  if (!sortParam) return { created_date: -1 };
  if (typeof sortParam === "object" && !Array.isArray(sortParam)) return sortParam;
  const sortStr = String(sortParam).trim();
  if (!sortStr) return { created_date: -1 };
  const dir = sortStr.startsWith("-") ? -1 : 1;
  const field = sortStr.replace(/^-/, "");
  return { [field]: dir };
}

function parseQueryFilter(query) {
  const { sort, limit, skip, filter, where, ...rest } = query;
  let parsedWhere = {};
  const rawFilter = where || filter;
  if (rawFilter) {
    parsedWhere = typeof rawFilter === "string" ? JSON.parse(rawFilter) : rawFilter;
  }
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined || v === "") continue;
    if (v === "true") parsedWhere[k] = true;
    else if (v === "false") parsedWhere[k] = false;
    else parsedWhere[k] = v;
  }
  return {
    where: parsedWhere,
    sort: parseSort(sort),
    limit: Math.min(Number(limit || 200), 1000),
    skip: Math.max(Number(skip || 0), 0),
  };
}

function resolveModel(companyParam, entityName, companyCodeHint = null) {
  const companyNorm = String(companyParam || "").trim().toLowerCase();

  if (companyNorm === "dashboard") {
    if (DASHBOARD_PRIMARY_ENTITIES.has(entityName)) {
      return { single: true, model: getCompanyModels("siona")[entityName] };
    }
    if (DASHBOARD_VILAANO_ENTITIES.has(entityName)) {
      return { single: true, model: getCompanyModels("vilaano")[entityName] };
    }
    if (DASHBOARD_COMPANY_SCOPED.has(entityName)) {
      const modelKey = entityName === "Product" ? "QrProduct" : entityName;
      const hint = normalizeCompanyKey(companyCodeHint);
      if (hint) {
        return { single: true, model: getCompanyModels(hint)[modelKey] };
      }
      return {
        single: false,
        models: COMPANY_KEYS.map((key) => ({ key, model: getCompanyModels(key)[modelKey] })),
      };
    }
    return null;
  }

  const companyKey = normalizeCompanyKey(companyNorm);
  if (!companyKey) return null;
  const models = getCompanyModels(companyKey);
  if (!models[entityName]) return null;
  return { single: true, model: models[entityName] };
}

function resolveNotFound(res, company, entity) {
  return renderError(
    res,
    404,
    "Unknown Company or Entity",
    `Entity "${entity}" is not available under "${company}"`,
  );
}

function sortItemsInMemory(items, sortObj) {
  const entries = Object.entries(sortObj);
  if (!entries.length) return items;
  const [field, dir] = entries[0];
  return [...items].sort((a, b) => {
    const av = a?.[field] ?? "";
    const bv = b?.[field] ?? "";
    if (av < bv) return -1 * dir;
    if (av > bv) return 1 * dir;
    return 0;
  });
}

export async function listEntities(req, res) {
  const { company, entity } = req.params;
  const { where, sort, limit, skip } = parseQueryFilter(req.query);
  const resolved = resolveModel(company, entity, where.company_code);
  if (!resolved) return resolveNotFound(res, company, entity);

  if (resolved.single) {
    const [items, total] = await Promise.all([
      resolved.model.find(where).sort(sort).skip(skip).limit(limit),
      resolved.model.countDocuments(where),
    ]);
    return renderList(res, items.map((d) => d.toJSON()), total, limit, skip);
  }

  const perDb = await Promise.all(
    resolved.models.map(({ model }) => model.find(where).sort(sort).limit(limit)),
  );
  const merged = sortItemsInMemory(
    perDb.flat().map((d) => d.toJSON()),
    sort,
  );
  return renderList(res, merged.slice(skip, skip + limit), merged.length, limit, skip);
}

export async function filterEntities(req, res) {
  const { company, entity } = req.params;
  const where = req.body?.where || req.body?.filter || {};
  const sort = parseSort(req.body?.sort);
  const limit = Math.min(Number(req.body?.limit || 200), 1000);
  const skip = Math.max(Number(req.body?.skip || 0), 0);

  const resolved = resolveModel(company, entity, where.company_code);
  if (!resolved) return resolveNotFound(res, company, entity);

  if (resolved.single) {
    const [items, total] = await Promise.all([
      resolved.model.find(where).sort(sort).skip(skip).limit(limit),
      resolved.model.countDocuments(where),
    ]);
    return renderList(res, items.map((d) => d.toJSON()), total, limit, skip);
  }

  const perDb = await Promise.all(
    resolved.models.map(({ model }) => model.find(where).sort(sort).limit(limit)),
  );
  const merged = sortItemsInMemory(
    perDb.flat().map((d) => d.toJSON()),
    sort,
  );
  return renderList(res, merged.slice(skip, skip + limit), merged.length, limit, skip);
}

export async function countEntities(req, res) {
  const { company, entity } = req.params;
  const where = req.method === "POST"
    ? (req.body?.where || req.body?.filter || req.body || {})
    : parseQueryFilter(req.query).where;
  const resolved = resolveModel(company, entity, where.company_code);
  if (!resolved) return resolveNotFound(res, company, entity);

  if (resolved.single) {
    const count = await resolved.model.countDocuments(where);
    return renderJson(res, { count });
  }
  const counts = await Promise.all(resolved.models.map(({ model }) => model.countDocuments(where)));
  return renderJson(res, { count: counts.reduce((sum, c) => sum + c, 0) });
}

export async function aggregateEntities(req, res) {
  const { company, entity } = req.params;
  const where = req.body?.where || req.body?.filter || req.body?.query || {};
  const sumField = req.body?.sum || "weight_kg";
  const groupBy = req.body?.groupBy || null;
  const resolved = resolveModel(company, entity, where.company_code);
  if (!resolved) return resolveNotFound(res, company, entity);

  const runAgg = async (model) => {
    const groupId = groupBy ? `$${groupBy}` : null;
    const rows = await model.aggregate([
      { $match: where },
      { $group: { _id: groupId, count: { $sum: 1 }, total: { $sum: { $ifNull: [`$${sumField}`, 0] } } } },
    ]);
    if (groupBy) {
      return {
        rows: rows.map((r) => ({ [groupBy]: r._id, count: r.count, total: r.total })),
        count: rows.reduce((s, r) => s + r.count, 0),
        total: rows.reduce((s, r) => s + r.total, 0),
      };
    }
    return { count: rows[0]?.count || 0, total: rows[0]?.total || 0, rows: [] };
  };

  if (resolved.single) {
    const result = await runAgg(resolved.model);
    return renderJson(res, { ...result, field: sumField });
  }

  const perDb = await Promise.all(resolved.models.map(({ model }) => runAgg(model)));
  const mergedRowsMap = new Map();
  if (groupBy) {
    for (const part of perDb) {
      for (const r of part.rows) {
        const key = r[groupBy];
        const prev = mergedRowsMap.get(key) || { [groupBy]: key, count: 0, total: 0 };
        prev.count += r.count;
        prev.total += r.total;
        mergedRowsMap.set(key, prev);
      }
    }
  }
  return renderJson(res, {
    rows: Array.from(mergedRowsMap.values()),
    count: perDb.reduce((s, r) => s + r.count, 0),
    total: Math.round(perDb.reduce((s, r) => s + r.total, 0) * 100) / 100,
    field: sumField,
  });
}

export async function deleteManyEntities(req, res) {
  const { company, entity } = req.params;
  const where = req.body?.where || req.body?.filter || req.body || {};
  const resolved = resolveModel(company, entity, where.company_code);
  if (!resolved) return resolveNotFound(res, company, entity);

  if (resolved.single) {
    const result = await resolved.model.deleteMany(where);
    return renderJson(res, { success: true, deletedCount: result.deletedCount || 0 });
  }
  const results = await Promise.all(resolved.models.map(({ model }) => model.deleteMany(where)));
  return renderJson(res, {
    success: true,
    deletedCount: results.reduce((s, r) => s + (r.deletedCount || 0), 0),
  });
}

export async function bulkCreateEntities(req, res) {
  const { company, entity } = req.params;
  const rows = Array.isArray(req.body) ? req.body : req.body?.items;
  if (!Array.isArray(rows) || !rows.length) {
    return renderError(res, 400, "Expected non-empty array of records");
  }
  const resolved = resolveModel(company, entity, rows[0]?.company_code);
  if (!resolved || !resolved.single) {
    return renderError(res, 400, "Specify company or company_code for bulk create");
  }

  const created = await resolved.model.insertMany(rows, { ordered: true });
  return renderCreated(res, { items: created.map((d) => d.toJSON()), count: created.length });
}

export async function bulkUpdateEntities(req, res) {
  const { company, entity } = req.params;
  const updates = Array.isArray(req.body) ? req.body : req.body?.items;
  if (!Array.isArray(updates) || !updates.length) {
    return renderError(res, 400, "Expected non-empty array of { id, ...patch }");
  }
  const hint = updates[0]?.company_code || req.query.company_code;
  const resolved = resolveModel(company, entity, hint);
  if (!resolved || !resolved.single) {
    return renderError(res, 400, "Specify company or company_code for bulk update");
  }

  const updated = [];
  for (const item of updates) {
    const { id, _id, ...patch } = item;
    const targetId = id || _id;
    if (!targetId) continue;
    const doc = await resolved.model.findByIdAndUpdate(
      targetId,
      { $set: patch },
      { new: true, runValidators: true },
    );
    if (doc) updated.push(doc.toJSON());
  }
  return renderJson(res, { items: updated, count: updated.length });
}

export async function getEntityById(req, res) {
  const { company, entity, id } = req.params;
  const resolved = resolveModel(company, entity, req.query.company_code);
  if (!resolved) return resolveNotFound(res, company, entity);

  if (resolved.single) {
    const doc = await resolved.model.findById(id);
    if (!doc) return renderError(res, 404, `${entity} not found`);
    return renderJson(res, doc.toJSON());
  }

  for (const { model } of resolved.models) {
    const doc = await model.findById(id);
    if (doc) return renderJson(res, doc.toJSON());
  }
  return renderError(res, 404, `${entity} not found`);
}

export async function createEntity(req, res) {
  const { company, entity } = req.params;
  const resolved = resolveModel(company, entity, req.body?.company_code);
  if (!resolved || !resolved.single) {
    return renderError(res, 400, "Specify company or company_code to create a record");
  }

  const created = await resolved.model.create(req.body);
  return renderCreated(res, created.toJSON());
}

export async function updateEntity(req, res) {
  const { company, entity, id } = req.params;
  const resolved = resolveModel(company, entity, req.body?.company_code || req.query.company_code);
  if (!resolved) return resolveNotFound(res, company, entity);

  if (resolved.single) {
    const doc = await resolved.model.findByIdAndUpdate(
      id,
      { $set: req.body },
      { new: true, runValidators: true },
    );
    if (!doc) return renderError(res, 404, `${entity} not found`);
    return renderJson(res, doc.toJSON());
  }

  for (const { model } of resolved.models) {
    const doc = await model.findByIdAndUpdate(
      id,
      { $set: req.body },
      { new: true, runValidators: true },
    );
    if (doc) return renderJson(res, doc.toJSON());
  }
  return renderError(res, 404, `${entity} not found`);
}

export async function deleteEntity(req, res) {
  const { company, entity, id } = req.params;
  const resolved = resolveModel(company, entity, req.query.company_code);
  if (!resolved) return resolveNotFound(res, company, entity);

  if (resolved.single) {
    const doc = await resolved.model.findByIdAndDelete(id);
    if (!doc) return renderError(res, 404, `${entity} not found`);
    return renderJson(res, { success: true, id });
  }

  for (const { model } of resolved.models) {
    const doc = await model.findByIdAndDelete(id);
    if (doc) return renderJson(res, { success: true, id });
  }
  return renderError(res, 404, `${entity} not found`);
}
