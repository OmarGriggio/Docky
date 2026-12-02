import { Router } from "express";
import { authUserController, refreshTokenController, logoutController, impersonateCompanyController, forgotPasswordController, resetPasswordController, verifyEmailController, resendVerificationController } from "./auth.controller";
import { loginRateLimiter, emailLinkRateLimiter } from "../../shared/middlewares/rate-limit.middleware";
import { authenticate } from "../../shared/middlewares/auth.middleware";
import { requireRole } from "../../shared/middlewares/role.middleware";

const router = Router();

router.post("/login", loginRateLimiter, authUserController);

router.post("/refresh", refreshTokenController);

router.post("/logout", logoutController);

// "Mot de passe oublié" - public, like login.
router.post("/forgot-password", emailLinkRateLimiter, forgotPasswordController);

router.post("/reset-password", emailLinkRateLimiter, resetPasswordController);

// Confirming a self-registered account's e-mail - public too: the account
// can't log in before.
router.post("/verify-email", emailLinkRateLimiter, verifyEmailController);

router.post("/resend-verification", emailLinkRateLimiter, resendVerificationController);

router.post("/impersonate/:companyId", authenticate, requireRole("PLATFORM_ADMIN"), impersonateCompanyController);

export default router;
