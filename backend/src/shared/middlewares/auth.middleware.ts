import { Request, Response, NextFunction } from "express";
import { verifyToken } from "./jwt.service";
import { getCompanySubscriptionFromDB } from "../../modules/companies/company.repository";
import { isTrialExpired, isWriteRequest } from "../subscription/subscription";
import { AppError, UnauthorizedError } from "../types/errors";

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      message: "Authorization header missing"
    });
  }

  const token = authHeader.replace("Bearer ", "");

  try {
    req.user = verifyToken(token);
  } catch {
    return res.status(401).json({
      message: "Invalid token"
    });
  }

  // A company whose free trial is over is read-only until it pays: every
  // request changing its data is refused - nothing is deleted, everything
  // can still be read and printed (shared/subscription). Here, so no route
  // can forget it. Not the platform admin (impersonating keeps its role).
  if (req.user.role !== "PLATFORM_ADMIN" && isWriteRequest(req.method, req.baseUrl + req.path)) {
    const subscription = await getCompanySubscriptionFromDB(req.user.company_id);
    // The company was deleted (company.service.ts's deleteCompanyServ) while
    // this access token still verifies: nothing more is written for it - the
    // frontend's refresh fails too (the account is gone) and logs it out. A
    // read only ever finds its own company's rows, none left.
    if (!subscription) {
      throw new UnauthorizedError("This account's company no longer exists");
    }
    if (isTrialExpired(subscription, new Date())) {
      throw new AppError("The free trial is over: the company is read-only until it subscribes", 402, "TRIAL_EXPIRED");
    }
  }

  next();
};
