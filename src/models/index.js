import { getConnection } from "../config/databases.js";
import {
  inwardBatchSchema,
  movementLogSchema,
  qrBagUnitSchema,
  qrProductSchema,
  qrSettingsSchema,
  userSchema,
} from "./schemas/common.js";
import {
  companyAppLinksSchema,
  companySchema,
  customerActivitySchema,
  customerLeadSchema,
  taskSchema,
} from "./schemas/dashboard.js";
import {
  plantSettingSchema,
  powderBagSchema,
  powderIssueSchema,
  sionaProductSchema,
  sionaProductionOrderSchema,
  sionaSaleSchema,
  sionaShipmentSchema,
} from "./schemas/siona.js";
import {
  erpSettingSchema,
  salesInvoiceSchema,
  swatiInventoryBagSchema,
  swatiProductSchema,
  swatiProductionOrderSchema,
  swatiShipmentSchema,
  swatiStockMovementSchema,
} from "./schemas/swati.js";
import {
  sudhiBagSchema,
  sudhiInvoiceSchema,
  sudhiMovementSchema,
  sudhiOrderSchema,
  sudhiProductSchema,
  sudhiSettingSchema,
  sudhiShipmentSchema,
} from "./schemas/sudhi.js";
import {
  customerSchema,
  ecomOrderSchema,
  followUpSchema,
  inventorySettingSchema,
  sampleRequestSchema,
  transitShipmentSchema,
  vilaanoInventoryBagSchema,
  vilaanoOrderSchema,
  vilaanoProductSchema,
  vilaanoSaleSchema,
  vilaanoStockMovementSchema,
} from "./schemas/vilaano.js";

const registry = {};

function getOrCreateModel(conn, name, schema, collection) {
  if (conn.models[name]) return conn.models[name];
  return conn.model(name, schema, collection);
}

function registerQrModels(conn) {
  return {
    QrProduct: getOrCreateModel(conn, "QrProduct", qrProductSchema, "qr_products"),
    InwardBatch: getOrCreateModel(conn, "InwardBatch", inwardBatchSchema, "inward_batches"),
    QRBagUnit: getOrCreateModel(conn, "QRBagUnit", qrBagUnitSchema, "qr_bag_units"),
    MovementLog: getOrCreateModel(conn, "MovementLog", movementLogSchema, "movement_logs"),
    QRSettings: getOrCreateModel(conn, "QRSettings", qrSettingsSchema, "qr_settings"),
  };
}

export function initModels() {
  const sionaConn = getConnection("siona");
  const swatiConn = getConnection("swati");
  const sudhiConn = getConnection("sudhi");
  const vilaanoConn = getConnection("vilaano");

  registry.siona = {
    User: getOrCreateModel(sionaConn, "User", userSchema, "users"),
    PlantSetting: getOrCreateModel(sionaConn, "PlantSetting", plantSettingSchema, "plant_settings"),
    PowderBag: getOrCreateModel(sionaConn, "PowderBag", powderBagSchema, "powder_bags"),
    PowderIssue: getOrCreateModel(sionaConn, "PowderIssue", powderIssueSchema, "powder_issues"),
    Product: getOrCreateModel(sionaConn, "Product", sionaProductSchema, "products"),
    ProductionOrder: getOrCreateModel(sionaConn, "ProductionOrder", sionaProductionOrderSchema, "production_orders"),
    Sale: getOrCreateModel(sionaConn, "Sale", sionaSaleSchema, "sales"),
    Shipment: getOrCreateModel(sionaConn, "Shipment", sionaShipmentSchema, "shipments"),
    // Master Dashboard control-plane collections live on the first/primary DB (Siona)
    Company: getOrCreateModel(sionaConn, "Company", companySchema, "companies"),
    CompanyAppLinks: getOrCreateModel(sionaConn, "CompanyAppLinks", companyAppLinksSchema, "company_app_links"),
    Task: getOrCreateModel(sionaConn, "Task", taskSchema, "tasks"),
    ...registerQrModels(sionaConn),
  };

  registry.swati = {
    User: getOrCreateModel(swatiConn, "User", userSchema, "users"),
    ErpSetting: getOrCreateModel(swatiConn, "ErpSetting", erpSettingSchema, "erp_settings"),
    InventoryBag: getOrCreateModel(swatiConn, "InventoryBag", swatiInventoryBagSchema, "inventory_bags"),
    Product: getOrCreateModel(swatiConn, "Product", swatiProductSchema, "products"),
    ProductionOrder: getOrCreateModel(swatiConn, "ProductionOrder", swatiProductionOrderSchema, "production_orders"),
    SalesInvoice: getOrCreateModel(swatiConn, "SalesInvoice", salesInvoiceSchema, "sales_invoices"),
    Shipment: getOrCreateModel(swatiConn, "Shipment", swatiShipmentSchema, "shipments"),
    StockMovement: getOrCreateModel(swatiConn, "StockMovement", swatiStockMovementSchema, "stock_movements"),
    ...registerQrModels(swatiConn),
  };

  registry.sudhi = {
    User: getOrCreateModel(sudhiConn, "User", userSchema, "users"),
    Bag: getOrCreateModel(sudhiConn, "Bag", sudhiBagSchema, "bags"),
    Invoice: getOrCreateModel(sudhiConn, "Invoice", sudhiInvoiceSchema, "invoices"),
    Movement: getOrCreateModel(sudhiConn, "Movement", sudhiMovementSchema, "movements"),
    Order: getOrCreateModel(sudhiConn, "Order", sudhiOrderSchema, "orders"),
    Product: getOrCreateModel(sudhiConn, "Product", sudhiProductSchema, "products"),
    Setting: getOrCreateModel(sudhiConn, "Setting", sudhiSettingSchema, "settings"),
    Shipment: getOrCreateModel(sudhiConn, "Shipment", sudhiShipmentSchema, "shipments"),
    ...registerQrModels(sudhiConn),
  };

  registry.vilaano = {
    User: getOrCreateModel(vilaanoConn, "User", userSchema, "users"),
    Customer: getOrCreateModel(vilaanoConn, "Customer", customerSchema, "customers"),
    EcomOrder: getOrCreateModel(vilaanoConn, "EcomOrder", ecomOrderSchema, "ecom_orders"),
    FollowUp: getOrCreateModel(vilaanoConn, "FollowUp", followUpSchema, "follow_ups"),
    InventoryBag: getOrCreateModel(vilaanoConn, "InventoryBag", vilaanoInventoryBagSchema, "inventory_bags"),
    InventorySetting: getOrCreateModel(vilaanoConn, "InventorySetting", inventorySettingSchema, "inventory_settings"),
    Order: getOrCreateModel(vilaanoConn, "Order", vilaanoOrderSchema, "orders"),
    Product: getOrCreateModel(vilaanoConn, "Product", vilaanoProductSchema, "products"),
    Sale: getOrCreateModel(vilaanoConn, "Sale", vilaanoSaleSchema, "sales"),
    SampleRequest: getOrCreateModel(vilaanoConn, "SampleRequest", sampleRequestSchema, "sample_requests"),
    StockMovement: getOrCreateModel(vilaanoConn, "StockMovement", vilaanoStockMovementSchema, "stock_movements"),
    TransitShipment: getOrCreateModel(vilaanoConn, "TransitShipment", transitShipmentSchema, "transit_shipments"),
    CustomerLead: getOrCreateModel(vilaanoConn, "CustomerLead", customerLeadSchema, "customer_leads"),
    CustomerActivity: getOrCreateModel(vilaanoConn, "CustomerActivity", customerActivitySchema, "customer_activities"),
    ...registerQrModels(vilaanoConn),
  };

  return registry;
}

export function getCompanyModels(companyKey) {
  const models = registry[companyKey];
  if (!models) {
    throw new Error(`No models registered for company "${companyKey}"`);
  }
  return models;
}

export function getAllModels() {
  return registry;
}
