import mongoose from "mongoose";
import { createEntitySchema } from "./common.js";

export const erpSettingSchema = createEntitySchema({
  key: { type: String, required: true, unique: true },
  sticker_width_mm: { type: Number, default: 50 },
  sticker_height_mm: { type: Number, default: 25 },
  qr_scale: { type: Number, default: 100 },
  show_company: { type: Boolean, default: true },
  show_product: { type: Boolean, default: true },
  show_bag_code: { type: Boolean, default: true },
  show_qty: { type: Boolean, default: true },
  show_date: { type: Boolean, default: true },
  show_code: { type: Boolean, default: true },
  scanner_mode: { type: String, enum: ["usb", "camera"], default: "usb" },
  beep: { type: Boolean, default: true },
  strict_fifo: { type: Boolean, default: true },
});

export const swatiInventoryBagSchema = createEntitySchema({
  bag_code: { type: String, required: true, unique: true },
  product_code: { type: String, required: true, index: true },
  product_name: { type: String, default: "" },
  unit: { type: String, enum: ["Kgs", "Pcs"], default: "Pcs" },
  qty_in: { type: Number, required: true },
  qty_remaining: { type: Number, default: 0 },
  inward_date: { type: String, default: "", index: true },
  location: { type: String, default: "Swati Godown" },
  rate: { type: Number, default: 0 },
  source: { type: String, enum: ["Siona", "Opening", "Return"], default: "Siona" },
  status: { type: String, enum: ["in_stock", "consumed"], default: "in_stock", index: true },
  shipment_no: { type: String, default: "" },
  note: { type: String, default: "" },
});

export const swatiProductSchema = createEntitySchema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  unit: { type: String, enum: ["Kgs", "Pcs"], required: true },
  category: { type: String, default: "" },
  siona_stock: { type: Number, default: 0 },
  rate: { type: Number, default: 0 },
  reorder_level: { type: Number, default: 0 },
});

const swatiOrderItemSchema = new mongoose.Schema(
  {
    code: String,
    name: String,
    qty: Number,
    unit: String,
    siona_stock: Number,
    shortfall: Number,
  },
  { _id: false },
);

const swatiOrderStepSchema = new mongoose.Schema(
  {
    step: Number,
    title: String,
    note: String,
    done: Boolean,
  },
  { _id: false },
);

export const swatiProductionOrderSchema = createEntitySchema({
  order_no: { type: String, required: true, unique: true },
  siona_order_ids: { type: [String], default: [] },
  sync_status: { type: String, enum: ["Pending", "Synced", "Failed"], default: "Pending" },
  brand: { type: String, default: "Swati Enterprise" },
  customer: { type: String, default: "" },
  customer_name: { type: String, default: "" },
  priority: { type: String, enum: ["Critical", "High", "Normal"], required: true, default: "Normal" },
  target_date: { type: String, default: "" },
  placed_by: { type: String, default: "" },
  notes: { type: String, default: "" },
  status: {
    type: String,
    enum: ["In Production", "Plating", "QC Pending", "Ready", "Dispatched", "Closed", "Completed"],
    default: "In Production",
  },
  progress: { type: Number, default: 0 },
  current_step: { type: Number, default: 0 },
  step_logs: { type: [mongoose.Schema.Types.Mixed], default: [] },
  items: { type: [swatiOrderItemSchema], default: [] },
  steps: { type: [swatiOrderStepSchema], default: [] },
});

const swatiInvoiceItemSchema = new mongoose.Schema(
  {
    code: String,
    name: String,
    qty: Number,
    unit: String,
    rate: Number,
    amount: Number,
    bags: [String],
  },
  { _id: false },
);

export const salesInvoiceSchema = createEntitySchema({
  invoice_no: { type: String, required: true, unique: true },
  channel: { type: String, enum: ["Retail", "B2B"], required: true },
  customer_name: { type: String, default: "" },
  gstin: { type: String, default: "" },
  phone: { type: String, default: "" },
  invoice_date: { type: String, default: "" },
  items: { type: [swatiInvoiceItemSchema], default: [] },
  subtotal: { type: Number, default: 0 },
  gst_rate: { type: Number, default: 18 },
  gst_amount: { type: Number, default: 0 },
  total: { type: Number, required: true },
  status: { type: String, enum: ["Paid", "Unpaid"], default: "Paid" },
  notes: { type: String, default: "" },
});

const swatiShipmentItemSchema = new mongoose.Schema(
  {
    code: String,
    name: String,
    qty: Number,
    unit: String,
    rate: Number,
  },
  { _id: false },
);

export const swatiShipmentSchema = createEntitySchema({
  shipment_no: { type: String, required: true, unique: true },
  order_no: { type: String, default: "" },
  customer: { type: String, default: "" },
  dispatched_date: { type: String, default: "" },
  received_date: { type: String, default: "" },
  status: { type: String, enum: ["in_transit", "received"], default: "in_transit", required: true },
  items: { type: [swatiShipmentItemSchema], default: [] },
});

export const swatiStockMovementSchema = createEntitySchema({
  type: { type: String, enum: ["in", "out"], required: true },
  bag_code: { type: String, default: "" },
  product_code: { type: String, default: "", index: true },
  product_name: { type: String, default: "" },
  unit: { type: String, default: "Pcs" },
  qty: { type: Number, required: true },
  balance_after: { type: Number, default: 0 },
  reference: { type: String, default: "" },
  note: { type: String, default: "" },
  actor: { type: String, default: "" },
});
