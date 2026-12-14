import express from "express";
import * as syncController from "../controllers/sync.controller.js";
import { verifySyncSecret } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = express.Router();

router.post("/send-order-to-siona", asyncHandler(syncController.sendOrderToSionaHandler));
router.post("/receive-external-order", verifySyncSecret, asyncHandler(syncController.receiveExternalOrderHandler));
router.post("/push-step-update", asyncHandler(syncController.pushStepUpdateHandler));
router.post("/receive-siona-status/:company", verifySyncSecret, asyncHandler(syncController.receiveSionaStatusHandler));

export default router;
