import * as authController from "./auth.controller";
import { Router } from "express";
import { verifyToken } from "./auth.jwt";
import { requireRole } from "../../middleware/roles";

const router = Router();

router.post("/auth", authController.loginUser);
router.get(
	"/auth/me",
	verifyToken,
	requireRole("ADMIN", "CASHIER", "SUPERVISOR"),
	authController.getUser,
);
router.post(
	"auth/pin-login",
	verifyToken,
	requireRole("CASHIER"),
	authController.pinLogin,
);

export default router;
