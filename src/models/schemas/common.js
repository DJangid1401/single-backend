import mongoose from "mongoose";

export const COMPANY_CODES = ["SIONA", "SWATI", "SUDHI", "VILAANO"];

export function createEntitySchema(definition, options = {}) {
  const schema = new mongoose.Schema(definition, {
    timestamps: { createdAt: "created_date", updatedAt: "updated_date" },
    strict: options.strict ?? false,
    versionKey: false,
  });

  const transform = (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  };

  schema.set("toJSON", { virtuals: true, transform });
  schema.set("toObject", { virtuals: true, transform });
  return schema;
}

export const userSchema = createEntitySchema({
  full_name: { type: String, default: "" },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["admin", "user"], default: "user", required: true },
  company_code: { type: String, enum: COMPANY_CODES, default: "SIONA" },
  active: { type: Boolean, default: true },
});

// erp-dashboard per-company QR/FIFO warehouse entities
export const qrProductSchema = createEntitySchema({
  company_code: { type: String, enum: COMPANY_CODES, required: true, index: true },
  product_code: { type: String, required: true, index: true },
  product_name: { type: String, required: true },
  category: {
    type: String,
    enum: ["Powder", "Raw Material", "Accessories", "Finished Goods"],
    default: "Powder",
  },
  default_bag_weight_kg: { type: Number, default: 25 },
  active: { type: Boolean, default: true },
});

export const inwardBatchSchema = createEntitySchema({
  batch_id: { type: String, required: true, index: true },
  company_code: { type: String, enum: COMPANY_CODES, required: true, index: true },
  product_code: { type: String, required: true, index: true },
  product_name: { type: String, default: "" },
  supplier_name: { type: String, default: "" },
  challan_no: { type: String, default: "" },
  inward_date: { type: String, required: true, index: true },
  total_bags: { type: Number, default: 0 },
  total_weight_kg: { type: Number, default: 0 },
  bag_weight_kg: { type: Number, default: 25 },
});

const bagComponentSchema = new mongoose.Schema(
  {
    product_code: { type: String, default: "" },
    product_name: { type: String, default: "" },
    weight_kg: { type: Number, default: 0 },
  },
  { _id: false },
);

export const qrBagUnitSchema = createEntitySchema({
  qr_id: { type: String, required: true, unique: true },
  batch_id: { type: String, required: true, index: true },
  company_code: { type: String, enum: COMPANY_CODES, required: true, index: true },
  product_code: { type: String, required: true, index: true },
  bag_no: { type: String, required: true },
  weight_kg: { type: Number, default: 0 },
  inward_date: { type: String, default: "", index: true },
  warehouse_zone: { type: String, default: "" },
  status: {
    type: String,
    enum: ["INWARD_PRINTED", "IN_WAREHOUSE", "ISSUED_PRODUCTION", "QC_HOLD", "IN_TRANSIT"],
    default: "INWARD_PRINTED",
    required: true,
    index: true,
  },
  components: { type: [bagComponentSchema], default: [] },
  created_at: { type: String, default: () => new Date().toISOString() },
});

export const movementLogSchema = createEntitySchema({
  qr_id: { type: String, default: "" },
  batch_id: { type: String, default: "" },
  company_code: { type: String, enum: COMPANY_CODES, required: true, index: true },
  product_code: { type: String, default: "" },
  action: {
    type: String,
    enum: [
      "INWARD",
      "WAREHOUSE_PUTAWAY",
      "PRODUCTION_ISSUE",
      "FIFO_BLOCKED_ATTEMPT",
      "QC_HOLD",
      "QC_RELEASE",
      "MULTI_SKU_BUILD",
      "IN_TRANSIT_OUT",
      "IN_TRANSIT_RECEIVE",
    ],
    required: true,
  },
  from_location: { type: String, default: "" },
  to_location: { type: String, default: "" },
  weight_kg: { type: Number, default: 0 },
  timestamp: { type: String, required: true, default: () => new Date().toISOString() },
  notes: { type: String, default: "" },
});

export const qrSettingsSchema = createEntitySchema({
  company_code: { type: String, enum: COMPANY_CODES, required: true, unique: true },
  label_width_mm: { type: Number, default: 50 },
  label_height_mm: { type: Number, default: 25 },
  qr_scale_px: { type: Number, default: 90 },
  show_company: { type: Boolean, default: true },
  show_product: { type: Boolean, default: true },
  show_batch: { type: Boolean, default: true },
  show_date: { type: Boolean, default: true },
  show_bag_no: { type: Boolean, default: true },
  show_weight: { type: Boolean, default: true },
  scanner_mode: { type: String, enum: ["BOTH", "HANDHELD", "CAMERA"], default: "BOTH" },
  auto_submit_scan: { type: Boolean, default: true },
  audio_beep: { type: Boolean, default: true },
  strict_fifo_mode: { type: Boolean, default: true },
  warehouse_zones: { type: [String], default: ["WH-ZONE-A1", "WH-ZONE-A2", "WH-ZONE-B1"] },
  master_dashboard_url: { type: String, default: "/" },
});
