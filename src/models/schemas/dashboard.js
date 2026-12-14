import { COMPANY_CODES, createEntitySchema } from "./common.js";

export const companySchema = createEntitySchema({
  company_code: { type: String, enum: COMPANY_CODES, required: true, unique: true },
  company_name: { type: String, required: true },
  app_url: { type: String, default: "" },
  status: { type: String, enum: ["LIVE", "SETUP_PENDING"], default: "SETUP_PENDING" },
});

export const companyAppLinksSchema = createEntitySchema({
  company_code: { type: String, enum: COMPANY_CODES, required: true, unique: true },
  company_name: { type: String, required: true },
  app_url: { type: String, required: true },
  theme_color: { type: String, enum: ["INDIGO", "EMERALD", "AMBER", "VIOLET"], default: "INDIGO" },
  is_active: { type: Boolean, default: true },
});

export const taskSchema = createEntitySchema({
  title: { type: String, required: true },
  assigned_to: { type: String, default: "" },
  priority: { type: String, enum: ["LOW", "MEDIUM", "HIGH"], default: "MEDIUM" },
  due_date: { type: String, default: "" },
  status: { type: String, enum: ["OPEN", "DONE"], default: "OPEN" },
});

export const customerLeadSchema = createEntitySchema({
  customer_name: { type: String, required: true },
  business_name: { type: String, default: "" },
  mobile: { type: String, default: "" },
  email: { type: String, default: "" },
  gst_number: { type: String, default: "" },
  city_location: { type: String, default: "" },
  gps_coordinates: { type: String, default: "" },
  lead_source: {
    type: String,
    enum: ["Instagram", "WhatsApp", "Referral", "Walk-in", "Other"],
    default: "Instagram",
  },
  stage: {
    type: String,
    enum: ["New", "Qualified", "Proposal Sent", "Sample Sent", "Won", "Lost"],
    default: "New",
  },
  estimated_value_inr: { type: Number, default: 0 },
  has_sample_request: { type: Boolean, default: false },
  sample_sku_code: { type: String, default: "" },
  next_followup_date: { type: String, default: "" },
  next_followup_time: { type: String, default: "" },
  followup_done: { type: Boolean, default: false },
  latest_note: { type: String, default: "" },
  updated_by: { type: String, default: "" },
  updated_at: { type: String, default: "" },
});

export const customerActivitySchema = createEntitySchema({
  customer_id: { type: String, required: true, index: true },
  action_type: {
    type: String,
    enum: ["CREATED", "STAGE_CHANGED", "FOLLOWUP_LOGGED", "SAMPLE_REQUESTED", "ORDER_CREATED"],
    required: true,
  },
  description: { type: String, default: "" },
  gps_coordinates: { type: String, default: "" },
  logged_by: { type: String, default: "" },
  timestamp: { type: String, default: () => new Date().toISOString() },
});
