import { Router } from "express";
import { authUserController, refreshTokenController, logoutController, impersonateCompanyController, forgotPasswordController, resetPasswordController } from "./auth.controller";
import { loginRateLimiter, passwordResetRateLimiter } from "../../shared/middlewares/rate-limit.middleware";
import { authenticate } from "../../shared/middlewares/auth.middleware";
import { requireRole } from "../../shared/middlewares/role.middleware";

const router = Router();

router.post("/login", loginRateLimiter, authUserController);

router.post("/refresh", refreshTokenController);

router.post("/logout", logoutController);

// "Mot de passe oublié" - public, like login.
router.post("/forgot-password", passwordResetRateLimiter, forgotPasswordController);

router.post("/reset-password", passwordResetRateLimiter, resetPasswordController);

router.post("/impersonate/:companyId", authenticate, requireRole("PLATFORM_ADMIN"), impersonateCompanyController);

export default router;
