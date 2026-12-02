import { Router } from "express";
import { getAllUsersController, createUserController, deleteUserController, updateUserLanguage } from "./user.controller";
import { authenticate } from "../../shared/middlewares/auth.middleware";
import { requireRole } from "../../shared/middlewares/role.middleware";
import { registrationRateLimiter } from "../../shared/middlewares/rate-limit.middleware";


const router = Router();

// PLATFORM_ADMIN only, deliberately not (also) ADMIN - user management was
// centralized to the platform admin, see zz_docs/Decisions.md's "Cross-company
// access" entry. Since 2026-12-02 across every company at once: the list
// holds every account with its company's name, an account is created in the
// company the form picks, any one is deleted but a platform admin's (see
// user.service.ts).
router.get("/", authenticate, requireRole("PLATFORM_ADMIN"), getAllUsersController);

// No `authenticate` here on purpose — this route doubles as public company
// self-registration (no token exists yet at that point). See the comment in
// user.service.ts's createUserService for how the two flows are told apart and
// what each one is allowed to do. Rate-limited per IP when public.
router.post("/", registrationRateLimiter, createUserController);

router.delete("/:id", authenticate, requireRole("PLATFORM_ADMIN"), deleteUserController);

// Self-only, no :id - always the caller's own row (req.user.userId), open to
// any role. A personal preference, not the user management centralized to
// PLATFORM_ADMIN above.
router.patch("/language", authenticate, updateUserLanguage);

export default router;