import { getCompanyModels } from "../models/index.js";
import { store } from "../store/index.js";

const STEP_LABELS = {
  1: "Raw Material Issue",
  2: "Machine Setup & Moulding",
  3: "Production Run",
  4: "QC-1 Inspection",
  5: "Finishing / Assembly",
  6: "Packing & Bagging",
  7: "QC-2 Final Approval",
  8: "Dispatched to Party",
};

const COMPANY_TO_BRAND = {
  VILAANO: "Vilaano",
  SWATI: "Swati Enterprise",
  SUDHI: "Sudhi Impex",
};

const SIONA_TO_VILAANO_STATUS = {
  Pending: "In Production",
  "In Production": "In Production",
  "QC Pending": "QC Pending",
  "In Transit": "Dispatched",
  Completed: "Completed",
};

const SIONA_TO_SWATI_STATUS = {
  Pending: "In Production",
  "In Production": "In Production",
  "QC Pending": "QC Pending",
  "In Transit": "Dispatched",
  Completed: "Completed",
};

const SIONA_TO_SUDHI_STATUS = {
  Pending: "In Production",
  "In Production": "In Production",
  "QC Pending": "In Production",
  "In Transit": "In Transit",
  Completed: "Completed",
};

export async function receiveExternalOrderInSiona(payload) {
  const { ProductionOrder } = getCompanyModels("siona");
  const sourceCompany = String(payload.source_company || "VILAANO").toUpperCase();
  const mappedBrand = COMPANY_TO_BRAND[sourceCompany] || "Vilaano";

  const existing = await ProductionOrder.findOne({
    external_order_id: String(payload.external_order_id || ""),
    source_company: sourceCompany,
    order_no: payload.order_no,
  });

  if (existing) {
    return { success: true, siona_order_id: existing.id, duplicate: true };
  }

  const created = await ProductionOrder.create({
    order_no: payload.order_no,
    source_company: sourceCompany,
    external_order_id: String(payload.external_order_id || ""),
    brand: mappedBrand,
    customer: payload.customer || mappedBrand,
    product_code: payload.product_code || "",
    product_name: payload.product_name,
    priority: payload.priority || "Normal",
    ordered_qty: Number(payload.ordered_qty || 0),
    unit: payload.unit || "Pcs",
    extra_to_produce: 0,
    produced_qty: 0,
    dispatched_qty: 0,
    status: "Pending",
    step: 0,
    step_logs: [],
    qc1: "Pending",
    qc2: "Pending",
    dispatch_to: mappedBrand,
    notes: payload.notes || `Order received from ${sourceCompany}`,
  });

  return { success: true, siona_order_id: created.id, order: created.toJSON() };
}

export async function sendOrderToSiona({ source_company, order_id }) {
  const companyUpper = String(source_company || "").toUpperCase();
  const key = companyUpper.toLowerCase();

  let OrderModel;
  let customerFallback = "Stock";
  if (key === "vilaano") {
    OrderModel = getCompanyModels("vilaano").Order;
    customerFallback = "Vilaano Stock";
  } else if (key === "swati") {
    OrderModel = getCompanyModels("swati").ProductionOrder;
    customerFallback = "Swati Enterprise";
  } else if (key === "sudhi") {
    OrderModel = getCompanyModels("sudhi").Order;
    customerFallback = "Sudhi Impex";
  } else {
    throw Object.assign(new Error(`Unsupported source_company "${source_company}"`), { statusCode: 400 });
  }

  const order = await OrderModel.findById(order_id);
  if (!order) {
    throw Object.assign(new Error(`${companyUpper} order not found`), { statusCode: 404 });
  }

  const items =
    Array.isArray(order.items) && order.items.length > 0
      ? order.items
      : [
          {
            code: order.product_code || "",
            name: order.product_name || `${companyUpper} Item`,
            qty: order.total_qty || 1,
            unit: "Pcs",
          },
        ];

  const sionaOrderIds = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const subOrderNo = items.length > 1 ? `${order.order_no}-${i + 1}` : order.order_no;
    const res = await receiveExternalOrderInSiona({
      source_company: companyUpper,
      external_order_id: order.id,
      order_no: subOrderNo,
      customer: order.customer_name || order.customer || customerFallback,
      product_code: item.code || "",
      product_name: item.name,
      priority: order.priority || "Normal",
      ordered_qty: Number(item.qty || 0),
      unit: item.unit || "Pcs",
      notes: order.notes || `Placed by ${order.placed_by || companyUpper}`,
    });
    if (res.siona_order_id) sionaOrderIds.push(res.siona_order_id);
  }

  await OrderModel.findByIdAndUpdate(order.id, {
    $set: {
      siona_order_ids: sionaOrderIds,
      sync_status: sionaOrderIds.length > 0 ? "Synced" : "Failed",
    },
  });

  store.dispatch({
    type: "sync/recordOrder",
    payload: { source_company: companyUpper, order_id: order.id, siona_order_ids: sionaOrderIds },
  });

  return {
    success: true,
    source_company: companyUpper,
    synced_count: sionaOrderIds.length,
    siona_order_ids: sionaOrderIds,
  };
}

export async function applySionaStatusToSource(sourceCompany, payload) {
  const companyUpper = String(sourceCompany || "").toUpperCase();
  const {
    external_order_id,
    siona_order_no,
    current_step,
    step_label,
    status,
    steps,
  } = payload;

  if (companyUpper === "VILAANO") {
    const { Order } = getCompanyModels("vilaano");
    const order = await Order.findById(external_order_id);
    if (!order) return { synced: false, error: "Vilaano order not found" };

    const currentTimeline = Array.isArray(order.timeline) ? [...order.timeline] : [];
    while (currentTimeline.length < 9) {
      currentTimeline.push({ done: false, note: "", at: "" });
    }

    if (Array.isArray(steps)) {
      for (const s of steps) {
        const idx = Number(s.step) - 1;
        if (idx >= 0 && idx < currentTimeline.length) {
          const qtyNote =
            Number(s.step) === 8 && s.dispatched_qty ? ` · Dispatched: ${s.dispatched_qty} pcs` : "";
          currentTimeline[idx] = {
            done: true,
            note: `Siona (${siona_order_no || ""}): ${s.label || step_label}${qtyNote}`,
            at: s.completed_at || new Date().toISOString(),
          };
        }
      }
    }

    const mappedStatus =
      Number(current_step) >= 8 ? "Dispatched" : SIONA_TO_VILAANO_STATUS[status] || order.status;

    await Order.findByIdAndUpdate(external_order_id, {
      $set: { timeline: currentTimeline, status: mappedStatus },
    });

    return { synced: true, order_no: order.order_no, updated_step: current_step, status: mappedStatus };
  }

  if (companyUpper === "SWATI") {
    const { ProductionOrder } = getCompanyModels("swati");
    const order = await ProductionOrder.findById(external_order_id);
    if (!order) return { synced: false, error: "Swati order not found" };

    const mappedStatus =
      Number(current_step) >= 8 ? "Dispatched" : SIONA_TO_SWATI_STATUS[status] || order.status;

    await ProductionOrder.findByIdAndUpdate(external_order_id, {
      $set: {
        current_step: Number(current_step || 0),
        step_logs: Array.isArray(steps) ? steps : [],
        status: mappedStatus,
        progress: Math.min(100, Math.round((Number(current_step || 0) / 8) * 100)),
      },
    });

    return { synced: true, order_no: order.order_no, current_step, status: mappedStatus };
  }

  if (companyUpper === "SUDHI") {
    const { Order } = getCompanyModels("sudhi");
    const order = await Order.findById(external_order_id);
    if (!order) return { synced: false, error: "Sudhi order not found" };

    const updatedTimeline =
      order.timeline && typeof order.timeline === "object" && !Array.isArray(order.timeline)
        ? { ...order.timeline }
        : {};

    if (Array.isArray(steps)) {
      for (const s of steps) {
        const stepNum = Number(s.step);
        const targetRow = stepNum === 8 ? 9 : stepNum;
        const qtyInfo =
          stepNum === 8 && s.dispatched_qty ? ` · Dispatched: ${s.dispatched_qty} pcs` : "";
        updatedTimeline[String(targetRow)] = `Siona (${siona_order_no || ""}): ${
          s.label || step_label
        }${qtyInfo}`;
      }
    }

    const numericStep = Number(current_step || 1);
    const mappedStep = numericStep >= 8 ? 9 : Math.max(Number(order.step || 1), numericStep);
    const mappedStatus =
      numericStep >= 8 ? "In Transit" : SIONA_TO_SUDHI_STATUS[status] || order.status;
    const mappedQc = numericStep >= 7 ? "Approved" : order.qc_status;

    await Order.findByIdAndUpdate(external_order_id, {
      $set: {
        step: mappedStep,
        timeline: updatedTimeline,
        status: mappedStatus,
        qc_status: mappedQc,
      },
    });

    return { synced: true, order_no: order.order_no, step: mappedStep, status: mappedStatus };
  }

  return { synced: false, reason: "Internal Siona order" };
}

export async function pushStepUpdateInSiona({
  production_order_id,
  completed_step,
  step_label,
  status,
  produced_qty,
  dispatched_qty,
}) {
  const { ProductionOrder } = getCompanyModels("siona");
  const order = await ProductionOrder.findById(production_order_id);
  if (!order) {
    throw Object.assign(new Error("ProductionOrder not found"), { statusCode: 404 });
  }

  const label = step_label || STEP_LABELS[completed_step] || `Step ${completed_step}`;
  const existingLogs = Array.isArray(order.step_logs) ? order.step_logs : [];
  const filteredLogs = existingLogs.filter((l) => Number(l.step) !== Number(completed_step));

  const updatedLogs = [
    ...filteredLogs,
    {
      step: Number(completed_step),
      label,
      completed_at: new Date().toISOString(),
      produced_qty: produced_qty !== undefined ? Number(produced_qty) : Number(order.produced_qty || 0),
      dispatched_qty: dispatched_qty !== undefined ? Number(dispatched_qty) : Number(order.dispatched_qty || 0),
    },
  ].sort((a, b) => a.step - b.step);

  const nextStatus = status || order.status;
  await ProductionOrder.findByIdAndUpdate(production_order_id, {
    $set: {
      step: Math.max(Number(order.step || 0), Number(completed_step)),
      status: nextStatus,
      step_logs: updatedLogs,
      ...(produced_qty !== undefined ? { produced_qty: Number(produced_qty) } : {}),
      ...(dispatched_qty !== undefined ? { dispatched_qty: Number(dispatched_qty) } : {}),
    },
  });

  const sourceCompany = String(order.source_company || "").toUpperCase();
  if (!order.external_order_id || sourceCompany === "SIONA") {
    return { success: true, synced: false, reason: "Internal Siona order" };
  }

  const remote = await applySionaStatusToSource(sourceCompany, {
    external_order_id: order.external_order_id,
    siona_order_id: order.id,
    siona_order_no: order.order_no,
    current_step: Number(completed_step),
    total_steps: 8,
    step_label: label,
    status: nextStatus,
    produced_qty: produced_qty !== undefined ? Number(produced_qty) : Number(order.produced_qty || 0),
    dispatched_qty: dispatched_qty !== undefined ? Number(dispatched_qty) : Number(order.dispatched_qty || 0),
    steps: updatedLogs,
  });

  store.dispatch({
    type: "sync/recordStep",
    payload: {
      production_order_id,
      source_company: sourceCompany,
      completed_step: Number(completed_step),
      synced: Boolean(remote.synced),
    },
  });

  return { success: true, synced: Boolean(remote.synced), remote };
}
