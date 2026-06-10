import { Router, type IRouter, Request, Response, NextFunction } from "express";
import crypto from "crypto";
import healthRouter from "./health";
import { mobileRoutes } from "./mobile";
import { teamsAliasRouter } from "./mobile/teams";
import { aiRoutes } from "./ai";
import { plannerRoutes } from "./planner";
import { requireAuth } from "../middleware/requireAuth";
import { aiRateLimit } from "../middleware/aiRateLimit";

const router: IRouter = Router();

router.use(healthRouter);

router.get(["/version", "/v1/version"], (_req, res) => {
  res.json({ current: "v1", supported: ["v1"], deprecatedUnversioned: true, sunset: "2027-06-01" });
});

router.get(["/v1/mobile/app-config", "/mobile/app-config"], (_req, res) => {
  res.json({
    maintenance: { enabled: false, message: null },
    versions: { minimum: "1.0.0", recommended: "1.2.0" },
    features: { offlineMode: true, aiAssistant: true, gpsTracking: true, pushNotifications: true, etaNotifications: true, checklists: true, photoUpload: true, signatures: true, breakReminders: true, customerChangeRequests: true, teamView: true, statistics: true, darkMode: false },
    navigation: { tabs: ["home", "orders", "todo", "map", "report"], hamburgerMenu: ["settings", "team", "statistics", "notifications", "deviations"] },
    tenant: { name: "Traivo Demo", industry: "waste_management" },
  });
});

router.get(["/v1/mobile/version-check", "/mobile/version-check"], (req, res) => {
  const version = (req.query.version as string) || "1.0.0";
  const [major] = version.split(".").map(Number);
  res.json({ currentVersion: version, minimumVersion: "1.0.0", recommendedVersion: "1.2.0", forceUpdate: major < 1, recommendUpdate: version < "1.2.0" });
});

router.get(["/v1/system/integrations/health", "/system/integrations/health"], (_req, res) => {
  res.json({ status: "ok", integrations: [], timestamp: new Date().toISOString() });
});

function derivePlannerSessionToken(plannerKey: string): string {
  return crypto.createHmac("sha256", plannerKey).update("planner-session-v1").digest("hex");
}

function plannerAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  const plannerKey = process.env.PLANNER_API_KEY;
  if (!plannerKey) { res.status(503).json({ error: "Planner-åtkomst är inte konfigurerad" }); return; }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    let valid = false;
    try { valid = token.length === plannerKey.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(plannerKey)); } catch { valid = false; }
    if (valid) { next(); return; }
    res.status(403).json({ error: "Ogiltiga uppgifter" }); return;
  }
  const cookieHeader = req.headers.cookie || "";
  const tokenCookie = cookieHeader.split(";").map(c => c.trim()).find(c => c.startsWith("planner_token="));
  const cookieToken = tokenCookie ? tokenCookie.slice("planner_token=".length) : "";
  const expectedToken = derivePlannerSessionToken(plannerKey);
  if (cookieToken.length === expectedToken.length && crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(expectedToken))) { next(); return; }
  res.set("WWW-Authenticate", 'Bearer realm="Planner API"');
  res.status(401).json({ error: "Autentisering krävs" });
}

function deprecationHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.set("Deprecation", "true"); res.set("Sunset", "2027-06-01"); next();
}

router.use("/v1/mobile/ai", requireAuth, aiRateLimit, aiRoutes);
router.use("/v1/mobile", mobileRoutes);
router.use("/v1/planner", plannerAuthMiddleware, plannerRoutes);
router.use("/v1/teams", teamsAliasRouter);

router.use("/mobile/ai", deprecationHeaders, requireAuth, aiRateLimit, aiRoutes);
router.use("/mobile", deprecationHeaders, mobileRoutes);
router.use("/planner", deprecationHeaders, plannerAuthMiddleware, plannerRoutes);
router.use("/teams", deprecationHeaders, teamsAliasRouter);

export default router;
