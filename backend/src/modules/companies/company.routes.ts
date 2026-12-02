import { Router, Request, Response, NextFunction } from "express";
import { createCompany, getCompany, getCompanies, updateCompany, uploadCompanyLogo, removeCompanyLogo, setCompanySubscription, deleteCompany, deleteSampleData } from "./company.controller";
import { uploadLogo } from "./company.upload";
import { authenticate } from "../../shared/middlewares/auth.middleware";
import { requireRole } from "../../shared/middlewares/role.middleware";
import { ForbiddenError } from "../../shared/types/errors";

const router = Router();

// Reading your own company's info is open to any role — viewing it isn't an admin
// action. Only a PLATFORM_ADMIN can read a company that isn't their own.
const requireOwnCompanyOrPlatformAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (req.user.role === "PLATFORM_ADMIN" || req.user.company_id === Number(req.params.id)) {
    return next();
  }
  throw new ForbiddenError();
};

// Editing a company's info (or its logo) requires being that company's own ADMIN —
// an ordinary USER of the company can't, even for their own company.
const requireCompanyAdminOrPlatformAdmin = (req: Request, res: Response, next: NextFunction) => {
  const isOwnCompanyAdmin = req.user.role === "ADMIN" && req.user.company_id === Number(req.params.id);
  if (req.user.role === "PLATFORM_ADMIN" || isOwnCompanyAdmin) {
    return next();
  }
  throw new ForbiddenError();
};

router.get("/", authenticate, requireRole("PLATFORM_ADMIN"), getCompanies);
router.get("/:id", authenticate, requireOwnCompanyOrPlatformAdmin, getCompany);
// PLATFORM_ADMIN only - public self-registration creates its own company
// through POST /user now (see user.service.ts's createUserService).
router.post("/", authenticate, requireRole("PLATFORM_ADMIN"), createCompany);
router.put("/:id", authenticate, requireCompanyAdminOrPlatformAdmin, updateCompany);
// Its subscription (a trial, or paying) - the platform admin only.
router.patch("/:id/subscription", authenticate, requireRole("PLATFORM_ADMIN"), setCompanySubscription);
// Its sample data (a self-registered company's - modules/onboarding), for
// good - the company's own admin, or the platform admin.
router.delete("/:id/samples", authenticate, requireCompanyAdminOrPlatformAdmin, deleteSampleData);
// Deleting a company and all its data, for good - the platform admin only.
router.delete("/:id", authenticate, requireRole("PLATFORM_ADMIN"), deleteCompany);
router.post("/:id/logo", authenticate, requireCompanyAdminOrPlatformAdmin, uploadLogo, uploadCompanyLogo);
router.delete("/:id/logo", authenticate, requireCompanyAdminOrPlatformAdmin, removeCompanyLogo);

export default router;
