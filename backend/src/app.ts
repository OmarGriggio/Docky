import express, { NextFunction, Request, Response } from "express";
import { AppError } from "./shared/types/errors";
import clientRoutes from "./modules/clients/client.routes";
import addressRoutes from "./modules/clients/address.routes";
import userRoutes from "./modules/users/user.routes";
import authRoutes from "./modules/auth/auth.routes";
import loginHistoryRoutes from "./modules/auth/login_history.routes";
import resourceRoutes from "./modules/catalog/resource.routes";
import resourceUnitRoutes from "./modules/catalog/resource_unit.routes";
import documentRoutes from "./modules/documents/document.routes";
import documentCompleteRoutes from "./modules/documents/document_complete.routes";
import documentLineRoutes from "./modules/documents/document_line.routes";
import documentSectionRoutes from "./modules/documents/document_section.routes";
import templateRoutes from "./modules/templates/template.routes";
import reminderRoutes from "./modules/reminders/reminder.routes";
import numberingRoutes from "./modules/numbering/numbering.routes";
import permissionRoutes from "./modules/permissions/permission.routes";
import { hidePricesFromEmployees } from "./modules/permissions/permission.middleware";
import companyRoutes from "./modules/companies/company.routes";
import projectRoutes from "./modules/projects/project.routes";
import projectTypeRoutes from "./modules/projects/project_type.routes";
import projectAttachmentRoutes from "./modules/projects/project_attachment.routes";
import dashboardRoutes from "./modules/dashboard/dashboard.routes";
import calendarNoteRoutes from "./modules/calendar/calendar_note.routes";
import pdfRoutes from "./pdf/pdf.routes";
// The document scanner is switched off for now (the Infomaniak AI trial has
// ended): its module stays as is, only its route is unmounted - uncomment both
// lines to bring it back (and the frontend's button, document-form.html).
// import documentScannerRoutes from "./modules/document-scanner/document-scanner.routes";
import healthRoutes from "./modules/health/health.routes";
import errorLogRoutes from "./modules/error-log/error_log.routes";
import { recordServerErrorServ } from "./modules/error-log/error_log.service";
import cors from 'cors';
import multer from 'multer';
import cookieParser from 'cookie-parser';
import { getFileServ } from "./shared/storage/storage.service";

const app = express();

// Trust the first hop in front of us (nearly every host — even a "no infra"
// PaaS plan — proxies requests through their own edge/load balancer). Without
// this, req.ip is always the proxy's IP, which silently breaks IP-based rate
// limiting (everyone shares one counter) once this is actually deployed.
app.set("trust proxy", 1);

// A client import's body (up to 1000 rows) is bigger than express.json's own
// 100kB default: that route reads it itself, with its own limit, only once
// the caller is authenticated (client.routes.ts) - skipped here.
const jsonParser = express.json();
app.use((req, res, next) => (req.path === "/client/import" ? next() : jsonParser(req, res, next)), cors(), cookieParser());

// Streams from MinIO/S3 instead of local disk - companies/company.upload.ts
// uploads there too now. Express 5 needs a named wildcard (*splat, not a
// bare *); req.params.splat comes back as an array of path segments.
// Public (no auth) on purpose, since <img> tags can't send a bearer token - so
// it only ever serves the company logo and the templates' header images
// (the keys company.controller.ts and template.controller.ts build, the
// migrated companies/{id}/header.* included), never anything else in the bucket (project attachments live there
// too, under companies/{id}/projects/..., and go through their own
// authenticated route instead).
const PUBLIC_UPLOAD_KEY = /^companies\/\d+\/(logo|header|templates\/\d+\/header-[0-9a-f]{12})\.(jpg|png)$/;

app.get("/uploads/*splat", async (req, res) => {
  const segments = req.params.splat;
  const key = Array.isArray(segments) ? segments.join("/") : segments;

  if (!PUBLIC_UPLOAD_KEY.test(key)) {
    res.sendStatus(404);
    return;
  }

  const file = await getFileServ(key);
  if (!file) {
    res.sendStatus(404);
    return;
  }

  if (file.contentType) {
    res.setHeader("Content-Type", file.contentType);
  }
  file.body.pipe(res);
});

// An employee who may not see prices gets every response without them.
app.use(hidePricesFromEmployees);

app.use("/auth", authRoutes);

app.use("/login-history", loginHistoryRoutes);

app.use("/client", clientRoutes);

app.use("/address", addressRoutes);

app.use("/resource", resourceRoutes);

app.use("/resource-unit", resourceUnitRoutes);

app.use("/document", documentRoutes);

app.use("/document-complete", documentCompleteRoutes);

app.use("/document-line", documentLineRoutes);

app.use("/document-section", documentSectionRoutes);

app.use("/template", templateRoutes);

app.use("/reminder", reminderRoutes);

app.use("/numbering", numberingRoutes);

app.use("/permissions", permissionRoutes);

app.use("/company", companyRoutes);

app.use("/user", userRoutes);

app.use("/project", projectRoutes);

app.use("/project-type", projectTypeRoutes);

app.use("/project-attachment", projectAttachmentRoutes);

app.use("/dashboard", dashboardRoutes);

app.use("/calendar-note", calendarNoteRoutes);

app.use("/pdf", pdfRoutes);

// Switched off for now - see the import above.
// app.use("/document-scanner", documentScannerRoutes);

app.use("/health", healthRoutes);

app.use("/error-log", errorLogRoutes);

app.get("/", (req, res) => {
  res.send("API is running");
});

// Central error handler: business errors (NotFoundError, ConflictError,
// UnauthorizedError, ...) map to their own status code, anything else is an
// unexpected bug and stays a 500. Express 5 forwards rejected promises from
// async route handlers here automatically, so no try/catch is needed in
// controllers/services — just `throw new NotFoundError(...)` etc.
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json(err.code ? { message: err.message, code: err.code } : { message: err.message });
    return;
  }
  // A request the client got wrong, not a bug of ours: a malformed or too
  // large JSON body (express.json, runs before any route - even without a
  // token), a file over its upload limit (multer). Answered as such and never
  // recorded - otherwise anyone could fill the error log, and set off its
  // notifications, by sending garbage (a JSON parse error even quotes the body).
  if (err instanceof multer.MulterError) {
    res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ message: err.message });
    return;
  }
  const clientStatus = (err as { status?: unknown })?.status;
  if (typeof clientStatus === "number" && clientStatus >= 400 && clientStatus < 500) {
    res.status(clientStatus).json({ message: "Invalid request" });
    return;
  }
  console.error(err);
  // Kept on our own server, grouped (see modules/error-log) - not awaited,
  // the response doesn't wait on it. The URL without its query string, and
  // its numeric ids as :id - where it broke, not whose record it was.
  void recordServerErrorServ(err, {
    location: `${req.method} ${req.originalUrl.split("?")[0].replace(/\/\d+(?=\/|$)/g, "/:id")}`,
    company_id: req.user?.company_id ?? null,
    user_id: req.user?.userId ?? null,
  });
  res.status(500).json({ message: "Internal server error" });
});

export default app;
