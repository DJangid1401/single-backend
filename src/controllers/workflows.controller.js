import { getCompanyModels } from "../models/index.js";
import { renderCreated, renderJson } from "../views/apiResponse.js";

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
const round3 = (n) => Math.round(Number(n || 0) * 1000) / 1000;

function badRequest(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function requireString(val, field, min = 1, max = 500) {
  if (typeof val !== "string" || val.trim().length < min || val.trim().length > max) {
    throw badRequest(`${field} must be a string (${min}-${max} chars)`);
  }
  return val.trim();
}

function requireNumber(val, field, min = 0, max = Infinity) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw badRequest(`${field} must be a number between ${min} and ${max}`);
  }
  return num;
}

function qualityPrefix(quality) {
  const clean = String(quality || "Q1").trim().toUpperCase();
  const match = clean.match(/(\d+)$/);
  if (clean.startsWith("QUALITY") && match) return `Q${match[1]}`;
  return clean.replace(/[^A-Z0-9]/g, "").slice(0, 4) || "Q1";
}

function actorFrom(req) {
  return req.user?.full_name || req.user?.email || req.body?.actor || "System";
}

export async function sionaInward(req, res) {
  const body = req.body || {};
  const brand = requireString(body.brand, "brand", 1, 60);
  const quality = requireString(body.quality, "quality", 1, 60);
  const bags = requireNumber(body.bags, "bags", 1, 200);
  if (!Number.isInteger(bags)) throw badRequest("bags must be an integer");
  const supplier = body.supplier ? String(body.supplier).slice(0, 120) : "";
  const invoiceNo = body.invoiceNo ? String(body.invoiceNo).slice(0, 60) : "";
  const inwardDate = requireString(body.inwardDate, "inwardDate", 8, 10);
  const zone = requireString(body.zone, "zone", 1, 40);

  const { PowderBag, PowderIssue } = getCompanyModels("siona");
  const prefix = qualityPrefix(quality);
  const last = await PowderBag.findOne({ quality }).sort({ seq: -1 });
  let seq = last?.seq ?? 0;

  const now = new Date().toISOString();
  const rows = [];
  const logs = [];
  for (let i = 0; i < bags; i += 1) {
    seq += 1;
    const bagId = `RM-${prefix}-${String(seq).padStart(4, "0")}`;
    rows.push({
      bag_id: bagId,
      brand,
      quality,
      qr_payload: `SIONA|${prefix}|${bagId}|${inwardDate}|25.00`,
      supplier,
      invoice_no: invoiceNo,
      inward_date: inwardDate,
      zone,
      seq,
      location: "Warehouse",
      initial_weight_kg: 25,
      remaining_weight_kg: 25,
      used_kg: 0,
      status: "Sealed",
    });
    logs.push({
      bag_id: bagId,
      brand,
      quality,
      order_no: "",
      kg: 25,
      action: "Inward to Warehouse",
      remaining_after: 25,
      issued_by: actorFrom(req),
      issued_at: now,
    });
  }

  const created = await PowderBag.insertMany(rows);
  await PowderIssue.insertMany(logs);
  return renderCreated(res, { ok: true, bags: created.map((b) => b.toJSON()) });
}

export async function sionaTransferToProduction(req, res) {
  const body = req.body || {};
  const bagId = requireString(body.bagId, "bagId", 3, 60).toUpperCase();
  const orderNo = body.orderNo ? String(body.orderNo).slice(0, 40) : "";

  const { PowderBag, PowderIssue } = getCompanyModels("siona");
  const bag = await PowderBag.findOne({ bag_id: bagId });
  if (!bag) {
    return renderJson(res, { ok: false, code: "NOT_FOUND", message: `Bag ${bagId} is not in the warehouse registry.` }, 404);
  }
  if (bag.location === "Production Unit") {
    return renderJson(res, { ok: false, code: "ON_FLOOR", message: `Bag ${bag.bag_id} is already in the production unit.` }, 400);
  }
  const remaining = Number(bag.remaining_weight_kg || 0);
  if (bag.status === "Empty" || remaining <= 0) {
    return renderJson(res, { ok: false, code: "EMPTY", message: `Bag ${bag.bag_id} is empty.` }, 400);
  }

  const stock = await PowderBag.find({
    location: "Warehouse",
    status: { $in: ["Sealed", "Opened / Half-Used"] },
    remaining_weight_kg: { $gt: 0 },
    brand: bag.brand || "",
    quality: bag.quality || "",
  }).sort({ inward_date: 1 });

  const oldest = stock[0]?.inward_date || null;
  const isFifoReady = bag.status === "Opened / Half-Used" || (oldest && bag.inward_date === oldest);

  if (!isFifoReady) {
    const olderBag = stock[0] || {};
    return renderJson(
      res,
      {
        ok: false,
        code: "FIFO_VIOLATION",
        olderBagId: olderBag.bag_id,
        olderStatus: olderBag.status,
        zone: olderBag.zone,
        inwardDate: oldest,
        message: `Older date stock available: Please finish all bags from ${oldest} for ${bag.brand || "No brand"} - ${bag.quality} first.`,
      },
      409,
    );
  }

  const now = new Date().toISOString();
  const updated = await PowderBag.findByIdAndUpdate(
    bag.id,
    { $set: { location: "Production Unit", moved_to_production_at: now } },
    { new: true },
  );

  await PowderIssue.create({
    bag_id: bag.bag_id,
    brand: bag.brand || "",
    quality: bag.quality,
    order_no: orderNo,
    kg: round2(remaining),
    action: "Issue to Production",
    remaining_after: round2(remaining),
    issued_by: actorFrom(req),
    issued_at: now,
  });

  return renderJson(res, {
    ok: true,
    bag: updated.toJSON(),
    message: `${bag.bag_id} moved to the production unit · ${round2(remaining)} kg available.`,
  });
}

export async function sionaRecordUsage(req, res) {
  const body = req.body || {};
  const bagId = requireString(body.bagId, "bagId", 3, 60).toUpperCase();
  const kg = requireNumber(body.kg, "kg", 0.1, 25);
  const orderNo = body.orderNo ? String(body.orderNo).slice(0, 40) : "";

  const { PowderBag, PowderIssue } = getCompanyModels("siona");
  const bag = await PowderBag.findOne({ bag_id: bagId });
  if (!bag) return renderJson(res, { ok: false, code: "NOT_FOUND", message: `Bag ${bagId} not found.` }, 404);
  if (bag.location !== "Production Unit") {
    return renderJson(res, { ok: false, code: "IN_WAREHOUSE", message: `Bag ${bag.bag_id} is still in the warehouse.` }, 400);
  }
  const remaining = Number(bag.remaining_weight_kg || 0);
  if (remaining <= 0) {
    return renderJson(res, { ok: false, code: "EMPTY", message: `Bag ${bag.bag_id} is already empty.` }, 400);
  }

  const used = Math.min(kg, remaining);
  const left = round2(remaining - used);
  const machineName = String(body.machine || body.assigned_machine || bag.assigned_machine || "").trim().slice(0, 60);
  const nextStatus = left <= 0 ? "Empty" : "Opened / Half-Used";

  const updated = await PowderBag.findByIdAndUpdate(
    bag.id,
    {
      $set: {
        remaining_weight_kg: left,
        used_kg: round2(Number(bag.used_kg || 0) + used),
        status: nextStatus,
        ...(machineName ? { assigned_machine: machineName } : {}),
      },
    },
    { new: true },
  );

  await PowderIssue.create({
    bag_id: bag.bag_id,
    brand: bag.brand || "",
    quality: bag.quality,
    machine: machineName,
    assigned_machine: machineName,
    order_no: orderNo,
    kg: round2(used),
    action: left <= 0 ? "Machine Consumed" : "Half-Opened / Partial Use",
    remaining_after: left,
    issued_by: actorFrom(req),
    issued_at: new Date().toISOString(),
  });

  return renderJson(res, {
    ok: true,
    bag: updated.toJSON(),
    message: `${round2(used)} kg loaded${machineName ? ` on ${machineName}` : ""} from ${bag.bag_id} · ${left} kg remaining.`,
  });
}

export async function sionaConfirmReceipt(req, res) {
  const body = req.body || {};
  const shipmentId = requireString(body.shipmentId, "shipmentId", 1, 64);
  const orderNo = body.orderNo ? String(body.orderNo) : undefined;

  const { Shipment, Product, ProductionOrder } = getCompanyModels("siona");
  const today = new Date().toISOString().slice(0, 10);

  const shipment = await Shipment.findByIdAndUpdate(
    shipmentId,
    { $set: { status: "Received", received_on: today } },
    { new: true },
  );
  if (!shipment) return renderJson(res, { ok: false, error: "Shipment not found" }, 404);

  const qtyToAdd = Number(shipment.qty || 0);
  if (qtyToAdd > 0 && shipment.product_code) {
    const product = await Product.findOne({ code: shipment.product_code });
    if (product) {
      const stock = round2(Number(product.stock || 0) + qtyToAdd);
      const status = stock <= 0 ? "Out of Stock" : stock <= Number(product.min_stock || 0) ? "Low Stock" : "Optimal";
      await Product.findByIdAndUpdate(product.id, { $set: { stock, status } });
    }
  }

  if (orderNo) {
    await ProductionOrder.findOneAndUpdate(
      { order_no: orderNo },
      { $set: { status: "Completed", step: 8 } },
    );
  }

  return renderJson(res, { ok: true, shipment: shipment.toJSON() });
}

export async function sionaCreateSale(req, res) {
  const body = req.body || {};
  const customerName = requireString(body.customerName, "customerName", 1, 120);
  const customerGstin = body.customerGstin ? String(body.customerGstin).slice(0, 20) : "";
  const paymentMode = body.paymentMode;
  if (!["Cash", "UPI", "Card", "Bank Transfer", "Credit"].includes(paymentMode)) {
    throw badRequest("Invalid paymentMode");
  }
  const gstRate = requireNumber(body.gstRate, "gstRate", 0, 28);
  const notes = body.notes ? String(body.notes).slice(0, 300) : "";
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 40) {
    throw badRequest("items must contain between 1 and 40 entries");
  }

  const items = body.items.map((raw, idx) => {
    const code = requireString(raw.code, `items[${idx}].code`, 1, 30);
    const name = requireString(raw.name, `items[${idx}].name`, 1, 120);
    const qty = requireNumber(raw.qty, `items[${idx}].qty`, 0.0001, 100000);
    const rate = requireNumber(raw.rate, `items[${idx}].rate`, 0, 1000000);
    const unit = raw.unit ? String(raw.unit).slice(0, 10) : "Pcs";
    return { code, name, qty, rate, unit, amount: round2(qty * rate) };
  });

  const { Sale, Product } = getCompanyModels("siona");
  const subtotal = round2(items.reduce((sum, i) => sum + i.amount, 0));
  const gstAmount = round2((subtotal * gstRate) / 100);
  const count = await Sale.countDocuments();
  const invoiceNo = `SPI/26-27/${String(count + 1).padStart(4, "0")}`;

  const sale = await Sale.create({
    invoice_no: invoiceNo,
    customer_name: customerName,
    customer_gstin: customerGstin,
    invoice_date: new Date().toISOString().slice(0, 10),
    items,
    subtotal,
    gst_rate: gstRate,
    gst_amount: gstAmount,
    total: round2(subtotal + gstAmount),
    payment_mode: paymentMode,
    status: paymentMode === "Credit" ? "Unpaid" : "Paid",
    notes,
  });

  for (const item of items) {
    const product = await Product.findOne({ code: item.code });
    if (!product) continue;
    const stock = Math.max(0, round2(Number(product.stock || 0) - item.qty));
    const status = stock <= 0 ? "Out of Stock" : stock <= Number(product.min_stock || 0) ? "Low Stock" : "Optimal";
    await Product.findByIdAndUpdate(product.id, { $set: { stock, status } });
  }

  return renderCreated(res, { ok: true, sale: sale.toJSON() });
}

async function nextVilaanoBagCode(InventoryBag, productCode) {
  const rows = await InventoryBag.find({ product_code: productCode });
  const taken = new Set(rows.map((r) => r.bag_code));
  let seq = rows.length + 1;
  const make = (n) => `BAG-${String(productCode).replace(/^PRD-/, "")}-${String(n).padStart(3, "0")}`;
  let code = make(seq);
  while (taken.has(code)) {
    seq += 1;
    code = make(seq);
  }
  return code;
}

async function syncVilaanoStock(InventoryBag, Product, productCode) {
  const bags = await InventoryBag.find({ product_code: productCode, location: "Vilaano" });
  const total = bags.reduce((sum, b) => sum + (Number(b.remaining) || 0), 0);
  await Product.findOneAndUpdate({ code: productCode }, { $set: { vilaano_stock: total } });
  return total;
}

export async function vilaanoStockIn(req, res) {
  const body = req.body || {};
  const product_code = requireString(body.product_code, "product_code", 1, 40);
  const qty = requireNumber(body.qty, "qty", 0.0001, 1000000);
  const inward_date = requireString(body.inward_date, "inward_date", 4, 40);
  const note = body.note ? String(body.note).slice(0, 300) : "";

  const { Product, InventoryBag, StockMovement } = getCompanyModels("vilaano");
  const product = await Product.findOne({ code: product_code });
  if (!product) return renderJson(res, { ok: false, error: "Product not found in Vilaano catalog." }, 404);

  const bag_code = await nextVilaanoBagCode(InventoryBag, product_code);
  const bag = await InventoryBag.create({
    bag_code,
    product_code: product.code,
    product_name: product.name,
    qty,
    remaining: qty,
    inward_date,
    location: "Vilaano",
    unit: product.unit || "Pcs",
    note,
  });

  await StockMovement.create({
    type: "Stock In",
    bag_code,
    product_code: product.code,
    product_name: product.name,
    qty,
    reference: note || "Stock In",
    actor: actorFrom(req),
  });

  const stock = await syncVilaanoStock(InventoryBag, Product, product.code);
  return renderCreated(res, { ok: true, bag: bag.toJSON(), stock });
}

export async function vilaanoStockOut(req, res) {
  const body = req.body || {};
  const product_code = requireString(body.product_code, "product_code", 1, 40);
  const qty = requireNumber(body.qty, "qty", 0.0001, 1000000);
  const reference = body.reference ? String(body.reference).slice(0, 80) : "Stock Out";
  const bag_code = body.bag_code ? String(body.bag_code).slice(0, 60) : undefined;

  const { Product, InventoryBag, InventorySetting, StockMovement } = getCompanyModels("vilaano");
  const setting = (await InventorySetting.findOne()) || { strict_fifo: true };
  const strict = setting.strict_fifo !== false;

  const bags = await InventoryBag.find({
    product_code,
    location: "Vilaano",
    remaining: { $gt: 0 },
  }).sort({ inward_date: 1 });

  if (!bags.length) return renderJson(res, { ok: false, error: `${product_code} has no stock at Vilaano.` }, 400);

  const available = bags.reduce((s, b) => s + (Number(b.remaining) || 0), 0);
  if (available < qty) {
    return renderJson(res, { ok: false, error: `Only ${available} pcs available for ${product_code}.` }, 400);
  }

  if (strict && bag_code) {
    const idx = bags.findIndex((b) => b.bag_code === bag_code);
    if (idx === -1) return renderJson(res, { ok: false, error: `Bag ${bag_code} has no available stock.` }, 400);
    if (idx > 0) {
      return renderJson(
        res,
        {
          ok: false,
          error: `Strict FIFO blocked: consume ${bags[0].bag_code} (inward ${bags[0].inward_date}) before ${bag_code}.`,
        },
        409,
      );
    }
  }

  let needed = qty;
  const allocations = [];
  for (const bag of bags) {
    if (needed <= 0) break;
    const take = Math.min(needed, Number(bag.remaining) || 0);
    if (take <= 0) continue;
    await InventoryBag.findByIdAndUpdate(bag.id, { $set: { remaining: Number(bag.remaining) - take } });
    allocations.push({ bag_code: bag.bag_code, inward_date: bag.inward_date, qty: take });
    needed -= take;
  }

  await StockMovement.insertMany(
    allocations.map((row) => ({
      type: "Stock Out",
      bag_code: row.bag_code,
      product_code,
      product_name: bags[0].product_name,
      qty: row.qty,
      reference,
      actor: actorFrom(req),
    })),
  );

  const stock = await syncVilaanoStock(InventoryBag, Product, product_code);
  return renderJson(res, { ok: true, allocations, stock });
}

export async function vilaanoReceiveTransit(req, res) {
  const shipment_id = requireString(req.body?.shipment_id, "shipment_id", 1, 64);
  const { TransitShipment, InventoryBag, StockMovement, Product } = getCompanyModels("vilaano");

  const shipment = await TransitShipment.findById(shipment_id);
  if (!shipment) return renderJson(res, { ok: false, error: "Shipment not found." }, 404);
  if (shipment.status === "Received") return renderJson(res, { ok: false, error: "Shipment already received." }, 400);

  const inward_date = new Date().toISOString().slice(0, 10);
  const created = [];
  for (const item of shipment.items || []) {
    const product = await Product.findOne({ code: item.code });
    const bag_code = item.bag_code || (await nextVilaanoBagCode(InventoryBag, item.code));
    await InventoryBag.create({
      bag_code,
      product_code: item.code,
      product_name: item.name || product?.name || item.code,
      qty: Number(item.qty) || 0,
      remaining: Number(item.qty) || 0,
      inward_date,
      location: "Vilaano",
      unit: product?.unit || "Pcs",
      shipment_id: shipment.id,
      note: `Received from ${shipment.shipment_no}`,
    });
    await StockMovement.create({
      type: "Received",
      bag_code,
      product_code: item.code,
      product_name: item.name || item.code,
      qty: Number(item.qty) || 0,
      reference: shipment.shipment_no,
      actor: actorFrom(req),
    });
    created.push(bag_code);
  }

  await TransitShipment.findByIdAndUpdate(shipment.id, {
    $set: { status: "Received", received_date: inward_date },
  });
  for (const code of new Set((shipment.items || []).map((i) => i.code))) {
    await syncVilaanoStock(InventoryBag, Product, code);
  }

  return renderJson(res, { ok: true, bags: created, count: created.length });
}

export async function swatiIssueStock(req, res) {
  const body = req.body || {};
  const productCode = requireString(body.productCode, "productCode", 1, 40);
  const qty = requireNumber(body.qty, "qty", 0.0001, 1000000);
  const preferredBagCode = body.preferredBagCode ? String(body.preferredBagCode) : undefined;
  const reference = body.reference ? String(body.reference) : "";
  const note = body.note ? String(body.note) : "";

  const { InventoryBag, ErpSetting, StockMovement } = getCompanyModels("swati");
  const setting = (await ErpSetting.findOne({ key: "swati" })) || { strict_fifo: true };
  const strict = setting.strict_fifo !== false;

  const bags = await InventoryBag.find({
    product_code: productCode,
    status: "in_stock",
    qty_remaining: { $gt: 0 },
  }).sort({ inward_date: 1, created_date: 1 });

  if (!bags.length) return renderJson(res, { ok: false, error: `No stock in hand for ${productCode}.` }, 400);
  const available = round3(bags.reduce((s, b) => s + (b.qty_remaining || 0), 0));
  if (qty > available) {
    return renderJson(res, { ok: false, error: `Only ${available} ${bags[0].unit || ""} in hand.` }, 400);
  }

  let startIndex = 0;
  if (preferredBagCode) {
    const idx = bags.findIndex((b) => b.bag_code === preferredBagCode);
    if (idx === -1) return renderJson(res, { ok: false, error: `Bag ${preferredBagCode} has no stock left.` }, 400);
    if (strict && idx > 0) {
      return renderJson(
        res,
        {
          ok: false,
          error: `Strict FIFO blocked: ${bags[0].bag_code} (inward ${bags[0].inward_date}) must be issued before ${preferredBagCode}.`,
        },
        409,
      );
    }
    startIndex = idx;
  }

  let need = round3(qty);
  const allocations = [];
  for (let i = startIndex; i < bags.length && need > 0; i += 1) {
    const bag = bags[i];
    const take = Math.min(round3(bag.qty_remaining), need);
    if (take <= 0) continue;
    const remaining = round3((bag.qty_remaining || 0) - take);
    await InventoryBag.findByIdAndUpdate(bag.id, {
      $set: { qty_remaining: remaining, status: remaining <= 0 ? "consumed" : "in_stock" },
    });
    allocations.push({
      bag_code: bag.bag_code,
      qty: take,
      unit: bag.unit,
      inward_date: bag.inward_date,
      remaining,
      product_code: bag.product_code,
      product_name: bag.product_name,
    });
    need = round3(need - take);
  }

  await StockMovement.insertMany(
    allocations.map((a) => ({
      type: "out",
      bag_code: a.bag_code,
      product_code: a.product_code,
      product_name: a.product_name,
      unit: a.unit,
      qty: a.qty,
      balance_after: a.remaining,
      reference,
      note,
      actor: actorFrom(req),
    })),
  );

  return renderJson(res, { ok: true, allocations });
}

export async function sudhiConsumeFifo(req, res) {
  const body = req.body || {};
  const product_code = requireString(body.product_code, "product_code", 1, 40);
  const qty = requireNumber(body.qty, "qty", 0.0001, 1000000);
  const scannedBag = body.scannedBag ? String(body.scannedBag) : undefined;
  const ref = body.ref ? String(body.ref) : "";
  const note = body.note ? String(body.note) : "";

  const { Bag, Setting, Movement } = getCompanyModels("sudhi");
  const setting = (await Setting.findOne({ key: "inventory" })) || { strict_fifo: true };
  const strict = setting.strict_fifo !== false;

  const queue = await Bag.find({
    product_code,
    status: "In Stock",
    qty: { $gt: 0 },
  }).sort({ inward_date: 1, bag_code: 1 });

  const available = queue.reduce((s, b) => s + Number(b.qty || 0), 0);
  if (available < qty) {
    return renderJson(res, { ok: false, error: `Only ${available} available for ${product_code}.` }, 400);
  }
  if (strict && scannedBag && queue[0] && queue[0].bag_code !== scannedBag) {
    return renderJson(
      res,
      {
        ok: false,
        error: `Strict FIFO blocked: ${queue[0].bag_code} (inward ${queue[0].inward_date}) must go out before ${scannedBag}.`,
      },
      409,
    );
  }

  let left = qty;
  const plan = [];
  for (const bag of queue) {
    if (left <= 0) break;
    const take = Math.min(left, Number(bag.qty) || 0);
    if (take <= 0) continue;
    const nextQty = Number(bag.qty) - take;
    await Bag.findByIdAndUpdate(bag.id, {
      $set: { qty: nextQty, status: nextQty <= 0 ? "Consumed" : "In Stock" },
    });
    plan.push({ bag_code: bag.bag_code, product_code: bag.product_code, product_name: bag.product_name, unit: bag.unit, take });
    left -= take;
  }

  await Movement.insertMany(
    plan.map((p) => ({
      type: "Stock Out",
      bag_code: p.bag_code,
      product_code: p.product_code,
      product_name: p.product_name,
      qty: p.take,
      unit: p.unit,
      ref,
      note,
      actor: actorFrom(req),
    })),
  );

  return renderJson(res, { ok: true, plan });
}
