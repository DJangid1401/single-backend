import express from "express";
import * as workflowsController from "../controllers/workflows.controller.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = express.Router();

// Siona Plant Workflows
router.post("/siona/workflows/inward", asyncHandler(workflowsController.sionaInward));
router.post("/siona/workflows/transfer-to-production", asyncHandler(workflowsController.sionaTransferToProduction));
router.post("/siona/workflows/record-usage", asyncHandler(workflowsController.sionaRecordUsage));
router.post("/siona/workflows/confirm-receipt", asyncHandler(workflowsController.sionaConfirmReceipt));
router.post("/siona/workflows/sales", asyncHandler(workflowsController.sionaCreateSale));

// Vilaano Workflows
router.post("/vilaano/workflows/stock-in", asyncHandler(workflowsController.vilaanoStockIn));
router.post("/vilaano/workflows/stock-out", asyncHandler(workflowsController.vilaanoStockOut));
router.post("/vilaano/workflows/receive-transit", asyncHandler(workflowsController.vilaanoReceiveTransit));

// Swati & Sudhi Workflows
router.post("/swati/workflows/issue-stock", asyncHandler(workflowsController.swatiIssueStock));
router.post("/sudhi/workflows/consume-fifo", asyncHandler(workflowsController.sudhiConsumeFifo));

export default router;
