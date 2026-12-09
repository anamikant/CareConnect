import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireRole } from "../middleware/roleMiddleware.js";
import {
  listUsers,
  listBookings,
  listUnverifiedCareproviders,
  deleteUser,
  getDashboardData,
  flagUser,
  getReports,
  listAllCaregivers
} from "../controllers/adminController.js";

const router = express.Router();

// Protect all admin routes
router.use(authMiddleware, requireRole("admin"));

// Admin actions
router.get("/users", listUsers);
router.get("/bookings", listBookings);
router.get("/caregivers/unverified", listUnverifiedCareproviders);
router.delete("/users/:id", deleteUser);
router.get("/dashboard", getDashboardData);
router.patch("/users/:id/flag", flagUser);
router.get("/reports", getReports);
router.get("/caregivers", listAllCaregivers);

export default router;

