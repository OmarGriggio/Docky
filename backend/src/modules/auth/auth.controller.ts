import { Request, Response } from "express";
import { authUserService, refreshAccessTokenServ, logoutServ, impersonateCompanyServ } from "./auth.service";
import { LoginUserData } from "../users/user.types";
import { REFRESH_TOKEN_TTL_MS } from "../../shared/middlewares/jwt.service";
import { requestPasswordResetServ, resetPasswordServ } from "./password_reset.service";
import { resendVerificationServ, verifyEmailServ } from "./email_verification.service";

const REFRESH_TOKEN_COOKIE = "docky_refresh_token";

// httpOnly so front-end JS can never read it (mitigates XSS stealing it);
// SameSite=Lax as a first CSRF mitigation (see zz_docs/Decisions.md for why
// not Strict). secure from COOKIE_SECURE (backend/.env): "true" in prod,
// which is HTTPS-only, so the cookie never travels over plain HTTP; left
// unset locally, where a Secure cookie would be silently dropped by the
// browser over http://localhost.
const REFRESH_TOKEN_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax" as const,
    path: "/",
};

export const authUserController = async (req: Request, res: Response) => {
    const loginData: LoginUserData = req.body
    const { token, refreshToken } = await authUserService(loginData, req.ip ?? null, req.headers["user-agent"] ?? null);
    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
        ...REFRESH_TOKEN_COOKIE_OPTIONS,
        maxAge: REFRESH_TOKEN_TTL_MS,
    });
    res.json({ token });
};

export const refreshTokenController = async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE];
    const resp = await refreshAccessTokenServ(refreshToken);
    res.json(resp);
};

export const logoutController = async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE];
    await logoutServ(refreshToken);
    res.clearCookie(REFRESH_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE_OPTIONS);
    res.status(204).send();
};

// requireRole("PLATFORM_ADMIN") on the route handles the role check - req.user
// is that platform admin's own token payload, untouched otherwise.
export const impersonateCompanyController = async (req: Request, res: Response) => {
    const resp = await impersonateCompanyServ(req.user, Number(req.params.companyId));
    res.json(resp);
};

// 204 whether the e-mail has an account or not - see requestPasswordResetServ.
export const forgotPasswordController = async (req: Request, res: Response) => {
    await requestPasswordResetServ(req.body?.email);
    res.status(204).send();
};

export const resetPasswordController = async (req: Request, res: Response) => {
    await resetPasswordServ(req.body?.token, req.body?.password);
    res.status(204).send();
};

export const verifyEmailController = async (req: Request, res: Response) => {
    await verifyEmailServ(req.body?.token);
    res.status(204).send();
};

// 204 whatever the e-mail - see resendVerificationServ.
export const resendVerificationController = async (req: Request, res: Response) => {
    await resendVerificationServ(req.body?.email);
    res.status(204).send();
};
