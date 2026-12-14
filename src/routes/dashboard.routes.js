import express from "express";
import * as dashboardController from "../controllers/dashboard.controller.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = express.Router();

router.get("/store", dashboardController.getStoreState);
router.get("/meta", asyncHandler(dashboardController.getMeta));
router.get("/dashboard/summary", asyncHandler(dashboardController.getDashboardSummary));

export default router;
