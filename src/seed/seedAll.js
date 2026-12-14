import bcrypt from "bcryptjs";
import { closeAllDatabases, connectAllDatabases } from "../config/databases.js";
import { COMPANY_KEYS } from "../config/env.js";
import { getCompanyModels, initModels } from "../models/index.js";

const isFresh = process.argv.includes("--fresh");

async function upsertMany(model, docs, keyField) {
  let count = 0;
  for (const doc of docs) {
    const filter = { [keyField]: doc[keyField] };
    await model.findOneAndUpdate(filter, { $setOnInsert: doc }, { upsert: true, new: true });
    count += 1;
  }
  return count;
}

async function seedIfEmpty(model, docs) {
  const existing = await model.countDocuments();
  if (existing > 0) return existing;
  if (!docs.length) return 0;
  const created = await model.insertMany(docs);
  return created.length;
}

async function clearAllModels(modelsMap) {
  for (const companyKey of COMPANY_KEYS) {
    const models = modelsMap[companyKey];
    await Promise.all(Object.values(models).map((m) => m.deleteMany({})));
  }
}

async function seedUsers(modelsMap) {
  const passwordHash = await bcrypt.hash("Password@123", 10);
  const usersByCompany = {
    siona: [
      { full_name: "Siona Plant Admin", email: "admin@siona.erp", passwordHash, role: "admin", company_code: "SIONA", active: true },
      { full_name: "Mahesh Pal", email: "operator@siona.erp", passwordHash, role: "user", company_code: "SIONA", active: true },
    ],
    swati: [
      { full_name: "Swati Admin", email: "admin@swati.erp", passwordHash, role: "admin", company_code: "SWATI", active: true },
      { full_name: "Swati Sales User", email: "sales@swati.erp", passwordHash, role: "user", company_code: "SWATI", active: true },
    ],
    sudhi: [
      { full_name: "Sudhi Export Admin", email: "admin@sudhi.erp", passwordHash, role: "admin", company_code: "SUDHI", active: true },
      { full_name: "Sudhi Dispatch User", email: "dispatch@sudhi.erp", passwordHash, role: "user", company_code: "SUDHI", active: true },
    ],
    vilaano: [
      { full_name: "Vilaano Admin", email: "admin@vilaano.erp", passwordHash, role: "admin", company_code: "VILAANO", active: true },
      { full_name: "Riya Sharma (CRM)", email: "crm@vilaano.erp", passwordHash, role: "user", company_code: "VILAANO", active: true },
    ],
  };

  for (const key of COMPANY_KEYS) {
    await upsertMany(modelsMap[key].User, usersByCompany[key], "email");
  }
}

async function seedDashboardQr(models, companyCode, products, inwardDate) {
  await upsertMany(
    models.QRSettings,
    [
      {
        company_code: companyCode,
        label_width_mm: 50,
        label_height_mm: 25,
        qr_scale_px: 90,
        show_company: true,
        show_product: true,
        show_batch: true,
        show_date: true,
        show_bag_no: true,
        show_weight: true,
        scanner_mode: "BOTH",
        auto_submit_scan: true,
        audio_beep: true,
        strict_fifo_mode: true,
        warehouse_zones: ["WH-ZONE-A1", "WH-ZONE-A2", "WH-ZONE-B1"],
        master_dashboard_url: "/",
      },
    ],
    "company_code",
  );

  await upsertMany(models.QrProduct, products, "product_code");

  const firstProduct = products[0];
  const batchId = `B${inwardDate.replace(/-/g, "").slice(2)}-01`;

  await upsertMany(
    models.InwardBatch,
    [
      {
        batch_id: batchId,
        company_code: companyCode,
        product_code: firstProduct.product_code,
        product_name: firstProduct.product_name,
        supplier_name: companyCode === "SIONA" ? "Reliance Polymers" : "Siona Plasto India Pvt Ltd",
        challan_no: `CH-${companyCode}-101`,
        inward_date: inwardDate,
        total_bags: 3,
        total_weight_kg: firstProduct.default_bag_weight_kg * 3,
        bag_weight_kg: firstProduct.default_bag_weight_kg,
      },
    ],
    "batch_id",
  );

  const units = [1, 2, 3].map((n) => {
    const bagNo = `BAG-${String(n).padStart(2, "0")}`;
    const wt = Number(firstProduct.default_bag_weight_kg).toFixed(2);
    return {
      qr_id: `${companyCode}|${firstProduct.product_code}|${batchId}|${inwardDate}|${bagNo}|${wt}`,
      batch_id: batchId,
      company_code: companyCode,
      product_code: firstProduct.product_code,
      bag_no: bagNo,
      weight_kg: firstProduct.default_bag_weight_kg,
      inward_date: inwardDate,
      warehouse_zone: n === 3 ? "WH-ZONE-A2" : "WH-ZONE-A1",
      status: n === 1 ? "ISSUED_PRODUCTION" : "IN_WAREHOUSE",
      components: [],
      created_at: new Date().toISOString(),
    };
  });

  await upsertMany(models.QRBagUnit, units, "qr_id");

  await seedIfEmpty(models.MovementLog, [
    {
      qr_id: units[0].qr_id,
      batch_id: batchId,
      company_code: companyCode,
      product_code: firstProduct.product_code,
      action: "INWARD",
      from_location: "Receiving Dock",
      to_location: "WH-ZONE-A1",
      weight_kg: firstProduct.default_bag_weight_kg,
      timestamp: new Date(Date.now() - 7200 * 1000).toISOString(),
      notes: `Initial inward batch ${batchId}`,
    },
    {
      qr_id: units[0].qr_id,
      batch_id: batchId,
      company_code: companyCode,
      product_code: firstProduct.product_code,
      action: "PRODUCTION_ISSUE",
      from_location: "WH-ZONE-A1",
      to_location: "Floor / Dispatch",
      weight_kg: firstProduct.default_bag_weight_kg,
      timestamp: new Date(Date.now() - 1800 * 1000).toISOString(),
      notes: "FIFO verified issue",
    },
  ]);
}

async function seedSiona(models) {
  await upsertMany(
    models.Company,
    [
      { company_code: "SIONA", company_name: "Siona Plasto India Pvt Ltd", app_url: "https://siona.base44.app", status: "LIVE" },
      { company_code: "SWATI", company_name: "Swati Enterprise", app_url: "https://swati.base44.app", status: "LIVE" },
      { company_code: "SUDHI", company_name: "Sudhi Impex", app_url: "https://sudhi.base44.app", status: "LIVE" },
      { company_code: "VILAANO", company_name: "Vilaano", app_url: "https://vilaano.base44.app", status: "LIVE" },
    ],
    "company_code",
  );

  await upsertMany(
    models.CompanyAppLinks,
    [
      { company_code: "SIONA", company_name: "Siona Plasto India Pvt Ltd", app_url: "https://siona.base44.app", theme_color: "INDIGO", is_active: true },
      { company_code: "SWATI", company_name: "Swati Enterprise", app_url: "https://swati.base44.app", theme_color: "EMERALD", is_active: true },
      { company_code: "SUDHI", company_name: "Sudhi Impex", app_url: "https://sudhi.base44.app", theme_color: "AMBER", is_active: true },
      { company_code: "VILAANO", company_name: "Vilaano", app_url: "https://vilaano.base44.app", theme_color: "VIOLET", is_active: true },
    ],
    "company_code",
  );

  await seedIfEmpty(models.Task, [
    { title: "Verify oldest Quality 1 ABS bags before issuing new batch", assigned_to: "admin@siona.erp", priority: "HIGH", due_date: "2026-12-16", status: "OPEN" },
    { title: "Confirm Swati Enterprise in-transit shipment SHP-SWA-201", assigned_to: "admin@swati.erp", priority: "MEDIUM", due_date: "2026-12-17", status: "OPEN" },
    { title: "Dispatch Sudhi Impex export container batch", assigned_to: "admin@sudhi.erp", priority: "HIGH", due_date: "2026-12-18", status: "OPEN" },
    { title: "Follow up on Vilaano boutique sample requests", assigned_to: "crm@vilaano.erp", priority: "MEDIUM", due_date: "2026-12-15", status: "DONE" },
  ]);

  await seedIfEmpty(models.PlantSetting, [
    {
      plant_name: "Siona Plasto India Pvt Ltd",
      fiscal_year: "2026-27",
      sticker_width: 50,
      sticker_height: 25,
      qr_scale: 90,
      scanner_mode: "Both",
      zones: ["Zone A1", "Zone A2", "Zone B1", "Zone C1"],
      strict_fifo: true,
      powder_brands: ["Brand 1", "Brand 2", "Brand 3", "Brand 4"],
      powder_qualities: ["Quality 1", "Quality 2"],
    },
  ]);

  await upsertMany(
    models.PowderBag,
    [
      {
        bag_id: "RM-Q1-0001",
        brand: "Brand 1",
        quality: "Quality 1",
        qr_payload: "SIONA|Q1|RM-Q1-0001|2026-12-08|25.00",
        supplier: "Reliance Polymers",
        invoice_no: "RP/26-27/881",
        zone: "Zone A1",
        location: "Production Unit",
        moved_to_production_at: "2026-12-10T09:15:00.000Z",
        assigned_machine: "M-01",
        inward_date: "2026-12-08",
        seq: 1,
        initial_weight_kg: 25,
        remaining_weight_kg: 10,
        used_kg: 15,
        status: "Opened / Half-Used",
      },
      {
        bag_id: "RM-Q1-0002",
        brand: "Brand 1",
        quality: "Quality 1",
        qr_payload: "SIONA|Q1|RM-Q1-0002|2026-12-08|25.00",
        supplier: "Reliance Polymers",
        invoice_no: "RP/26-27/881",
        zone: "Zone A1",
        location: "Warehouse",
        inward_date: "2026-12-08",
        seq: 2,
        initial_weight_kg: 25,
        remaining_weight_kg: 25,
        used_kg: 0,
        status: "Sealed",
      },
      {
        bag_id: "RM-Q1-0003",
        brand: "Brand 1",
        quality: "Quality 1",
        qr_payload: "SIONA|Q1|RM-Q1-0003|2026-12-11|25.00",
        supplier: "Reliance Polymers",
        invoice_no: "RP/26-27/904",
        zone: "Zone A2",
        location: "Warehouse",
        inward_date: "2026-12-11",
        seq: 3,
        initial_weight_kg: 25,
        remaining_weight_kg: 25,
        used_kg: 0,
        status: "Sealed",
      },
      {
        bag_id: "RM-Q2-0001",
        brand: "Brand 2",
        quality: "Quality 2",
        qr_payload: "SIONA|Q2|RM-Q2-0001|2026-12-09|25.00",
        supplier: "Supreme Petrochem",
        invoice_no: "SP/26-27/412",
        zone: "Zone B1",
        location: "Warehouse",
        inward_date: "2026-12-09",
        seq: 1,
        initial_weight_kg: 25,
        remaining_weight_kg: 25,
        used_kg: 0,
        status: "Sealed",
      },
      {
        bag_id: "RM-Q2-0002",
        brand: "Brand 2",
        quality: "Quality 2",
        qr_payload: "SIONA|Q2|RM-Q2-0002|2026-12-12|25.00",
        supplier: "Supreme Petrochem",
        invoice_no: "SP/26-27/430",
        zone: "Zone B1",
        location: "Warehouse",
        inward_date: "2026-12-12",
        seq: 2,
        initial_weight_kg: 25,
        remaining_weight_kg: 25,
        used_kg: 0,
        status: "Sealed",
      },
    ],
    "bag_id",
  );

  await seedIfEmpty(models.PowderIssue, [
    {
      bag_id: "RM-Q1-0001",
      brand: "Brand 1",
      quality: "Quality 1",
      order_no: "SIO-1001",
      machine: "M-01",
      assigned_machine: "M-01",
      kg: 25,
      action: "Issue to Production",
      remaining_after: 25,
      issued_by: "admin@siona.erp",
      issued_at: "2026-12-10T09:15:00.000Z",
    },
    {
      bag_id: "RM-Q1-0001",
      brand: "Brand 1",
      quality: "Quality 1",
      order_no: "SIO-1001",
      machine: "M-01",
      assigned_machine: "M-01",
      kg: 15,
      action: "Half-Opened / Partial Use",
      remaining_after: 10,
      issued_by: "operator@siona.erp",
      issued_at: "2026-12-10T11:40:00.000Z",
    },
  ]);

  await upsertMany(
    models.Product,
    [
      { code: "PRD-00441", name: "Golden Bead 6mm ABS", brand: "Swati Enterprise", unit: "Kgs", stock: 18, min_stock: 10, status: "Optimal", rate: 240, hsn: "392690", gst_rate: 18 },
      { code: "PRD-00442", name: "Antique Jhumka Cap", brand: "Swati Enterprise", unit: "Pcs", stock: 1800, min_stock: 500, status: "Optimal", rate: 6.5, hsn: "711790", gst_rate: 12 },
      { code: "PRD-00443", name: "Meenakari Kada Base", brand: "Sudhi Impex", unit: "Pcs", stock: 950, min_stock: 300, status: "Optimal", rate: 14, hsn: "711790", gst_rate: 12 },
      { code: "PRD-00446", name: "Pearl Claw Hair Clip 9cm", brand: "Vilaano", unit: "Pcs", stock: 2400, min_stock: 600, status: "Optimal", rate: 18, hsn: "961511", gst_rate: 12 },
      { code: "PRD-00447", name: "Matte Banana Clip Classic", brand: "Vilaano", unit: "Pcs", stock: 320, min_stock: 400, status: "Low Stock", rate: 15, hsn: "961511", gst_rate: 12 },
    ],
    "code",
  );

  await upsertMany(
    models.Sale,
    [
      {
        invoice_no: "SPI/26-27/0001",
        customer_name: "Swati Enterprise",
        customer_gstin: "27AABCS1429B1Z5",
        invoice_date: "2026-12-10",
        items: [{ code: "PRD-00442", name: "Antique Jhumka Cap", qty: 1000, rate: 6.5, unit: "Pcs", amount: 6500 }],
        subtotal: 6500,
        gst_rate: 12,
        gst_amount: 780,
        total: 7280,
        payment_mode: "Bank Transfer",
        status: "Paid",
        notes: "Inter-company dispatch billing",
      },
    ],
    "invoice_no",
  );

  await seedIfEmpty(models.Shipment, [
    {
      order_no: "SIO-1001",
      towards: "Swati Enterprise",
      challan_no: "DC-SIO-091",
      vehicle: "MH-04-DK-4412",
      driver: "Ramesh Chauhan",
      dispatched_on: "2026-12-12",
      status: "In Transit",
      product_code: "PRD-00442",
      qty: 1000,
    },
  ]);

  await seedDashboardQr(
    models,
    "SIONA",
    [
      { company_code: "SIONA", product_code: "PRD-00444", product_name: "Virgin ABS Granules Q1", category: "Powder", default_bag_weight_kg: 25, active: true },
      { company_code: "SIONA", product_code: "PRD-00445", product_name: "High-Gloss Polymer Q2", category: "Raw Material", default_bag_weight_kg: 25, active: true },
    ],
    "2026-12-12",
  );
}

async function seedSwati(models, sionaModels) {
  await upsertMany(
    models.ErpSetting,
    [
      {
        key: "swati",
        sticker_width_mm: 50,
        sticker_height_mm: 25,
        qr_scale: 100,
        show_company: true,
        show_product: true,
        show_bag_code: true,
        show_qty: true,
        show_date: true,
        show_code: true,
        scanner_mode: "usb",
        beep: true,
        strict_fifo: true,
      },
    ],
    "key",
  );

  await upsertMany(
    models.Product,
    [
      { code: "PRD-00441", name: "Golden Bead 6mm ABS", unit: "Kgs", category: "Beads", siona_stock: 18, rate: 240, reorder_level: 10 },
      { code: "PRD-00442", name: "Antique Jhumka Cap", unit: "Pcs", category: "Jhumka", siona_stock: 1800, rate: 6.5, reorder_level: 500 },
      { code: "PRD-00443", name: "Meenakari Kada Base", unit: "Pcs", category: "Kada", siona_stock: 950, rate: 14, reorder_level: 300 },
      { code: "PRD-00444", name: "Pearl Drop Pendant", unit: "Pcs", category: "Pendant", siona_stock: 1200, rate: 9, reorder_level: 300 },
      { code: "PRD-00445", name: "Designer Kundan Frame", unit: "Pcs", category: "Kundan", siona_stock: 600, rate: 22, reorder_level: 200 },
    ],
    "code",
  );

  await upsertMany(
    models.InventoryBag,
    [
      { bag_code: "SW-BAG-1001", product_code: "PRD-00442", product_name: "Antique Jhumka Cap", unit: "Pcs", qty_in: 500, qty_remaining: 350, inward_date: "2026-12-06", location: "Swati Godown", rate: 6.5, source: "Siona", status: "in_stock", shipment_no: "SHP-SWA-198" },
      { bag_code: "SW-BAG-1002", product_code: "PRD-00442", product_name: "Antique Jhumka Cap", unit: "Pcs", qty_in: 500, qty_remaining: 500, inward_date: "2026-12-10", location: "Swati Godown", rate: 6.5, source: "Siona", status: "in_stock", shipment_no: "SHP-SWA-199" },
      { bag_code: "SW-BAG-1003", product_code: "PRD-00441", product_name: "Golden Bead 6mm ABS", unit: "Kgs", qty_in: 25, qty_remaining: 25, inward_date: "2026-12-09", location: "Swati Godown", rate: 240, source: "Opening", status: "in_stock" },
    ],
    "bag_code",
  );

  const swatiOrder = await models.ProductionOrder.findOneAndUpdate(
    { order_no: "SWA-PO-201" },
    {
      $setOnInsert: {
        order_no: "SWA-PO-201",
        brand: "Swati Enterprise",
        customer: "Zaveri Jewels Mumbai",
        customer_name: "Zaveri Jewels Mumbai",
        priority: "High",
        target_date: "2026-12-20",
        placed_by: "admin@swati.erp",
        notes: "Urgent festive jhumka cap batch",
        status: "In Production",
        progress: 38,
        current_step: 3,
        items: [{ code: "PRD-00442", name: "Antique Jhumka Cap", qty: 2000, unit: "Pcs", siona_stock: 1800, shortfall: 200 }],
        steps: [
          { step: 1, title: "Status", note: "Accepted at Siona", done: true },
          { step: 2, title: "Powder Issued Q1/Q2/Q3", note: "50 kg Quality 1 issued", done: true },
          { step: 3, title: "Machine & Operator", note: "M-02 · Rakesh Yadav", done: true },
        ],
        sync_status: "Synced",
      },
    },
    { upsert: true, new: true },
  );

  const sionaSwatiOrder = await sionaModels.ProductionOrder.findOneAndUpdate(
    { order_no: "SWA-PO-201" },
    {
      $setOnInsert: {
        order_no: "SWA-PO-201",
        source_company: "SWATI",
        external_order_id: swatiOrder.id,
        brand: "Swati Enterprise",
        customer: "Zaveri Jewels Mumbai",
        product_code: "PRD-00442",
        product_name: "Antique Jhumka Cap",
        priority: "High",
        ordered_qty: 2000,
        unit: "Pcs",
        siona_stock: 1800,
        extra_to_produce: 200,
        produced_qty: 750,
        dispatched_qty: 0,
        machine: "M-02",
        operator: "Rakesh Yadav",
        status: "In Production",
        step: 3,
        step_logs: [
          { step: 1, label: "Raw Material Issue", completed_at: "2026-12-11T09:00:00.000Z", produced_qty: 0, dispatched_qty: 0 },
          { step: 2, label: "Machine Setup & Moulding", completed_at: "2026-12-11T12:00:00.000Z", produced_qty: 0, dispatched_qty: 0 },
          { step: 3, label: "Production Run", completed_at: "2026-12-12T15:00:00.000Z", produced_qty: 750, dispatched_qty: 0 },
        ],
        qc1: "Pending",
        qc2: "Pending",
        dispatch_to: "Swati Enterprise",
      },
    },
    { upsert: true, new: true },
  );

  await models.ProductionOrder.findByIdAndUpdate(swatiOrder.id, {
    $set: { siona_order_ids: [sionaSwatiOrder.id] },
  });

  await upsertMany(
    models.Shipment,
    [
      {
        shipment_no: "SHP-SWA-201",
        order_no: "SWA-PO-201",
        customer: "Swati Enterprise",
        dispatched_date: "2026-12-13",
        status: "in_transit",
        items: [{ code: "PRD-00442", name: "Antique Jhumka Cap", qty: 500, unit: "Pcs", rate: 6.5 }],
      },
    ],
    "shipment_no",
  );

  await upsertMany(
    models.SalesInvoice,
    [
      {
        invoice_no: "SWA/26-27/001",
        channel: "B2B",
        customer_name: "Zaveri Jewels Mumbai",
        gstin: "27AAACZ1111K1Z2",
        phone: "9820011223",
        invoice_date: "2026-12-11",
        items: [{ code: "PRD-00442", name: "Antique Jhumka Cap", qty: 150, unit: "Pcs", rate: 6.5, amount: 975, bags: ["SW-BAG-1001"] }],
        subtotal: 975,
        gst_rate: 12,
        gst_amount: 117,
        total: 1092,
        status: "Paid",
        notes: "FIFO issued from SW-BAG-1001",
      },
    ],
    "invoice_no",
  );

  await seedIfEmpty(models.StockMovement, [
    { type: "in", bag_code: "SW-BAG-1001", product_code: "PRD-00442", product_name: "Antique Jhumka Cap", unit: "Pcs", qty: 500, balance_after: 500, reference: "SHP-SWA-198", actor: "admin@swati.erp" },
    { type: "out", bag_code: "SW-BAG-1001", product_code: "PRD-00442", product_name: "Antique Jhumka Cap", unit: "Pcs", qty: 150, balance_after: 350, reference: "SWA/26-27/001", actor: "sales@swati.erp" },
  ]);

  await seedDashboardQr(
    models,
    "SWATI",
    [
      { company_code: "SWATI", product_code: "PRD-00511", product_name: "Antique Jhumka Cap", category: "Finished Goods", default_bag_weight_kg: 25, active: true },
    ],
    "2026-12-12",
  );
}

async function seedSudhi(models, sionaModels) {
  await upsertMany(
    models.Setting,
    [
      {
        key: "inventory",
        qr_width_mm: 50,
        qr_height_mm: 25,
        qr_scale: 1,
        fields: ["product_code", "product_name", "qty", "inward_date"],
        scanner_mode: "Keyboard wedge",
        audio_beep: true,
        strict_fifo: true,
      },
    ],
    "key",
  );

  await upsertMany(
    models.Product,
    [
      { code: "PRD-00621", name: "Export Bangle Core 2.4", unit: "Pcs", category: "Bangles", siona_stock: 3200, reorder_level: 800, rate: 11, hsn: "711790", active: true },
      { code: "PRD-00622", name: "Meenakari Kada Base", unit: "Pcs", category: "Kada", siona_stock: 950, reorder_level: 300, rate: 14, hsn: "711790", active: true },
      { code: "PRD-00623", name: "Export Resin Spacer", unit: "Kgs", category: "Beads", siona_stock: 60, reorder_level: 20, rate: 260, hsn: "392690", active: true },
    ],
    "code",
  );

  await upsertMany(
    models.Bag,
    [
      { bag_code: "SUD-BAG-01", product_code: "PRD-00621", product_name: "Export Bangle Core 2.4", qty: 800, original_qty: 1000, unit: "Pcs", inward_date: "2026-12-05", status: "In Stock", order_no: "SUD-ORD-301", challan_no: "CH-SUD-88", location: "Sudhi Godown" },
      { bag_code: "SUD-BAG-02", product_code: "PRD-00621", product_name: "Export Bangle Core 2.4", qty: 1000, original_qty: 1000, unit: "Pcs", inward_date: "2026-12-10", status: "In Stock", order_no: "SUD-ORD-301", challan_no: "CH-SUD-91", location: "Sudhi Godown" },
    ],
    "bag_code",
  );

  const sudhiOrder = await models.Order.findOneAndUpdate(
    { order_no: "SUD-ORD-302" },
    {
      $setOnInsert: {
        order_no: "SUD-ORD-302",
        sync_status: "Synced",
        customer: "Al-Noor Trading Dubai",
        priority: "Critical",
        target_date: "2026-12-22",
        placed_by: "admin@sudhi.erp",
        notes: "UAE export shipment priority",
        items: [{ code: "PRD-00621", name: "Export Bangle Core 2.4", qty: 5000, unit: "Pcs", siona_stock: 3200, shortfall: 1800 }],
        status: "In Production",
        qc_status: "Pending",
        step: 2,
        timeline: {
          1: "Siona (SUD-ORD-302): Raw Material Issue",
          2: "Siona (SUD-ORD-302): Machine Setup & Moulding",
        },
      },
    },
    { upsert: true, new: true },
  );

  const sionaSudhiOrder = await sionaModels.ProductionOrder.findOneAndUpdate(
    { order_no: "SUD-ORD-302" },
    {
      $setOnInsert: {
        order_no: "SUD-ORD-302",
        source_company: "SUDHI",
        external_order_id: sudhiOrder.id,
        brand: "Sudhi Impex",
        customer: "Al-Noor Trading Dubai",
        product_code: "PRD-00621",
        product_name: "Export Bangle Core 2.4",
        priority: "Critical",
        ordered_qty: 5000,
        unit: "Pcs",
        siona_stock: 3200,
        extra_to_produce: 1800,
        status: "In Production",
        step: 2,
        step_logs: [
          { step: 1, label: "Raw Material Issue", completed_at: "2026-12-12T08:30:00.000Z", produced_qty: 0, dispatched_qty: 0 },
          { step: 2, label: "Machine Setup & Moulding", completed_at: "2026-12-12T10:45:00.000Z", produced_qty: 0, dispatched_qty: 0 },
        ],
        dispatch_to: "Sudhi Impex",
      },
    },
    { upsert: true, new: true },
  );

  await models.Order.findByIdAndUpdate(sudhiOrder.id, {
    $set: { siona_order_ids: [sionaSudhiOrder.id] },
  });

  await seedIfEmpty(models.Shipment, [
    {
      order_no: "SUD-ORD-301",
      challan_no: "CH-SUD-95",
      vehicle: "GJ-05-BT-8910",
      driver: "Vikram Solanki",
      dispatched_date: "2026-12-13",
      status: "In Transit",
      items: [{ code: "PRD-00622", name: "Meenakari Kada Base", qty: 500, unit: "Pcs" }],
    },
  ]);

  await upsertMany(
    models.Invoice,
    [
      {
        invoice_no: "EXP/26-27/014",
        type: "Export",
        buyer: "Al-Noor Trading LLC",
        buyer_address: "Deira Gold Souq, Dubai, UAE",
        port: "Nhava Sheva (JNPT)",
        date: "2026-12-11",
        order_no: "SUD-ORD-301",
        vehicle: "MH-43-AW-2211",
        items: [{ code: "PRD-00621", name: "Export Bangle Core 2.4", qty: 200, unit: "Pcs", rate: 11, amount: 2200, bags: ["SUD-BAG-01"] }],
        subtotal: 2200,
        tax: 0,
        total: 2200,
        status: "Dispatched",
      },
    ],
    "invoice_no",
  );

  await seedIfEmpty(models.Movement, [
    { type: "Stock In", bag_code: "SUD-BAG-01", product_code: "PRD-00621", product_name: "Export Bangle Core 2.4", qty: 1000, unit: "Pcs", ref: "SUD-ORD-301", actor: "admin@sudhi.erp" },
    { type: "Stock Out", bag_code: "SUD-BAG-01", product_code: "PRD-00621", product_name: "Export Bangle Core 2.4", qty: 200, unit: "Pcs", ref: "EXP/26-27/014", actor: "dispatch@sudhi.erp" },
  ]);

  await seedDashboardQr(
    models,
    "SUDHI",
    [
      { company_code: "SUDHI", product_code: "PRD-00621", product_name: "Export Bangle Core 2.4", category: "Finished Goods", default_bag_weight_kg: 25, active: true },
    ],
    "2026-12-10",
  );
}

async function seedVilaano(models, sionaModels) {
  await seedIfEmpty(models.InventorySetting, [
    {
      label_width: 50,
      label_height: 25,
      qr_scale: 18,
      show_code: true,
      show_name: true,
      show_qty: true,
      show_date: true,
      scanner_mode: "Both",
      beep: true,
      strict_fifo: true,
      printer: "Citizen CL-S631II",
    },
  ]);

  await upsertMany(
    models.Product,
    [
      { code: "PRD-00731", name: "Pearl Claw Hair Clip 9cm", category: "Hair Clips", segment: "Adult Women", unit: "Pcs", siona_stock: 2400, vilaano_stock: 1200, price: 45, mrp: 99, active: true },
      { code: "PRD-00732", name: "Matte Pastel Butterfly Clip", category: "Hair Clips", segment: "Teen Girls", unit: "Pcs", siona_stock: 1500, vilaano_stock: 800, price: 32, mrp: 79, active: true },
      { code: "PRD-00733", name: "Mini Floral Snap Clip Set", category: "Hair Clips", segment: "Young Children", unit: "Pcs", siona_stock: 1800, vilaano_stock: 600, price: 28, mrp: 69, active: true },
    ],
    "code",
  );

  await upsertMany(
    models.InventoryBag,
    [
      { bag_code: "BAG-00731-001", product_code: "PRD-00731", product_name: "Pearl Claw Hair Clip 9cm", qty: 600, remaining: 400, inward_date: "2026-12-04", location: "Vilaano", unit: "Pcs", note: "Oldest FIFO bag" },
      { bag_code: "BAG-00731-002", product_code: "PRD-00731", product_name: "Pearl Claw Hair Clip 9cm", qty: 800, remaining: 800, inward_date: "2026-12-10", location: "Vilaano", unit: "Pcs", note: "Fresh batch" },
      { bag_code: "BAG-00732-001", product_code: "PRD-00732", product_name: "Matte Pastel Butterfly Clip", qty: 800, remaining: 800, inward_date: "2026-12-08", location: "Vilaano", unit: "Pcs" },
      { bag_code: "BAG-00733-001", product_code: "PRD-00733", product_name: "Mini Floral Snap Clip Set", qty: 600, remaining: 600, inward_date: "2026-12-09", location: "Vilaano", unit: "Pcs" },
    ],
    "bag_code",
  );

  const customers = await seedIfEmpty(models.Customer, [
    { name: "StyleHub Boutique", contact_person: "Neha Kapoor", mobile: "9819223344", email: "neha@stylehub.in", location: "Bandra West, Mumbai", gstin: "27AABCS8821D1Z9", stage: "Won", value: 85000, source: "Instagram", notes: "Repeat monthly pearl clip buyer", owner: "crm@vilaano.erp", last_activity: "Order VIL-401 confirmed", lat: 19.0596, lng: 72.8295 },
    { name: "Glow & Glaze Accessories", contact_person: "Pooja Mehta", mobile: "9820445566", email: "pooja@glowglaze.in", location: "Malad West, Mumbai", stage: "Proposal Sent", value: 42000, source: "WhatsApp", notes: "Requested pastel butterfly samples", owner: "crm@vilaano.erp", last_activity: "Sample dispatched via BlueDart", lat: 19.1829, lng: 72.8453 },
    { name: "Kiddo Trends Emporium", contact_person: "Aman Verma", mobile: "9892112233", email: "aman@kiddotrends.com", location: "CP Tank, Mumbai", stage: "Qualified", value: 30000, source: "Walk-in", notes: "Interested in Young Children snap clips", owner: "crm@vilaano.erp", last_activity: "Walk-in catalog shared", lat: 18.9548, lng: 72.8266 },
  ]);

  const firstCust = (await models.Customer.findOne({ name: "Glow & Glaze Accessories" })) || { id: "", name: "Glow & Glaze Accessories", mobile: "9820445566" };
  const wonCust = (await models.Customer.findOne({ name: "StyleHub Boutique" })) || { id: "", name: "StyleHub Boutique", mobile: "9819223344" };

  await seedIfEmpty(models.FollowUp, [
    {
      customer_id: firstCust.id,
      customer_name: firstCust.name,
      mobile: firstCust.mobile,
      type: "Call",
      due_at: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
      notify_at: new Date(Date.now() + 1 * 3600 * 1000).toISOString(),
      notes: "Confirm receipt of pastel sample box and share wholesale tier pricing",
      status: "pending",
      comments: [{ text: "Catalog PDF sent on WhatsApp", author: "Riya Sharma (CRM)", created_at: new Date().toISOString() }],
    },
    {
      customer_id: wonCust.id,
      customer_name: wonCust.name,
      mobile: wonCust.mobile,
      type: "Visit",
      due_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      notes: "Monthly shelf restock review",
      outcome: "Booked 1,500 pcs Pearl Claw clips",
      updated_by: "Riya Sharma (CRM)",
      updated_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      status: "completed",
      comments: [],
    },
  ]);

  await seedIfEmpty(models.SampleRequest, [
    {
      customer_id: firstCust.id,
      customer_name: firstCust.name,
      items: [
        { product_name: "Matte Pastel Butterfly Clip", quantity: "12", unit: "Pcs" },
        { product_name: "Mini Floral Snap Clip Set", quantity: "6", unit: "Sets" },
      ],
      delivery_mode: "Courier",
      courier_name: "BlueDart",
      tracking_id: "BD998123401IN",
      notes: "Send assorted pastel shades",
      status: "In Transit",
      timeline: [
        { status: "Requested", updated_by: "Riya Sharma (CRM)", updated_at: "2026-12-11T10:00:00.000Z", notes: "Logged after call" },
        { status: "Dispatched", updated_by: "Vilaano Admin", updated_at: "2026-12-12T16:30:00.000Z", notes: "BlueDart pickup completed" },
      ],
      created_by: "Riya Sharma (CRM)",
    },
  ]);

  const vilaanoOrder = await models.Order.findOneAndUpdate(
    { order_no: "VIL-401" },
    {
      $setOnInsert: {
        order_no: "VIL-401",
        sync_status: "Synced",
        brand: "Vilaano (Hair Clips)",
        customer_name: "StyleHub Boutique",
        priority: "High",
        target_date: "2026-12-21",
        placed_by: "admin@vilaano.erp",
        notes: "Pearl Claw restock order",
        items: [{ code: "PRD-00731", name: "Pearl Claw Hair Clip 9cm", qty: 1500, unit: "Pcs", siona_stock: 2400, shortfall: 0 }],
        timeline: [
          { done: true, note: "Siona (VIL-401): Raw Material Issue", at: "2026-12-12T09:00:00.000Z" },
          { done: false, note: "", at: "" },
          { done: false, note: "", at: "" },
          { done: false, note: "", at: "" },
          { done: false, note: "", at: "" },
          { done: false, note: "", at: "" },
          { done: false, note: "", at: "" },
          { done: false, note: "", at: "" },
          { done: false, note: "", at: "" },
        ],
        status: "In Production",
        total_qty: 1500,
        shortfall_total: 0,
      },
    },
    { upsert: true, new: true },
  );

  const sionaVilaanoOrder = await sionaModels.ProductionOrder.findOneAndUpdate(
    { order_no: "VIL-401" },
    {
      $setOnInsert: {
        order_no: "VIL-401",
        source_company: "VILAANO",
        external_order_id: vilaanoOrder.id,
        brand: "Vilaano",
        customer: "StyleHub Boutique",
        product_code: "PRD-00731",
        product_name: "Pearl Claw Hair Clip 9cm",
        priority: "High",
        ordered_qty: 1500,
        unit: "Pcs",
        siona_stock: 2400,
        extra_to_produce: 0,
        status: "In Production",
        step: 1,
        step_logs: [{ step: 1, label: "Raw Material Issue", completed_at: "2026-12-12T09:00:00.000Z", produced_qty: 0, dispatched_qty: 0 }],
        dispatch_to: "Vilaano",
      },
    },
    { upsert: true, new: true },
  );

  await models.Order.findByIdAndUpdate(vilaanoOrder.id, {
    $set: { siona_order_ids: [sionaVilaanoOrder.id] },
  });

  await upsertMany(
    models.EcomOrder,
    [
      { order_no: "AMZ-77102", marketplace: "Amazon", customer_name: "Ananya Desai", items: [{ code: "PRD-00731", name: "Pearl Claw Hair Clip 9cm", qty: 4 }], status: "New", total: 396 },
      { order_no: "FLK-55210", marketplace: "Flipkart", customer_name: "Sneha Nair", items: [{ code: "PRD-00732", name: "Matte Pastel Butterfly Clip", qty: 6 }], status: "Packing", total: 474 },
      { order_no: "WEB-10205", marketplace: "Vilaano Website", customer_name: "Kavya Joshi", items: [{ code: "PRD-00733", name: "Mini Floral Snap Clip Set", qty: 3 }], status: "Dispatched", awb: "DELH992011", dispatch_date: "2026-12-13", total: 207 },
    ],
    "order_no",
  );

  await upsertMany(
    models.TransitShipment,
    [
      {
        shipment_no: "TRN-VIL-089",
        order_no: "VIL-401",
        dispatch_date: "2026-12-13",
        expected_date: "2026-12-15",
        bags: 2,
        total_qty: 1000,
        status: "In Transit",
        items: [{ code: "PRD-00731", name: "Pearl Claw Hair Clip 9cm", qty: 1000, bag_code: "BAG-00731-003" }],
        note: "Dispatched from Siona Plasto",
      },
    ],
    "shipment_no",
  );

  await upsertMany(
    models.Sale,
    [
      {
        invoice_no: "VIL/26-27/1001",
        channel: "Retail",
        customer_name: "Walk-in Boutique Buyer",
        mobile: "9876543210",
        items: [{ code: "PRD-00731", name: "Pearl Claw Hair Clip 9cm", qty: 200, price: 45, amount: 9000 }],
        subtotal: 9000,
        gst: 1080,
        total: 10080,
        payment_mode: "UPI",
        sold_by: "admin@vilaano.erp",
      },
    ],
    "invoice_no",
  );

  await seedIfEmpty(models.StockMovement, [
    { type: "Stock In", bag_code: "BAG-00731-001", product_code: "PRD-00731", product_name: "Pearl Claw Hair Clip 9cm", qty: 600, reference: "Opening Stock", actor: "admin@vilaano.erp" },
    { type: "Stock Out", bag_code: "BAG-00731-001", product_code: "PRD-00731", product_name: "Pearl Claw Hair Clip 9cm", qty: 200, reference: "VIL/26-27/1001", actor: "admin@vilaano.erp" },
  ]);

  const lead = await models.CustomerLead.findOneAndUpdate(
    { customer_name: "Meera Shah" },
    {
      $setOnInsert: {
        customer_name: "Meera Shah",
        business_name: "Meera Hair & Bridal Studio",
        mobile: "9833001122",
        email: "meera@bridalstudio.in",
        city_location: "Andheri West, Mumbai",
        gps_coordinates: "19.1364, 72.8296",
        lead_source: "Instagram",
        stage: "Sample Sent",
        estimated_value_inr: 65000,
        has_sample_request: true,
        sample_sku_code: "PRD-00733",
        next_followup_date: "2026-12-16",
        next_followup_time: "11:30",
        followup_done: false,
        latest_note: "Liked bridal pearl clip range, awaiting sample feedback",
        updated_by: "crm@vilaano.erp",
        updated_at: new Date().toISOString(),
      },
    },
    { upsert: true, new: true },
  );

  await seedIfEmpty(models.CustomerActivity, [
    {
      customer_id: lead.id,
      action_type: "CREATED",
      description: "Lead captured from Instagram DM",
      gps_coordinates: "19.1364, 72.8296",
      logged_by: "crm@vilaano.erp",
      timestamp: "2026-12-10T10:30:00.000Z",
    },
    {
      customer_id: lead.id,
      action_type: "SAMPLE_REQUESTED",
      description: "Requested sample kit for PRD-00733",
      gps_coordinates: "19.1364, 72.8296",
      logged_by: "crm@vilaano.erp",
      timestamp: "2026-12-11T14:00:00.000Z",
    },
  ]);

  await seedDashboardQr(
    models,
    "VILAANO",
    [
      { company_code: "VILAANO", product_code: "PRD-00731", product_name: "Pearl Claw Hair Clip 9cm", category: "Finished Goods", default_bag_weight_kg: 12, active: true },
      { company_code: "VILAANO", product_code: "PRD-00733", product_name: "Mini Floral Snap Clip Set", category: "Accessories", default_bag_weight_kg: 12, active: true },
    ],
    "2026-12-11",
  );
}

async function runSeed() {
  try {
    await connectAllDatabases();
    const modelsMap = initModels();

    if (isFresh) {
      console.log("[SEED] --fresh flag detected: clearing existing collections...");
      await clearAllModels(modelsMap);
    }

    await seedUsers(modelsMap);
    await seedSiona(modelsMap.siona);
    await seedSwati(modelsMap.swati, modelsMap.siona);
    await seedSudhi(modelsMap.sudhi, modelsMap.siona);
    await seedVilaano(modelsMap.vilaano, modelsMap.siona);

    console.log("[SEED] Successfully seeded dummy data across all 4 databases (siona_erp, swati_erp, sudhi_erp, vilaano_erp).");
    console.log("[SEED] Default login password for all seeded accounts: Password@123");
  } catch (err) {
    console.error("[SEED] Failed:", err);
    process.exitCode = 1;
  } finally {
    await closeAllDatabases();
  }
}

runSeed();
