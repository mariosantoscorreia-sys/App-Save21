import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_MANAGERS,
  DEFAULT_PRICING_CATALOG,
  DEFAULT_TECHNICIANS,
} from './src/data/defaults.ts';
import type {
  AuthSession,
  ManagerProfile,
  PricingCatalog,
  PublicManagerProfile,
  ServicePhotos,
  Technician,
  TechnicianNotification,
  TechnicianScheduleNote,
  WorkOrder,
} from './src/types.ts';

interface Save21Database {
  technicians: Technician[];
  managers: ManagerProfile[];
  orders: WorkOrder[];
  notifications: TechnicianNotification[];
  scheduleNotes: TechnicianScheduleNote[];
  catalog: PricingCatalog;
  updatedAt: string;
}

type ServerEventPayload =
  | { type: 'connected'; clientId: string; timestamp: string }
  | { type: 'technician:upserted'; technician: Technician; sourceClientId?: string }
  | { type: 'technician:deleted'; technicianId: string; sourceClientId?: string }
  | { type: 'manager:upserted'; manager: PublicManagerProfile; sourceClientId?: string }
  | { type: 'manager:deleted'; managerId: string; sourceClientId?: string }
  | { type: 'schedule-note:upserted'; note: TechnicianScheduleNote; sourceClientId?: string }
  | { type: 'schedule-note:deleted'; noteId: string; sourceClientId?: string }
  | { type: 'order:upserted'; order: WorkOrder; sourceClientId?: string }
  | { type: 'order:deleted'; orderId: string; sourceClientId?: string }
  | { type: 'notification:added'; notification: TechnicianNotification; sourceClientId?: string }
  | { type: 'notifications:updated'; notifications: TechnicianNotification[]; sourceClientId?: string }
  | { type: 'catalog:updated'; catalog: PricingCatalog; sourceClientId?: string }
  | {
      type: 'db:reset';
      state: {
        technicians: Technician[];
        orders: WorkOrder[];
        notifications: TechnicianNotification[];
        scheduleNotes: TechnicianScheduleNote[];
        catalog: PricingCatalog;
        managers: PublicManagerProfile[];
        updatedAt: string;
      };
      sourceClientId?: string;
    };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rawEnvPort = Number(process.env.PORT);
const nginxPort = Number(process.env.NGINX_PORT);
const PORT =
  Number(process.env.APP_PORT) ||
  (rawEnvPort && rawEnvPort !== nginxPort
    ? rawEnvPort
    : Number(process.env.DEFAULT_APP_PORT) || 3000);
const DATA_DIR = path.resolve(__dirname, process.env.DATA_DIR || './data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'save21-db.json');
const MANAGER_ACCESS_CODE = process.env.MANAGER_ACCESS_CODE || 'S21-2026';
const DEMO_LOGIN_ENABLED = process.env.ENABLE_DEMO_LOGIN === 'true';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

interface SignedSessionPayload {
  role: 'gestor' | 'tecnico';
  userName: string;
  managerId?: string;
  technicianId?: string;
  isDemo?: boolean;
  jti: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authSession?: AuthSession;
  authTokenId?: string;
}

const revokedTokenIds = new Set<string>();
const sseTickets = new Map<string, { session: AuthSession; expiresAt: number }>();

function safeEqualSecret(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function issueSessionToken(session: AuthSession): string {
  const payload: SignedSessionPayload = {
    role: session.role,
    userName: session.userName,
    managerId: session.managerId,
    technicianId: session.technicianId,
    isDemo: session.isDemo,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySessionToken(
  token: string | undefined,
  currentDb: Save21Database
): { session: AuthSession; jti: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!safeEqualSecret(signature, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedSessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.jti || revokedTokenIds.has(parsed.jti)) {
      return null;
    }
    if (parsed.role === 'gestor') {
      const manager = currentDb.managers.find((m) => m.id === parsed.managerId);
      if (!manager) return null;
      return {
        jti: parsed.jti,
        session: {
          role: 'gestor',
          userName: manager.name,
          managerId: manager.id,
          isDemo: Boolean(parsed.isDemo),
        },
      };
    }
    if (parsed.role === 'tecnico') {
      const tech = currentDb.technicians.find((t) => t.id === parsed.technicianId);
      if (!tech) return null;
      return {
        jti: parsed.jti,
        session: {
          role: 'tecnico',
          userName: tech.name,
          technicianId: tech.id,
          isDemo: Boolean(parsed.isDemo),
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.header('authorization');
  if (!header) return undefined;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : undefined;
}

function isTechAssigned(order: WorkOrder, technicianId?: string): boolean {
  if (!technicianId) return false;
  return (
    order.technicianId === technicianId ||
    (order.additionalTechnicianIds ?? []).includes(technicianId)
  );
}

let lastBackupDate = '';

function ensureDirectories(): void {
  for (const dir of [DATA_DIR, UPLOADS_DIR, BACKUPS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function hydrateTechnicians(list: Technician[]): Technician[] {
  return list.map((tech, idx) => ({
    ...tech,
    email: tech.email ?? `${tech.id}@save21.pt`,
    pin: tech.pin ?? String(2101 + idx),
  }));
}

function hydrateManagers(list?: ManagerProfile[]): ManagerProfile[] {
  if (!Array.isArray(list) || list.length === 0) {
    return structuredClone(DEFAULT_MANAGERS);
  }
  const valid = list.filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string' && m.name.trim());
  if (valid.length === 0) {
    return structuredClone(DEFAULT_MANAGERS);
  }
  return valid.map((saved, idx) => {
    const seedMatch = DEFAULT_MANAGERS.find((m) => m.id === saved.id);
    return {
      id: saved.id,
      name: saved.name.trim(),
      roleTitle: saved.roleTitle?.trim() || seedMatch?.roleTitle || 'Gestão Técnica & Agendamento',
      email: saved.email?.trim() || seedMatch?.email || `${saved.id}@save21.pt`,
      pin: saved.pin?.trim() || seedMatch?.pin || String(2026 + idx),
    };
  });
}

function sanitizeSlug(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function extractInlinePhotoToDisk(
  orderId: string,
  slot: keyof ServicePhotos,
  value?: string
): string | undefined {
  if (!value || !value.startsWith('data:image/')) {
    return value;
  }
  const match = value.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) {
    return value;
  }
  ensureDirectories();
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const filename = `${sanitizeSlug(orderId)}-${slot}.${ext}`;
  const targetPath = path.join(UPLOADS_DIR, filename);
  const buffer = Buffer.from(match[2], 'base64');
  fs.writeFileSync(targetPath, buffer);
  return `/api/uploads/${filename}?t=${Date.now()}`;
}

function normalizeOrderPhotosOnServer(order: WorkOrder): WorkOrder {
  if (!order.report?.photos) return order;
  const photos = order.report.photos;
  const nextPhotos: ServicePhotos = {
    nameplate: extractInlinePhotoToDisk(order.id, 'nameplate', photos.nameplate),
    invoice: extractInlinePhotoToDisk(order.id, 'invoice', photos.invoice),
    fault: extractInlinePhotoToDisk(order.id, 'fault', photos.fault),
  };
  return {
    ...order,
    report: {
      ...order.report,
      photos: nextPhotos,
    },
  };
}

function createSeedDatabase(): Save21Database {
  return {
    technicians: structuredClone(DEFAULT_TECHNICIANS),
    managers: structuredClone(DEFAULT_MANAGERS),
    orders: [],
    notifications: [],
    scheduleNotes: [],
    catalog: structuredClone(DEFAULT_PRICING_CATALOG),
    updatedAt: new Date().toISOString(),
  };
}

function maybeWriteDailyBackup(state: Save21Database): void {
  const today = new Date().toISOString().slice(0, 10);
  const hasMeaningfulData =
    state.technicians.length > 0 ||
    state.orders.length > 0 ||
    state.scheduleNotes.length > 0;
  try {
    ensureDirectories();
    const backupFile = path.join(BACKUPS_DIR, `save21-db-${today}.json`);
    if (lastBackupDate !== today || !fs.existsSync(backupFile) || hasMeaningfulData) {
      fs.writeFileSync(backupFile, JSON.stringify(state, null, 2), 'utf-8');
    }
    if (lastBackupDate !== today) {
      lastBackupDate = today;
      // Manter apenas os últimos 14 backups diários
      const files = fs
        .readdirSync(BACKUPS_DIR)
        .filter((f) => f.startsWith('save21-db-') && f.endsWith('.json'))
        .sort();
      while (files.length > 14) {
        const oldest = files.shift();
        if (oldest) {
          fs.unlinkSync(path.join(BACKUPS_DIR, oldest));
        }
      }
    }
  } catch (err) {
    console.error('[Save21] Aviso ao criar backup diário:', err);
  }
}

function writeDatabaseAtomically(state: Save21Database): void {
  ensureDirectories();
  const payloadObj: Save21Database = {
    ...state,
    updatedAt: new Date().toISOString(),
  };
  const payload = JSON.stringify(payloadObj, null, 2);
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, payload, 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
  maybeWriteDailyBackup(payloadObj);
}

function loadDatabase(): Save21Database {
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const seeded = createSeedDatabase();
    writeDatabaseAtomically(seeded);
    return seeded;
  }

  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<Save21Database>;
    const technicians = Array.isArray(parsed.technicians)
      ? hydrateTechnicians(parsed.technicians)
      : structuredClone(DEFAULT_TECHNICIANS);
    const managers = hydrateManagers(parsed.managers);
    const rawOrders = Array.isArray(parsed.orders) ? parsed.orders : [];
    const orders = rawOrders.map((o) => normalizeOrderPhotosOnServer(o));
    const notifications = Array.isArray(parsed.notifications) ? parsed.notifications : [];
    const scheduleNotes = Array.isArray(parsed.scheduleNotes) ? parsed.scheduleNotes : [];
    const catalog = parsed.catalog?.laborHourlyRate
      ? {
          ...parsed.catalog,
          partsDepartmentEmail:
            parsed.catalog.partsDepartmentEmail === undefined
              ? DEFAULT_PRICING_CATALOG.partsDepartmentEmail
              : parsed.catalog.partsDepartmentEmail,
        }
      : structuredClone(DEFAULT_PRICING_CATALOG);

    const hydrated: Save21Database = {
      technicians,
      managers,
      orders,
      notifications,
      scheduleNotes,
      catalog,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
    maybeWriteDailyBackup(hydrated);
    return hydrated;
  } catch (error) {
    console.error('Erro ao ler base de dados Save21; a restaurar valores iniciais:', error);
    const seeded = createSeedDatabase();
    writeDatabaseAtomically(seeded);
    return seeded;
  }
}

let db: Save21Database = loadDatabase();
let writeChain: Promise<void> = Promise.resolve();

function persistMutation(
  mutator: (current: Save21Database) => Save21Database
): Promise<Save21Database> {
  const nextWrite = writeChain.then(() => {
    const updated = mutator(db);
    updated.updatedAt = new Date().toISOString();
    writeDatabaseAtomically(updated);
    db = updated;
    return updated;
  });
  writeChain = nextWrite.then(
    () => undefined,
    () => undefined
  );
  return nextWrite;
}

function toPublicManager(manager: ManagerProfile): PublicManagerProfile {
  const { pin: _pin, ...rest } = manager;
  return rest;
}

function toPublicManagers(managers: ManagerProfile[]): PublicManagerProfile[] {
  return managers.map(toPublicManager);
}

function stripTechnicianPin(tech: Technician): Technician {
  const { pin: _pin, ...rest } = tech;
  return rest;
}

function toPublicState(state: Save21Database, session?: AuthSession) {
  if (session?.role === 'tecnico' && session.technicianId) {
    const techId = session.technicianId;
    return {
      technicians: state.technicians.map(stripTechnicianPin),
      managers: toPublicManagers(state.managers),
      orders: state.orders.filter((o) => isTechAssigned(o, techId)),
      notifications: state.notifications.filter(
        (n) => n.recipientRole !== 'gestor' && n.technicianId === techId
      ),
      scheduleNotes: state.scheduleNotes.filter((n) => n.technicianId === techId),
      catalog: state.catalog,
      updatedAt: state.updatedAt,
    };
  }
  return {
    technicians: state.technicians,
    managers: toPublicManagers(state.managers),
    orders: state.orders,
    notifications: state.notifications,
    scheduleNotes: state.scheduleNotes,
    catalog: state.catalog,
    updatedAt: state.updatedAt,
  };
}

const sseClients = new Map<Response, AuthSession>();

function scopeEventForClient(
  event: ServerEventPayload,
  clientSession: AuthSession
): ServerEventPayload | null {
  if (clientSession.role === 'gestor') return event;

  const techId = clientSession.technicianId;
  if (!techId) return null;

  switch (event.type) {
    case 'technician:upserted':
      return { ...event, technician: stripTechnicianPin(event.technician) };
    case 'order:upserted':
      return isTechAssigned(event.order, techId)
        ? event
        : { type: 'order:deleted', orderId: event.order.id, sourceClientId: event.sourceClientId };
    case 'schedule-note:upserted':
      return event.note.technicianId === techId ? event : null;
    case 'notification:added':
      return event.notification.recipientRole !== 'gestor' &&
        event.notification.technicianId === techId
        ? event
        : null;
    case 'notifications:updated':
      return {
        ...event,
        notifications: event.notifications.filter(
          (n) => n.recipientRole !== 'gestor' && n.technicianId === techId
        ),
      };
    case 'db:reset':
      return {
        ...event,
        state: toPublicState(db, clientSession),
      };
    default:
      return event;
  }
}

function broadcastEvent(event: ServerEventPayload): void {
  for (const [client, clientSession] of sseClients.entries()) {
    const scoped = scopeEventForClient(event, clientSession);
    if (!scoped) continue;
    try {
      client.write(`data: ${JSON.stringify(scoped)}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

function getSourceClientId(req: Request): string | undefined {
  const header = req.header('x-client-id');
  return header ? String(header) : undefined;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const verified = verifySessionToken(extractBearerToken(req), db);
  if (!verified) {
    res.status(401).json({ error: 'Sessão expirada ou não autenticada. Inicie sessão novamente.' });
    return;
  }
  req.authSession = verified.session;
  req.authTokenId = verified.jti;
  next();
}

function requireManager(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authSession?.role !== 'gestor') {
      res.status(403).json({ error: 'Acesso reservado a Gestores Save21.' });
      return;
    }
    next();
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: 'self-hosted',
      updatedAt: db.updatedAt,
    });
  });

  app.get('/api/auth/directory', (_req: Request, res: Response) => {
    res.json({
      managers: db.managers.map((m) => ({
        id: m.id,
        name: m.name,
        roleTitle: m.roleTitle,
      })),
      technicians: db.technicians.map((t) => ({
        id: t.id,
        name: t.name,
      })),
      demoEnabled: DEMO_LOGIN_ENABLED,
    });
  });

  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const safeName = path.basename(req.params.filename);
    const resolvedUploadsDir = path.resolve(UPLOADS_DIR);
    const filePath = path.resolve(resolvedUploadsDir, safeName);
    if (!filePath.startsWith(resolvedUploadsDir + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Fotografia não encontrada.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.get('/api/backup', requireManager, (_req: Request, res: Response) => {
    const today = new Date().toISOString().slice(0, 10);
    const safeBackup = {
      ...db,
      managers: toPublicManagers(db.managers),
      technicians: db.technicians.map(stripTechnicianPin),
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="save21-backup-${today}.json"`
    );
    res.send(JSON.stringify(safeBackup, null, 2));
  });

  app.post('/api/auth/sse-ticket', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const now = Date.now();
    for (const [k, v] of sseTickets.entries()) {
      if (v.expiresAt < now) sseTickets.delete(k);
    }
    const ticket = crypto.randomBytes(24).toString('hex');
    sseTickets.set(ticket, {
      session: req.authSession!,
      expiresAt: now + 30_000,
    });
    res.json({ ticket });
  });

  app.get('/api/events', (req: Request, res: Response) => {
    const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
    const entry = sseTickets.get(ticket);
    if (!entry || entry.expiresAt < Date.now()) {
      sseTickets.delete(ticket);
      res.status(401).json({ error: 'Ticket SSE inválido ou expirado.' });
      return;
    }
    sseTickets.delete(ticket);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const clientId = String(req.query.clientId || `client-${Date.now()}`);
    sseClients.set(res, entry.session);

    const connectEvent: ServerEventPayload = {
      type: 'connected',
      clientId,
      timestamp: new Date().toISOString(),
    };
    res.write(`data: ${JSON.stringify(connectEvent)}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  app.get('/api/state', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json(toPublicState(db, req.authSession));
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body as {
      role?: 'gestor' | 'tecnico';
      operatorCode?: string;
      managerId?: string;
      technicianId?: string;
      pin?: string;
      isDemo?: boolean;
    };

    if (body.isDemo && !DEMO_LOGIN_ENABLED) {
      res.status(403).json({
        error: 'O acesso rápido de demonstração está desativado. Introduza o seu PIN pessoal.',
      });
      return;
    }

    if (body.role === 'gestor') {
      const manager = body.managerId
        ? db.managers.find((m) => m.id === body.managerId)
        : db.managers[0];
      if (!manager) {
        res.status(404).json({ error: 'Gestor não encontrado no servidor.' });
        return;
      }
      const entered = (body.operatorCode ?? '').trim();
      const validPin =
        safeEqualSecret(entered, manager.pin) || safeEqualSecret(entered, MANAGER_ACCESS_CODE);
      if (!body.isDemo && !validPin) {
        res.status(401).json({
          error: `Código de acesso incorreto para ${manager.name}.`,
        });
        return;
      }
      const session: AuthSession = {
        role: 'gestor',
        userName: manager.name,
        managerId: manager.id,
        isDemo: Boolean(body.isDemo),
      };
      const token = issueSessionToken(session);
      res.json({ session, token });
      return;
    }

    if (body.role === 'tecnico') {
      const requestedTechId = typeof body.technicianId === 'string' ? body.technicianId.trim() : '';
      const tech = requestedTechId
        ? db.technicians.find((t) => t.id === requestedTechId)
        : body.isDemo
          ? db.technicians[0]
          : undefined;
      if (!tech) {
        res.status(404).json({ error: 'Técnico não encontrado no servidor.' });
        return;
      }
      const expectedPin = tech.pin?.trim();
      if (!body.isDemo && (!expectedPin || !safeEqualSecret((body.pin ?? '').trim(), expectedPin))) {
        res.status(401).json({
          error: `PIN incorreto para ${tech.name}. Consulte o PIN na ficha do técnico.`,
        });
        return;
      }
      const session: AuthSession = {
        role: 'tecnico',
        userName: tech.name,
        technicianId: tech.id,
        isDemo: Boolean(body.isDemo),
      };
      const token = issueSessionToken(session);
      res.json({ session, token });
      return;
    }

    res.status(400).json({ error: 'Perfil de acesso inválido.' });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const verified = verifySessionToken(extractBearerToken(req), db);
    if (verified) {
      revokedTokenIds.add(verified.jti);
    }
    res.json({ ok: true });
  });

  app.put('/api/managers/:id/pin', requireManager, async (req: Request, res: Response) => {
    const body = req.body as { currentPin?: string; newPin?: string };
    const managerId = req.params.id;
    const target = db.managers.find((m) => m.id === managerId);
    if (!target) {
      res.status(404).json({ error: 'Gestor não encontrado.' });
      return;
    }
    const enteredCurrent = (body.currentPin ?? '').trim();
    if (
      !safeEqualSecret(enteredCurrent, target.pin) &&
      !safeEqualSecret(enteredCurrent, MANAGER_ACCESS_CODE)
    ) {
      res.status(401).json({ error: 'Código atual incorreto.' });
      return;
    }
    const nextPin = (body.newPin ?? '').trim();
    if (nextPin.length < 4) {
      res.status(400).json({ error: 'O novo código deve ter pelo menos 4 caracteres.' });
      return;
    }
    await persistMutation((current) => ({
      ...current,
      managers: current.managers.map((m) =>
        m.id === managerId ? { ...m, pin: nextPin } : m
      ),
    }));
    res.json({ ok: true, managerId });
  });

  app.put('/api/managers/:id', requireManager, async (req: Request, res: Response) => {
    const body = req.body as Partial<ManagerProfile>;
    const managerId = sanitizeSlug((req.params.id || '').trim());
    if (!managerId) {
      res.status(400).json({ error: 'Identificador de gestor inválido.' });
      return;
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'O nome do gestor é obrigatório.' });
      return;
    }

    const existing = db.managers.find((m) => m.id === managerId);
    const rawPin = typeof body.pin === 'string' ? body.pin.trim() : '';
    if (!existing && rawPin.length < 4) {
      res.status(400).json({
        error: 'Defina um Código PIN pessoal com pelo menos 4 caracteres para o novo gestor.',
      });
      return;
    }
    if (existing && rawPin.length > 0 && rawPin.length < 4) {
      res.status(400).json({ error: 'O novo Código PIN deve ter pelo menos 4 caracteres.' });
      return;
    }

    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const emailSlug = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .replace(/\s+/g, '.');
    const normalized: ManagerProfile = {
      id: managerId,
      name,
      roleTitle:
        (typeof body.roleTitle === 'string' ? body.roleTitle.trim() : '') ||
        'Gestão Técnica & Agendamento',
      email: rawEmail || `${emailSlug || managerId}@save21.pt`,
      pin: rawPin.length >= 4 ? rawPin : existing?.pin || '2026',
    };

    const updated = await persistMutation((current) => {
      const exists = current.managers.some((m) => m.id === normalized.id);
      const managers = exists
        ? current.managers.map((m) => (m.id === normalized.id ? normalized : m))
        : [...current.managers, normalized];
      return { ...current, managers };
    });

    const publicManager = toPublicManager(normalized);
    broadcastEvent({
      type: 'manager:upserted',
      manager: publicManager,
      sourceClientId: getSourceClientId(req),
    });
    res.json({
      manager: publicManager,
      managers: toPublicManagers(updated.managers),
    });
  });

  app.delete('/api/managers/:id', requireManager, async (req: Request, res: Response) => {
    const managerId = req.params.id;
    const exists = db.managers.some((m) => m.id === managerId);
    if (!exists) {
      res.status(404).json({ error: 'Gestor não encontrado.' });
      return;
    }
    if (db.managers.length <= 1) {
      res.status(400).json({
        error: 'Deve existir pelo menos 1 gestor ativo na plataforma.',
      });
      return;
    }

    const updated = await persistMutation((current) => ({
      ...current,
      managers: current.managers.filter((m) => m.id !== managerId),
    }));
    broadcastEvent({
      type: 'manager:deleted',
      managerId,
      sourceClientId: getSourceClientId(req),
    });
    res.json({ managers: toPublicManagers(updated.managers) });
  });

  app.put('/api/catalog', requireManager, async (req: Request, res: Response) => {
    const catalog = req.body as PricingCatalog;
    if (!catalog || typeof catalog.laborHourlyRate !== 'number') {
      res.status(400).json({ error: 'Preçário inválido.' });
      return;
    }
    const normalized: PricingCatalog = {
      ...catalog,
      updatedAt: new Date().toISOString(),
    };
    await persistMutation((current) => ({
      ...current,
      catalog: normalized,
    }));
    broadcastEvent({
      type: 'catalog:updated',
      catalog: normalized,
      sourceClientId: getSourceClientId(req),
    });
    res.json({ catalog: normalized });
  });

  app.put('/api/technicians/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    if (req.authSession?.role === 'tecnico' && req.params.id !== req.authSession.technicianId) {
      res.status(403).json({ error: 'Só pode atualizar a sua própria ficha técnica.' });
      return;
    }
    const tech = req.body as Technician;
    if (!tech || !tech.id || !tech.name) {
      res.status(400).json({ error: 'Dados do técnico inválidos.' });
      return;
    }
    const existing = db.technicians.find((item) => item.id === req.params.id);
    const normalized: Technician = {
      ...tech,
      id: req.params.id,
      email: tech.email || existing?.email || `${tech.id}@save21.pt`,
      pin:
        req.authSession?.role === 'gestor'
          ? tech.pin || existing?.pin || '2101'
          : existing?.pin || '2101',
    };
    const updated = await persistMutation((current) => {
      const exists = current.technicians.some((item) => item.id === normalized.id);
      const technicians = exists
        ? current.technicians.map((item) => (item.id === normalized.id ? normalized : item))
        : [...current.technicians, normalized];
      return { ...current, technicians };
    });
    broadcastEvent({
      type: 'technician:upserted',
      technician: normalized,
      sourceClientId: getSourceClientId(req),
    });
    res.json({
      technician:
        req.authSession?.role === 'tecnico' ? stripTechnicianPin(normalized) : normalized,
      technicians:
        req.authSession?.role === 'tecnico'
          ? updated.technicians.map(stripTechnicianPin)
          : updated.technicians,
    });
  });

  app.delete('/api/technicians/:id', requireManager, async (req: Request, res: Response) => {
    const technicianId = req.params.id;
    const updated = await persistMutation((current) => ({
      ...current,
      technicians: current.technicians.filter((t) => t.id !== technicianId),
      scheduleNotes: current.scheduleNotes.filter((n) => n.technicianId !== technicianId),
      orders: current.orders.map((o) => {
        const remaining: string[] = [];
        if (o.technicianId && o.technicianId !== technicianId) {
          remaining.push(o.technicianId);
        }
        for (const extraId of o.additionalTechnicianIds ?? []) {
          if (extraId && extraId !== technicianId && !remaining.includes(extraId)) {
            remaining.push(extraId);
          }
        }
        const [nextPrimary = '', ...nextAdditional] = remaining;
        return {
          ...o,
          technicianId: nextPrimary,
          additionalTechnicianIds: nextAdditional.length > 0 ? nextAdditional : undefined,
        };
      }),
    }));
    broadcastEvent({
      type: 'technician:deleted',
      technicianId,
      sourceClientId: getSourceClientId(req),
    });
    res.json({ technicians: updated.technicians, orders: updated.orders });
  });

  app.put('/api/schedule-notes/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Partial<TechnicianScheduleNote>;
    const noteId = sanitizeSlug((req.params.id || '').trim());
    if (!noteId) {
      res.status(400).json({ error: 'Identificador de registo inválido.' });
      return;
    }

    const technicianId = typeof body.technicianId === 'string' ? body.technicianId.trim() : '';
    if (req.authSession?.role === 'tecnico' && technicianId !== req.authSession.technicianId) {
      res.status(403).json({ error: 'Só pode gerir a sua própria agenda.' });
      return;
    }
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!technicianId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) {
      res.status(400).json({ error: 'Dados do registo de agenda inválidos.' });
      return;
    }

    const validPeriods = ['Manhã', 'Manhã/Tarde', 'Tarde', 'Dia Todo'] as const;
    const validTypes = [
      'Nota Pessoal',
      'Férias / Ausência',
      'Formação',
      'Oficina / Viatura',
      'Outra',
    ] as const;

    const period = validPeriods.includes(body.period as (typeof validPeriods)[number])
      ? (body.period as TechnicianScheduleNote['period'])
      : 'Dia Todo';
    const type = validTypes.includes(body.type as (typeof validTypes)[number])
      ? (body.type as TechnicianScheduleNote['type'])
      : 'Nota Pessoal';

    const now = new Date().toISOString();
    const existing = db.scheduleNotes.find((n) => n.id === noteId);
    const normalized: TechnicianScheduleNote = {
      id: noteId,
      technicianId,
      date,
      period,
      type,
      title,
      notes: typeof body.notes === 'string' ? body.notes.trim() : '',
      visibleToManager: Boolean(body.visibleToManager),
      createdAt: existing?.createdAt || body.createdAt || now,
      updatedAt: now,
    };

    const updated = await persistMutation((current) => {
      const exists = current.scheduleNotes.some((n) => n.id === normalized.id);
      const scheduleNotes = exists
        ? current.scheduleNotes.map((n) => (n.id === normalized.id ? normalized : n))
        : [...current.scheduleNotes, normalized];
      return { ...current, scheduleNotes };
    });

    broadcastEvent({
      type: 'schedule-note:upserted',
      note: normalized,
      sourceClientId: getSourceClientId(req),
    });
    res.json({
      note: normalized,
      scheduleNotes:
        req.authSession?.role === 'tecnico'
          ? updated.scheduleNotes.filter((n) => n.technicianId === req.authSession?.technicianId)
          : updated.scheduleNotes,
    });
  });

  app.delete('/api/schedule-notes/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const noteId = req.params.id;
    const target = db.scheduleNotes.find((n) => n.id === noteId);
    if (
      target &&
      req.authSession?.role === 'tecnico' &&
      target.technicianId !== req.authSession.technicianId
    ) {
      res.status(403).json({ error: 'Só pode apagar registos da sua própria agenda.' });
      return;
    }
    const updated = await persistMutation((current) => ({
      ...current,
      scheduleNotes: current.scheduleNotes.filter((n) => n.id !== noteId),
    }));
    broadcastEvent({
      type: 'schedule-note:deleted',
      noteId,
      sourceClientId: getSourceClientId(req),
    });
    res.json({
      scheduleNotes:
        req.authSession?.role === 'tecnico'
          ? updated.scheduleNotes.filter((n) => n.technicianId === req.authSession?.technicianId)
          : updated.scheduleNotes,
    });
  });

  app.put('/api/work-orders/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const order = req.body as WorkOrder;
    if (!order || !order.id || !order.orderNumber) {
      res.status(400).json({ error: 'Dados da ordem de trabalho inválidos.' });
      return;
    }
    const existing = db.orders.find((item) => item.id === req.params.id);
    if (req.authSession?.role === 'tecnico') {
      if (!existing || !isTechAssigned(existing, req.authSession.technicianId)) {
        res.status(403).json({ error: 'Só pode atualizar OTs que lhe estão atribuídas.' });
        return;
      }
    }
    const baseOrder: WorkOrder =
      req.authSession?.role === 'tecnico' && existing
        ? {
            ...existing,
            status: order.status,
            equipment: {
              ...existing.equipment,
              serialNumber: order.equipment?.serialNumber ?? existing.equipment.serialNumber,
            },
            requestedParts: order.requestedParts ?? existing.requestedParts,
            report: order.report ?? existing.report,
            lastModifiedBy: req.authSession.userName,
          }
        : order;
    const normalized = normalizeOrderPhotosOnServer({
      ...baseOrder,
      id: req.params.id,
      updatedAt: new Date().toISOString(),
    });
    const updated = await persistMutation((current) => {
      const exists = current.orders.some((item) => item.id === normalized.id);
      const orders = exists
        ? current.orders.map((item) => (item.id === normalized.id ? normalized : item))
        : [normalized, ...current.orders];
      return { ...current, orders };
    });
    broadcastEvent({
      type: 'order:upserted',
      order: normalized,
      sourceClientId: getSourceClientId(req),
    });
    res.json({
      order: normalized,
      orders:
        req.authSession?.role === 'tecnico'
          ? updated.orders.filter((o) => isTechAssigned(o, req.authSession?.technicianId))
          : updated.orders,
    });
  });

  app.delete('/api/work-orders/:id', requireManager, async (req: Request, res: Response) => {
    const orderId = req.params.id;
    const updated = await persistMutation((current) => ({
      ...current,
      orders: current.orders.filter((o) => o.id !== orderId),
    }));
    broadcastEvent({
      type: 'order:deleted',
      orderId,
      sourceClientId: getSourceClientId(req),
    });
    res.json({ orders: updated.orders });
  });

  app.post('/api/notifications', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const notif = req.body as TechnicianNotification;
    if (!notif || !notif.id || !notif.orderId) {
      res.status(400).json({ error: 'Notificação inválida.' });
      return;
    }
    if (req.authSession?.role === 'tecnico') {
      const targetOrder = db.orders.find((o) => o.id === notif.orderId);
      if (!targetOrder || !isTechAssigned(targetOrder, req.authSession.technicianId)) {
        res.status(403).json({ error: 'Sem permissão para emitir notificações sobre esta OT.' });
        return;
      }
    }
    const updated = await persistMutation((current) => {
      const alreadyExists = current.notifications.some((n) => n.id === notif.id);
      const notifications = alreadyExists
        ? current.notifications
        : [notif, ...current.notifications].slice(0, 200);
      return { ...current, notifications };
    });
    broadcastEvent({
      type: 'notification:added',
      notification: notif,
      sourceClientId: getSourceClientId(req),
    });
    res.json({
      notification: notif,
      notifications: toPublicState(updated, req.authSession).notifications,
    });
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const notificationId = req.params.id;
    const target = db.notifications.find((n) => n.id === notificationId);
    if (
      target &&
      req.authSession?.role === 'tecnico' &&
      (target.recipientRole === 'gestor' || target.technicianId !== req.authSession.technicianId)
    ) {
      res.status(403).json({ error: 'Só pode marcar como lidas as suas próprias notificações.' });
      return;
    }
    const updated = await persistMutation((current) => ({
      ...current,
      notifications: current.notifications.map((item) =>
        item.id === notificationId ? { ...item, read: true } : item
      ),
    }));
    broadcastEvent({
      type: 'notifications:updated',
      notifications: updated.notifications,
      sourceClientId: getSourceClientId(req),
    });
    res.json({ notifications: toPublicState(updated, req.authSession).notifications });
  });

  app.patch(
    '/api/notifications/technician/:technicianId/read-all',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const technicianId = req.params.technicianId;
      if (req.authSession?.role === 'tecnico' && technicianId !== req.authSession.technicianId) {
        res.status(403).json({ error: 'Só pode gerir as suas próprias notificações.' });
        return;
      }
      const updated = await persistMutation((current) => ({
        ...current,
        notifications: current.notifications.map((item) =>
          item.technicianId === technicianId && item.recipientRole !== 'gestor'
            ? { ...item, read: true }
            : item
        ),
      }));
      broadcastEvent({
        type: 'notifications:updated',
        notifications: updated.notifications,
        sourceClientId: getSourceClientId(req),
      });
      res.json({ notifications: toPublicState(updated, req.authSession).notifications });
    }
  );

  app.patch('/api/notifications/manager/read-all', requireManager, async (req: Request, res: Response) => {
    const updated = await persistMutation((current) => ({
      ...current,
      notifications: current.notifications.map((item) =>
        item.recipientRole === 'gestor' ? { ...item, read: true } : item
      ),
    }));
    broadcastEvent({
      type: 'notifications:updated',
      notifications: updated.notifications,
      sourceClientId: getSourceClientId(req),
    });
    res.json({ notifications: updated.notifications });
  });

  app.patch(
    '/api/notifications/technician/:technicianId/order/:orderId/read',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const { technicianId, orderId } = req.params;
      if (req.authSession?.role === 'tecnico' && technicianId !== req.authSession.technicianId) {
        res.status(403).json({ error: 'Só pode gerir as suas próprias notificações.' });
        return;
      }
      const updated = await persistMutation((current) => ({
        ...current,
        notifications: current.notifications.map((item) =>
          item.technicianId === technicianId &&
          item.orderId === orderId &&
          item.recipientRole !== 'gestor'
            ? { ...item, read: true }
            : item
        ),
      }));
      broadcastEvent({
        type: 'notifications:updated',
        notifications: updated.notifications,
        sourceClientId: getSourceClientId(req),
      });
      res.json({ notifications: toPublicState(updated, req.authSession).notifications });
    }
  );

  app.post('/api/demo/reset', requireManager, async (req: Request, res: Response) => {
    if (!DEMO_LOGIN_ENABLED) {
      res.status(403).json({
        error: 'Reposição de demonstração desativada em modo de produção.',
      });
      return;
    }
    const updated = await persistMutation((current) => ({
      ...createSeedDatabase(),
      managers: current.managers,
    }));
    const publicState = toPublicState(updated);
    broadcastEvent({
      type: 'db:reset',
      state: publicState,
      sourceClientId: getSourceClientId(req),
    });
    res.json(publicState);
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API não encontrado.' });
  });

  const distDir = path.join(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const runningUnderTsx = process.execArgv.some((arg) => arg.includes('tsx'));
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (!runningUnderTsx &&
      process.env.NODE_ENV !== 'development' &&
      process.env.npm_lifecycle_event !== 'dev' &&
      fs.existsSync(distIndex));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' || Boolean(process.env.NGINX_PORT) ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Save21] Servidor ${isProd ? 'produção' : 'desenvolvimento'} ativo em http://0.0.0.0:${PORT} (BD: ${DB_FILE})`
    );
  });
}

startServer().catch((error) => {
  console.error('[Save21] Falha ao iniciar servidor:', error);
  process.exit(1);
});
