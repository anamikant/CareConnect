import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { register, login, me, resetPassword } from "../controllers/authcontroller.js";

const router = express.Router();

// Public
router.post("/register", register);
router.post("/login", login);
router.post("/reset-password", resetPassword);

// Protected
router.get("/me", authMiddleware, me);

export default router;
