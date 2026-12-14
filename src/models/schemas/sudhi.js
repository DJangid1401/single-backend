import mongoose from "mongoose";
import { createEntitySchema } from "./common.js";

export const sudhiBagSchema = createEntitySchema({
  bag_code: { type: String, required: true, unique: true },
  product_code: { type: String, required: true, index: true },
  product_name: { type: String, default: "" },
  qty: { type: Number, required: true },
  original_qty: { type: Number, default: 0 },
  unit: { type: String, default: "Pcs" },
  inward_date: { type: String, required: true, index: true },
  status: { type: String, enum: ["In Stock", "Consumed", "In Transit"], default: "In Stock", index: true },
  order_no: { type: String, default: "" },
  challan_no: { type: String, default: "" },
  location: { type: String, default: "Sudhi Godown" },
});

const sudhiInvoiceItemSchema = new mongoose.Schema(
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

export const sudhiInvoiceSchema = createEntitySchema({
  invoice_no: { type: String, required: true, unique: true },
  type: { type: String, enum: ["Export", "B2B"], default: "Export" },
  buyer: { type: String, required: true },
  buyer_address: { type: String, default: "" },
  port: { type: String, default: "" },
  date: { type: String, default: "" },
  order_no: { type: String, default: "" },
  vehicle: { type: String, default: "" },
  items: { type: [sudhiInvoiceItemSchema], required: true, default: [] },
  subtotal: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  status: { type: String, enum: ["Draft", "Dispatched", "Paid"], default: "Draft" },
});

export const sudhiMovementSchema = createEntitySchema({
  type: {
    type: String,
    enum: ["Stock In", "Stock Out", "In Transit", "Received", "Adjustment"],
    required: true,
  },
  bag_code: { type: String, default: "" },
  product_code: { type: String, required: true, index: true },
  product_name: { type: String, default: "" },
  qty: { type: Number, required: true },
  unit: { type: String, default: "Pcs" },
  ref: { type: String, default: "" },
  note: { type: String, default: "" },
  actor: { type: String, default: "" },
});

const sudhiOrderItemSchema = new mongoose.Schema(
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

export const sudhiOrderSchema = createEntitySchema({
  order_no: { type: String, required: true, unique: true },
  siona_order_ids: { type: [String], default: [] },
  sync_status: { type: String, enum: ["Pending", "Synced", "Failed"], default: "Pending" },
  customer: { type: String, required: true },
  priority: { type: String, enum: ["High", "Critical", "Normal"], default: "Normal" },
  target_date: { type: String, default: "" },
  placed_by: { type: String, default: "" },
  notes: { type: String, default: "" },
  items: { type: [sudhiOrderItemSchema], required: true, default: [] },
  status: {
    type: String,
    enum: ["In Production", "In Transit", "Received", "Completed", "Cancelled"],
    default: "In Production",
  },
  qc_status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending" },
  step: { type: Number, default: 1 },
  timeline: { type: mongoose.Schema.Types.Mixed, default: {} },
});

export const sudhiProductSchema = createEntitySchema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  unit: { type: String, enum: ["Pcs", "Kgs"], required: true },
  category: { type: String, default: "" },
  siona_stock: { type: Number, default: 0 },
  reorder_level: { type: Number, default: 0 },
  rate: { type: Number, default: 0 },
  hsn: { type: String, default: "" },
  active: { type: Boolean, default: true },
});

export const sudhiSettingSchema = createEntitySchema({
  key: { type: String, required: true, unique: true },
  qr_width_mm: { type: Number, default: 50 },
  qr_height_mm: { type: Number, default: 25 },
  qr_scale: { type: Number, default: 1 },
  fields: { type: [String], default: ["product_code", "product_name", "qty", "inward_date"] },
  scanner_mode: { type: String, enum: ["Keyboard wedge", "Camera"], default: "Keyboard wedge" },
  audio_beep: { type: Boolean, default: true },
  strict_fifo: { type: Boolean, default: true },
});

const sudhiShipmentItemSchema = new mongoose.Schema(
  {
    code: String,
    name: String,
    qty: Number,
    unit: String,
  },
  { _id: false },
);

export const sudhiShipmentSchema = createEntitySchema({
  order_no: { type: String, required: true, index: true },
  challan_no: { type: String, default: "" },
  vehicle: { type: String, default: "" },
  driver: { type: String, default: "" },
  dispatched_date: { type: String, default: "" },
  received_date: { type: String, default: "" },
  status: { type: String, enum: ["In Transit", "Received"], default: "In Transit", required: true },
  items: { type: [sudhiShipmentItemSchema], default: [] },
});
