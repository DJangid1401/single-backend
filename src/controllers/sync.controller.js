import {
  applySionaStatusToSource,
  pushStepUpdateInSiona,
  receiveExternalOrderInSiona,
  sendOrderToSiona,
} from "../services/sync.service.js";
import { renderError, renderJson } from "../views/apiResponse.js";

function badRequest(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export async function sendOrderToSionaHandler(req, res) {
  const body = req.body || {};
  const source_company = body.source_company || body.company;
  if (!source_company) {
    return renderError(res, 400, "source_company is required (VILAANO, SWATI, or SUDHI)");
  }
  if (!["VILAANO", "SWATI", "SUDHI"].includes(String(source_company).toUpperCase())) {
    throw badRequest("source_company must be VILAANO, SWATI, or SUDHI");
  }
  if (!body.order_id || typeof body.order_id !== "string") {
    throw badRequest("order_id is required");
  }
  const result = await sendOrderToSiona({ source_company, order_id: body.order_id.trim() });
  return renderJson(res, result);
}

export async function receiveExternalOrderHandler(req, res) {
  const result = await receiveExternalOrderInSiona(req.body);
  return renderJson(res, result);
}

export async function pushStepUpdateHandler(req, res) {
  const body = req.body || {};
  if (!body.production_order_id || typeof body.production_order_id !== "string") {
    throw badRequest("production_order_id is required");
  }
  const completed_step = Number(body.completed_step);
  if (!Number.isInteger(completed_step) || completed_step < 1 || completed_step > 8) {
    throw badRequest("completed_step must be an integer between 1 and 8");
  }
  const result = await pushStepUpdateInSiona({
    production_order_id: body.production_order_id.trim(),
    completed_step,
    step_label: body.step_label,
    status: body.status,
    produced_qty: body.produced_qty !== undefined ? Number(body.produced_qty) : undefined,
    dispatched_qty: body.dispatched_qty !== undefined ? Number(body.dispatched_qty) : undefined,
  });
  return renderJson(res, result);
}

export async function receiveSionaStatusHandler(req, res) {
  const result = await applySionaStatusToSource(req.params.company, req.body);
  if (result.error) return renderJson(res, result, 404);
  return renderJson(res, { success: true, ...result });
}
