import express from "express";
import * as entityController from "../controllers/entity.controller.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = express.Router({ mergeParams: true });

router.get("/", asyncHandler(entityController.listEntities));
router.post("/filter", asyncHandler(entityController.filterEntities));
router.get("/count", asyncHandler(entityController.countEntities));
router.post("/count", asyncHandler(entityController.countEntities));
router.post("/aggregate", asyncHandler(entityController.aggregateEntities));
router.post("/delete-many", asyncHandler(entityController.deleteManyEntities));
router.post("/bulk", asyncHandler(entityController.bulkCreateEntities));
router.patch("/bulk", asyncHandler(entityController.bulkUpdateEntities));
router.get("/:id", asyncHandler(entityController.getEntityById));
router.post("/", asyncHandler(entityController.createEntity));
router.patch("/:id", asyncHandler(entityController.updateEntity));
router.put("/:id", asyncHandler(entityController.updateEntity));
router.delete("/:id", asyncHandler(entityController.deleteEntity));

export default router;
