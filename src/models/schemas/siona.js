import mongoose from "mongoose";
import { createEntitySchema } from "./common.js";

export const plantSettingSchema = createEntitySchema({
  plant_name: { type: String, required: true },
  fiscal_year: { type: String, default: "2026-27" },
  sticker_width: { type: Number, default: 50 },
  sticker_height: { type: Number, default: 25 },
  qr_scale: { type: Number, default: 90 },
  scanner_mode: {
    type: String,
    enum: ["Handheld Scanner", "Device Camera", "Both"],
    default: "Both",
  },
  zones: { type: [String], default: ["Zone A1", "Zone A2", "Zone B1", "Zone C1"] },
  strict_fifo: { type: Boolean, default: true },
  powder_brands: { type: [String], default: ["Brand 1", "Brand 2", "Brand 3", "Brand 4"] },
  powder_qualities: { type: [String], default: ["Quality 1", "Quality 2"] },
});

export const powderBagSchema = createEntitySchema({
  bag_id: { type: String, required: true, unique: true },
  brand: { type: String, default: "" },
  quality: { type: String, required: true, index: true },
  qr_payload: { type: String, default: "" },
  supplier: { type: String, default: "" },
  invoice_no: { type: String, default: "" },
  zone: { type: String, default: "" },
  location: {
    type: String,
    enum: ["Warehouse", "Production Unit"],
    default: "Warehouse",
    required: true,
    index: true,
  },
  moved_to_production_at: { type: String, default: "" },
  assigned_machine: { type: String, default: "" },
  inward_date: { type: String, required: true, index: true },
  seq: { type: Number, default: 0, index: true },
  initial_weight_kg: { type: Number, default: 25 },
  remaining_weight_kg: { type: Number, default: 25 },
  used_kg: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ["Sealed", "Opened / Half-Used", "Empty"],
    default: "Sealed",
    required: true,
    index: true,
  },
});

export const powderIssueSchema = createEntitySchema({
  bag_id: { type: String, required: true, index: true },
  brand: { type: String, default: "" },
  quality: { type: String, default: "" },
  order_no: { type: String, default: "" },
  machine: { type: String, default: "" },
  assigned_machine: { type: String, default: "" },
  kg: { type: Number, required: true },
  action: {
    type: String,
    enum: [
      "Inward to Warehouse",
      "Issue to Production",
      "Usage",
      "Half-Opened / Partial Use",
      "Machine Consumed",
    ],
    default: "Issue to Production",
  },
  remaining_after: { type: Number, default: 0 },
  issued_by: { type: String, default: "" },
  issued_at: { type: String, default: () => new Date().toISOString() },
});

export const sionaProductSchema = createEntitySchema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  brand: {
    type: String,
    enum: ["Swati Enterprise", "Sudhi Impex", "Vilaano"],
    required: true,
  },
  unit: { type: String, enum: ["Kgs", "Pcs"], required: true },
  stock: { type: Number, default: 0 },
  min_stock: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ["Optimal", "Low Stock", "Out of Stock"],
    default: "Optimal",
    required: true,
  },
  rate: { type: Number, default: 0 },
  hsn: { type: String, default: "" },
  gst_rate: { type: Number, default: 18 },
});

const stepLogSchema = new mongoose.Schema(
  {
    step: Number,
    label: String,
    completed_at: String,
    produced_qty: Number,
    dispatched_qty: Number,
  },
  { _id: false },
);

export const sionaProductionOrderSchema = createEntitySchema({
  order_no: { type: String, required: true, unique: true },
  source_company: {
    type: String,
    enum: ["SIONA", "VILAANO", "SWATI", "SUDHI"],
    default: "SIONA",
  },
  external_order_id: { type: String, default: "", index: true },
  brand: {
    type: String,
    enum: ["Swati Enterprise", "Sudhi Impex", "Vilaano"],
    required: true,
  },
  customer: { type: String, default: "" },
  product_code: { type: String, default: "" },
  product_name: { type: String, required: true },
  priority: { type: String, enum: ["Critical", "High", "Normal"], default: "Normal" },
  ordered_qty: { type: Number, default: 0 },
  unit: { type: String, default: "Pcs" },
  siona_stock: { type: Number, default: 0 },
  extra_to_produce: { type: Number, default: 0 },
  produced_qty: { type: Number, default: 0 },
  dispatched_qty: { type: Number, default: 0 },
  machine: { type: String, default: "" },
  operator: { type: String, default: "" },
  powder_kg: { type: Number, default: 0 },
  powder_bags: { type: Number, default: 0 },
  powder_q1: { type: Number, default: 0 },
  powder_q2: { type: Number, default: 0 },
  powder_q3: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ["Pending", "In Production", "QC Pending", "In Transit", "Completed"],
    default: "Pending",
    required: true,
  },
  step: { type: Number, default: 0 },
  step_logs: { type: [stepLogSchema], default: [] },
  qc1: { type: String, enum: ["Pending", "Approved"], default: "Pending" },
  qc2: { type: String, enum: ["Pending", "Approved"], default: "Pending" },
  outsourced: { type: Boolean, default: false },
  vendor: { type: String, default: "" },
  return_pcs_wt: { type: Number, default: 0 },
  return_runner_wt: { type: Number, default: 0 },
  challan_no: { type: String, default: "" },
  vehicle: { type: String, default: "" },
  driver: { type: String, default: "" },
  dispatch_to: { type: String, default: "" },
  bopp_kg: { type: Number, default: 0 },
  spring_pcs: { type: Number, default: 0 },
  pin_pcs: { type: Number, default: 0 },
  notes: { type: String, default: "" },
});

const sionaSaleItemSchema = new mongoose.Schema(
  {
    code: String,
    name: String,
    qty: Number,
    rate: Number,
    unit: String,
    amount: Number,
  },
  { _id: false },
);

export const sionaSaleSchema = createEntitySchema({
  invoice_no: { type: String, required: true, unique: true },
  customer_name: { type: String, required: true },
  customer_gstin: { type: String, default: "" },
  invoice_date: { type: String, default: "" },
  items: { type: [sionaSaleItemSchema], default: [] },
  subtotal: { type: Number, default: 0 },
  gst_rate: { type: Number, default: 18 },
  gst_amount: { type: Number, default: 0 },
  total: { type: Number, required: true },
  payment_mode: {
    type: String,
    enum: ["Cash", "UPI", "Card", "Bank Transfer", "Credit"],
    default: "Bank Transfer",
  },
  status: { type: String, enum: ["Paid", "Unpaid"], required: true, default: "Paid" },
  notes: { type: String, default: "" },
});

export const sionaShipmentSchema = createEntitySchema({
  order_no: { type: String, required: true, index: true },
  towards: { type: String, required: true },
  challan_no: { type: String, default: "" },
  vehicle: { type: String, default: "" },
  driver: { type: String, default: "" },
  dispatched_on: { type: String, default: "" },
  status: { type: String, enum: ["In Transit", "Received"], default: "In Transit", required: true },
  received_on: { type: String, default: "" },
  product_code: { type: String, default: "" },
  qty: { type: Number, default: 0 },
});
