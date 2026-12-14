import mongoose from "mongoose";
import { createEntitySchema } from "./common.js";

export const customerSchema = createEntitySchema({
  name: { type: String, required: true },
  contact_person: { type: String, default: "" },
  mobile: { type: String, default: "" },
  email: { type: String, default: "" },
  location: { type: String, default: "" },
  gstin: { type: String, default: "" },
  image_url: { type: String, default: "" },
  stage: {
    type: String,
    enum: ["New", "Qualified", "Proposal Sent", "Won"],
    default: "New",
  },
  value: { type: Number, default: 0 },
  source: {
    type: String,
    enum: ["Instagram", "WhatsApp", "Referral", "Website", "Walk-in"],
    default: "Instagram",
  },
  notes: { type: String, default: "" },
  follow_up_at: { type: String, default: "" },
  owner: { type: String, default: "" },
  last_activity: { type: String, default: "" },
  lat: { type: Number },
  lng: { type: Number },
});

const ecomOrderItemSchema = new mongoose.Schema(
  {
    code: String,
    name: String,
    qty: Number,
  },
  { _id: false },
);

export const ecomOrderSchema = createEntitySchema({
  order_no: { type: String, required: true, unique: true },
  marketplace: {
    type: String,
    enum: ["Amazon", "Flipkart", "Meesho", "Vilaano Website"],
    required: true,
  },
  customer_name: { type: String, default: "" },
  items: { type: [ecomOrderItemSchema], default: [] },
  status: {
    type: String,
    enum: ["New", "Packing", "Packed", "Dispatched", "Delivered"],
    default: "New",
  },
  awb: { type: String, default: "" },
  dispatch_date: { type: String, default: "" },
  total: { type: Number, default: 0 },
  notes: { type: String, default: "" },
});

const followUpCommentSchema = new mongoose.Schema(
  {
    text: String,
    author: String,
    created_at: String,
  },
  { _id: false },
);

export const followUpSchema = createEntitySchema({
  customer_id: { type: String, default: "", index: true },
  customer_name: { type: String, required: true },
  mobile: { type: String, default: "" },
  type: { type: String, enum: ["Call", "Visit", "WhatsApp", "Meeting"], default: "Call" },
  due_at: { type: String, default: "" },
  notify_at: { type: String, default: "" },
  notes: { type: String, default: "" },
  outcome: { type: String, default: "" },
  lat: { type: Number },
  lng: { type: Number },
  image_url: { type: String, default: "" },
  updated_by: { type: String, default: "" },
  updated_at: { type: String, default: "" },
  completed_at: { type: String, default: "" },
  status: { type: String, enum: ["pending", "completed"], default: "pending", index: true },
  comments: { type: [followUpCommentSchema], default: [] },
});

export const vilaanoInventoryBagSchema = createEntitySchema({
  bag_code: { type: String, required: true, unique: true },
  product_code: { type: String, required: true, index: true },
  product_name: { type: String, default: "" },
  qty: { type: Number, default: 0 },
  remaining: { type: Number, default: 0 },
  inward_date: { type: String, default: "", index: true },
  location: { type: String, enum: ["Vilaano", "Transit", "Siona"], default: "Vilaano" },
  unit: { type: String, default: "Pcs" },
  shipment_id: { type: String, default: "" },
  note: { type: String, default: "" },
});

export const inventorySettingSchema = createEntitySchema({
  label_width: { type: Number, default: 50 },
  label_height: { type: Number, default: 25 },
  qr_scale: { type: Number, default: 18 },
  show_code: { type: Boolean, default: true },
  show_name: { type: Boolean, default: true },
  show_qty: { type: Boolean, default: true },
  show_date: { type: Boolean, default: true },
  scanner_mode: { type: String, enum: ["Camera", "USB/Bluetooth", "Both"], default: "Both" },
  beep: { type: Boolean, default: true },
  strict_fifo: { type: Boolean, default: true },
  printer: { type: String, default: "Citizen CL-S631II" },
});

const vilaanoOrderItemSchema = new mongoose.Schema(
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

const vilaanoTimelineEntrySchema = new mongoose.Schema(
  {
    done: Boolean,
    note: String,
    at: String,
  },
  { _id: false },
);

export const vilaanoOrderSchema = createEntitySchema({
  order_no: { type: String, required: true, unique: true },
  siona_order_ids: { type: [String], default: [] },
  sync_status: { type: String, enum: ["Pending", "Synced", "Failed"], default: "Pending" },
  brand: { type: String, default: "Vilaano (Hair Clips)" },
  customer_name: { type: String, default: "" },
  priority: { type: String, enum: ["Normal", "High", "Critical"], default: "Normal" },
  target_date: { type: String, default: "" },
  placed_by: { type: String, default: "" },
  notes: { type: String, default: "" },
  items: { type: [vilaanoOrderItemSchema], default: [] },
  timeline: { type: [vilaanoTimelineEntrySchema], default: [] },
  status: {
    type: String,
    enum: ["In Production", "QC Pending", "Ready", "Dispatched", "Completed"],
    default: "In Production",
  },
  total_qty: { type: Number, default: 0 },
  shortfall_total: { type: Number, default: 0 },
});

export const vilaanoProductSchema = createEntitySchema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  category: { type: String, default: "Hair Clips" },
  segment: {
    type: String,
    enum: ["Adult Women", "Teen Girls", "Young Children"],
    default: "Adult Women",
  },
  unit: { type: String, enum: ["Pcs", "Kgs"], default: "Pcs" },
  siona_stock: { type: Number, default: 0 },
  vilaano_stock: { type: Number, default: 0 },
  price: { type: Number, default: 0 },
  mrp: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
});

const vilaanoSaleItemSchema = new mongoose.Schema(
  {
    code: String,
    name: String,
    qty: Number,
    price: Number,
    amount: Number,
  },
  { _id: false },
);

export const vilaanoSaleSchema = createEntitySchema({
  invoice_no: { type: String, required: true, unique: true },
  channel: { type: String, enum: ["Retail", "B2B"], default: "Retail" },
  customer_name: { type: String, default: "" },
  mobile: { type: String, default: "" },
  gstin: { type: String, default: "" },
  items: { type: [vilaanoSaleItemSchema], default: [] },
  subtotal: { type: Number, default: 0 },
  gst: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  payment_mode: { type: String, enum: ["Cash", "UPI", "Card", "Credit"], default: "UPI" },
  sold_by: { type: String, default: "" },
  note: { type: String, default: "" },
});

const sampleItemSchema = new mongoose.Schema(
  {
    product_name: String,
    quantity: String,
    unit: String,
  },
  { _id: false },
);

const sampleTimelineSchema = new mongoose.Schema(
  {
    status: String,
    updated_by: String,
    updated_at: String,
    notes: String,
    lat: Number,
    lng: Number,
    image_url: String,
  },
  { _id: false },
);

export const sampleRequestSchema = createEntitySchema({
  customer_id: { type: String, default: "", index: true },
  customer_name: { type: String, required: true },
  items: { type: [sampleItemSchema], default: [] },
  delivery_mode: {
    type: String,
    enum: ["Courier", "Hand Delivery", "Transport"],
    default: "Courier",
  },
  courier_name: { type: String, default: "" },
  tracking_id: { type: String, default: "" },
  notes: { type: String, default: "" },
  status: {
    type: String,
    enum: ["Requested", "Packed", "Dispatched", "In Transit", "Delivered"],
    default: "Requested",
  },
  timeline: { type: [sampleTimelineSchema], default: [] },
  created_by: { type: String, default: "" },
  created_at: { type: String, default: () => new Date().toISOString() },
});

export const vilaanoStockMovementSchema = createEntitySchema({
  type: {
    type: String,
    enum: ["Stock In", "Stock Out", "Transit", "Received"],
    required: true,
  },
  bag_code: { type: String, default: "" },
  product_code: { type: String, default: "", index: true },
  product_name: { type: String, default: "" },
  qty: { type: Number, default: 0 },
  reference: { type: String, default: "" },
  actor: { type: String, default: "" },
  note: { type: String, default: "" },
});

const transitItemSchema = new mongoose.Schema(
  {
    code: String,
    name: String,
    qty: Number,
    bag_code: String,
  },
  { _id: false },
);

export const transitShipmentSchema = createEntitySchema({
  shipment_no: { type: String, required: true, unique: true },
  order_no: { type: String, default: "" },
  dispatch_date: { type: String, default: "" },
  expected_date: { type: String, default: "" },
  bags: { type: Number, default: 0 },
  total_qty: { type: Number, default: 0 },
  status: { type: String, enum: ["In Transit", "Received"], default: "In Transit" },
  items: { type: [transitItemSchema], default: [] },
  received_date: { type: String, default: "" },
  note: { type: String, default: "" },
});
