import express from "express";
import * as authController from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = express.Router({ mergeParams: true });

router.post("/register", asyncHandler(authController.register));
router.post("/login", asyncHandler(authController.login));
router.get("/me", requireAuth, asyncHandler(authController.me));

router.get("/google/status", authController.googleOAuthStatus);
router.get("/google", authController.googleOAuthStart);
router.get("/google/callback", asyncHandler(authController.googleOAuthCallback));

export default router;
