import cluster from "node:cluster";
import { getDatabaseHealth } from "../config/databases.js";
import { getAllModels, getCompanyModels } from "../models/index.js";
import { store } from "../store/index.js";
import { renderJson } from "../views/apiResponse.js";

export function healthCheck(_req, res) {
  const databases = getDatabaseHealth();
  const allConnected = Object.values(databases).every((d) => d.status === "connected");
  return renderJson(
    res,
    {
      ok: allConnected,
      service: "erp-unified-backend",
      worker: {
        id: cluster.worker?.id || 0,
        pid: process.pid,
        clustered: cluster.isWorker,
      },
      timestamp: new Date().toISOString(),
      databases,
    },
    allConnected ? 200 : 503,
  );
}

export function getStoreState(_req, res) {
  return renderJson(res, store.getState());
}

export async function getMeta(_req, res) {
  const all = getAllModels();
  const entitiesByDb = Object.fromEntries(
    Object.entries(all).map(([dbKey, models]) => [dbKey, Object.keys(models)]),
  );

  return renderJson(res, {
    service: "erp-unified-backend",
    architecture: "MVC",
    databases: getDatabaseHealth(),
    entitiesByDb,
    dashboardContextEntities: [
      "Company",
      "CompanyAppLinks",
      "Task",
      "CustomerLead",
      "CustomerActivity",
      "Product",
      "InwardBatch",
      "QRBagUnit",
      "MovementLog",
      "QRSettings",
    ],
  });
}

export async function getDashboardSummary(_req, res) {
  const siona = getCompanyModels("siona");
  const swati = getCompanyModels("swati");
  const sudhi = getCompanyModels("sudhi");
  const vilaano = getCompanyModels("vilaano");

  const [
    companies,
    appLinks,
    openTasks,
    sionaBags,
    sionaOrdersPending,
    sionaShipmentsTransit,
    swatiBags,
    swatiOrdersPending,
    swatiShipmentsTransit,
    sudhiBags,
    sudhiOrdersPending,
    sudhiShipmentsTransit,
    vilaanoBags,
    vilaanoOrdersPending,
    vilaanoEcomNew,
    vilaanoFollowUpsPending,
    vilaanoCustomers,
    recentSionaLogs,
    recentSwatiLogs,
    recentSudhiLogs,
    recentVilaanoLogs,
  ] = await Promise.all([
    siona.Company.find().sort({ company_code: 1 }),
    siona.CompanyAppLinks.find().sort({ company_code: 1 }),
    siona.Task.countDocuments({ status: "OPEN" }),
    siona.PowderBag.aggregate([
      { $match: { status: { $ne: "Empty" } } },
      { $group: { _id: null, count: { $sum: 1 }, total_kg: { $sum: "$remaining_weight_kg" } } },
    ]),
    siona.ProductionOrder.countDocuments({ status: { $in: ["Pending", "In Production", "QC Pending"] } }),
    siona.Shipment.countDocuments({ status: "In Transit" }),
    swati.InventoryBag.aggregate([
      { $match: { status: "in_stock" } },
      { $group: { _id: null, count: { $sum: 1 }, total_qty: { $sum: "$qty_remaining" } } },
    ]),
    swati.ProductionOrder.countDocuments({ status: { $in: ["In Production", "Plating", "QC Pending"] } }),
    swati.Shipment.countDocuments({ status: "in_transit" }),
    sudhi.Bag.aggregate([
      { $match: { status: "In Stock" } },
      { $group: { _id: null, count: { $sum: 1 }, total_qty: { $sum: "$qty" } } },
    ]),
    sudhi.Order.countDocuments({ status: { $in: ["In Production", "In Transit"] } }),
    sudhi.Shipment.countDocuments({ status: "In Transit" }),
    vilaano.InventoryBag.aggregate([
      { $match: { remaining: { $gt: 0 } } },
      { $group: { _id: null, count: { $sum: 1 }, total_qty: { $sum: "$remaining" } } },
    ]),
    vilaano.Order.countDocuments({ status: { $in: ["In Production", "QC Pending"] } }),
    vilaano.EcomOrder.countDocuments({ status: { $in: ["New", "Packing"] } }),
    vilaano.FollowUp.countDocuments({ status: "pending" }),
    vilaano.Customer.countDocuments(),
    siona.MovementLog.find().sort({ timestamp: -1 }).limit(5),
    swati.MovementLog.find().sort({ timestamp: -1 }).limit(5),
    sudhi.MovementLog.find().sort({ timestamp: -1 }).limit(5),
    vilaano.MovementLog.find().sort({ timestamp: -1 }).limit(5),
  ]);

  const recentMovements = [
    ...recentSionaLogs,
    ...recentSwatiLogs,
    ...recentSudhiLogs,
    ...recentVilaanoLogs,
  ]
    .map((m) => m.toJSON())
    .sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")))
    .slice(0, 12);

  return renderJson(res, {
    companies: companies.map((c) => c.toJSON()),
    appLinks: appLinks.map((l) => l.toJSON()),
    openTasks,
    metrics: {
      SIONA: {
        active_bags: sionaBags[0]?.count || 0,
        remaining_kg: Math.round((sionaBags[0]?.total_kg || 0) * 100) / 100,
        pending_orders: sionaOrdersPending,
        in_transit_shipments: sionaShipmentsTransit,
      },
      SWATI: {
        active_bags: swatiBags[0]?.count || 0,
        total_qty: Math.round((swatiBags[0]?.total_qty || 0) * 100) / 100,
        pending_orders: swatiOrdersPending,
        in_transit_shipments: swatiShipmentsTransit,
      },
      SUDHI: {
        active_bags: sudhiBags[0]?.count || 0,
        total_qty: Math.round((sudhiBags[0]?.total_qty || 0) * 100) / 100,
        pending_orders: sudhiOrdersPending,
        in_transit_shipments: sudhiShipmentsTransit,
      },
      VILAANO: {
        active_bags: vilaanoBags[0]?.count || 0,
        total_qty: Math.round((vilaanoBags[0]?.total_qty || 0) * 100) / 100,
        pending_orders: vilaanoOrdersPending,
        pending_ecom_orders: vilaanoEcomNew,
        pending_followups: vilaanoFollowUpsPending,
        customers: vilaanoCustomers,
      },
    },
    recentMovements,
  });
}
