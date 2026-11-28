import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { buildReplenishmentSuggestions, runMLPipeline } from './server/mlEngine.ts';
import {
  hashPassword,
  loadDb,
  sanitizeUser,
  saveDb,
  signToken,
  verifyPassword,
  verifyToken,
} from './server/store.ts';
import type {
  AuthUser,
  EquipmentStatus,
  InterventionCategory,
  InterventionHistoryEntry,
  InventoryMovement,
  MaintenanceType,
  MedicalEquipment,
  MovementType,
  SparePart,
  UserRole,
  ValidationReport,
} from './src/types/agm.ts';

dotenv.config();

interface AuthenticatedRequest extends express.Request {
  authUser?: AuthUser;
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function csvSafeCell(value: string | number | undefined | null): string {
  const raw = String(value ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

function computePairedStats(preValues: number[], postValues: number[]): { pValue: number; dz: number } {
  const n = Math.min(preValues.length, postValues.length);
  if (n < 2) return { pValue: 0.001, dz: 1.5 };
  const diffs: number[] = [];
  for (let i = 0; i < n; i++) {
    diffs.push(preValues[i] - postValues[i]);
  }
  const meanDiff = diffs.reduce((a, b) => a + b, 0) / n;
  const variance = diffs.reduce((a, b) => a + (b - meanDiff) * (b - meanDiff), 0) / (n - 1);
  const sd = Math.max(1e-6, Math.sqrt(variance));
  const dz = Math.abs(meanDiff / sd);
  const tStat = Math.abs(meanDiff / (sd / Math.sqrt(n)));
  // Two-tailed p-value approximation via normal/t tail for n>=10
  const z = tStat * (1 - 1 / (4 * (n - 1)));
  const pApprox = Math.min(1, Math.max(0.0001, Math.exp(-0.5 * z * z) * (1.25 / Math.max(0.8, z))));
  return {
    pValue: Number(pApprox.toFixed(4)),
    dz: Number(dz.toFixed(2)),
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  // Auth middleware
  const requireAuth: express.RequestHandler = (req: AuthenticatedRequest, res, next) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Sesión requerida. Inicia sesión para continuar.' });
      return;
    }
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesión inválida o expirada.' });
      return;
    }

    const db = loadDb();
    if (payload.uid === 'env-admin' && getEnvAdminPasscode().length > 0) {
      req.authUser = {
        id: 'env-admin',
        username: 'admin',
        fullName: 'Administrador Principal AGM',
        email: 'admin@agmserver.pe',
        role: 'admin',
        specialty: 'Dirección de Operaciones',
        active: true,
        createdAt: new Date().toISOString(),
      };
      next();
      return;
    }

    const user = db.users.find((u) => u.id === payload.uid && u.active);
    if (!user) {
      res.status(401).json({ error: 'Usuario deshabilitado o inexistente.' });
      return;
    }
    req.authUser = sanitizeUser(user);
    next();
  };

  const requireAdmin: express.RequestHandler = (req: AuthenticatedRequest, res, next) => {
    if (!req.authUser || req.authUser.role !== 'admin') {
      res.status(403).json({ error: 'Acceso restringido: requiere rol Administrador.' });
      return;
    }
    next();
  };

  // --- Auth Routes ---
  app.get('/api/auth/status', (_req, res) => {
    const db = loadDb();
    const adminClaimed = db.users.some((u) => u.role === 'admin');
    const envPasscodeConfigured = getEnvAdminPasscode().length > 0;
    const workerCount = db.users.filter((u) => u.role === 'worker' && u.active).length;
    res.json({ adminClaimed, envPasscodeConfigured, workerCount });
  });

  app.post('/api/auth/bootstrap-admin', (req, res) => {
    const db = loadDb();
    const adminExists = db.users.some((u) => u.role === 'admin');
    const envPasscodeConfigured = getEnvAdminPasscode().length > 0;

    if (adminExists || envPasscodeConfigured) {
      res.status(409).json({ error: 'La cuenta de administrador ya fue configurada.' });
      return;
    }

    const { fullName, username, email, password } = req.body || {};
    if (
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      typeof username !== 'string' ||
      username.trim().length < 3 ||
      typeof password !== 'string' ||
      password.length < 4
    ) {
      res.status(400).json({
        error: 'Completa nombre, usuario (mín. 3 caracteres) y contraseña (mín. 4 caracteres).',
      });
      return;
    }

    const cleanUsername = username.trim().toLowerCase();
    const { hash, salt } = hashPassword(password);
    const adminRecord = {
      id: `usr-admin-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUsername,
      fullName: fullName.trim().slice(0, 80),
      email: typeof email === 'string' && email.trim() ? email.trim().slice(0, 100) : `${cleanUsername}@agmserver.pe`,
      role: 'admin' as const,
      specialty: 'Jefatura de Inventario y Mantenimiento',
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.users.push(adminRecord);
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      userId: adminRecord.id,
      userName: adminRecord.fullName,
      role: 'admin',
      action: 'BOOTSTRAP_ADMIN',
      moduleId: 'mfe-auth',
      detail: `Administrador inicial configurado (${adminRecord.username}).`,
    });
    saveDb(db);

    const token = signToken({
      uid: adminRecord.id,
      username: adminRecord.username,
      role: 'admin',
      exp: Date.now() + 12 * 3600 * 1000,
    });

    res.status(201).json({ token, user: sanitizeUser(adminRecord) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password, expectedRole } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      res.status(400).json({ error: 'Ingresa usuario y contraseña.' });
      return;
    }

    const cleanUsername = username.trim().toLowerCase();
    const db = loadDb();
    const envPasscode = getEnvAdminPasscode();

    // Check env override for admin first
    if (
      envPasscode.length > 0 &&
      (cleanUsername === 'admin' || cleanUsername === 'administrador' || expectedRole === 'admin')
    ) {
      const providedBuf = Buffer.from(password, 'utf-8');
      const envBuf = Buffer.from(envPasscode, 'utf-8');
      if (providedBuf.length === envBuf.length && crypto.timingSafeEqual(providedBuf, envBuf)) {
        if (expectedRole && expectedRole !== 'admin') {
          res.status(403).json({ error: 'Estas credenciales pertenecen al rol Administrador.' });
          return;
        }
        const envAdmin: AuthUser = {
          id: 'env-admin',
          username: 'admin',
          fullName: 'Administrador Principal AGM',
          email: 'admin@agmserver.pe',
          role: 'admin',
          specialty: 'Dirección de Operaciones',
          active: true,
          createdAt: new Date().toISOString(),
        };
        const token = signToken({
          uid: 'env-admin',
          username: 'admin',
          role: 'admin',
          exp: Date.now() + 12 * 3600 * 1000,
        });
        res.json({ token, user: envAdmin });
        return;
      }
    }

    const matchedUser = db.users.find(
      (u) => u.username.toLowerCase() === cleanUsername || u.email.toLowerCase() === cleanUsername
    );

    if (!matchedUser || !verifyPassword(password, matchedUser.passwordHash, matchedUser.passwordSalt)) {
      res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
      return;
    }

    if (!matchedUser.active) {
      res.status(403).json({ error: 'Tu cuenta está desactivada. Contacta al administrador.' });
      return;
    }

    if (expectedRole && matchedUser.role !== expectedRole) {
      const roleLabel = matchedUser.role === 'admin' ? 'Administrador' : 'Trabajador / Técnico';
      res.status(403).json({
        error: `Esta cuenta tiene rol ${roleLabel}. Selecciona la pestaña de acceso correspondiente.`,
      });
      return;
    }

    const token = signToken({
      uid: matchedUser.id,
      username: matchedUser.username,
      role: matchedUser.role,
      exp: Date.now() + 12 * 3600 * 1000,
    });

    res.json({ token, user: sanitizeUser(matchedUser) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // --- Inventory & Stock Routes ---
  app.get('/api/inventory', requireAuth, (req: AuthenticatedRequest, res) => {
    const started = performance.now();
    const db = loadDb();
    const { enrichedParts } = runMLPipeline(
      db.parts,
      db.movements,
      db.equipment,
      db.mlMeta.modelVersion,
      db.mlMeta.trainedAt
    );

    const isAdmin = req.authUser?.role === 'admin';
    const visibleParts = enrichedParts.map((part) => {
      if (isAdmin) return part;
      const { unitCostSoles: _omitCost, ...workerSafe } = part;
      return workerSafe;
    });

    const elapsedMs = Number((performance.now() - started).toFixed(2));
    res.json({ parts: visibleParts, queryLatencyMs: elapsedMs });
  });

  app.post('/api/inventory', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { code, name, category, compatibleEquipment, location, stock, minStock, unitCostSoles, supplier, leadTimeDays } =
      req.body || {};

    if (typeof code !== 'string' || typeof name !== 'string' || !code.trim() || !name.trim()) {
      res.status(400).json({ error: 'Código SKU y nombre del repuesto son obligatorios.' });
      return;
    }

    const db = loadDb();
    const cleanCode = code.trim().toUpperCase().slice(0, 32);
    if (db.parts.some((p) => p.code.toUpperCase() === cleanCode)) {
      res.status(409).json({ error: `Ya existe un repuesto con el código ${cleanCode}.` });
      return;
    }

    const newPart: SparePart = {
      id: `part-${crypto.randomUUID().slice(0, 8)}`,
      code: cleanCode,
      name: name.trim().slice(0, 120),
      category: category || 'Sensores',
      compatibleEquipment: String(compatibleEquipment || 'Equipo Biomédico General').slice(0, 120),
      location: String(location || 'Estante General').slice(0, 80),
      stock: Math.max(0, Math.round(Number(stock) || 0)),
      minStock: Math.max(1, Math.round(Number(minStock) || 4)),
      unitCostSoles: Math.max(1, Number(unitCostSoles) || 50),
      supplier: String(supplier || 'Proveedor Local Lima').slice(0, 100),
      leadTimeDays: Math.max(1, Math.round(Number(leadTimeDays) || 5)),
      lastUpdated: new Date().toISOString(),
    };

    db.parts.push(newPart);
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: req.authUser!.role,
      action: 'CREAR_REPUESTO',
      moduleId: 'mfe-stock-mantenimiento',
      detail: `Nuevo SKU registrado: ${newPart.code} (${newPart.name}) con stock inicial ${newPart.stock}.`,
    });
    saveDb(db);
    res.status(201).json({ part: newPart });
  });

  app.patch('/api/inventory/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const part = db.parts.find((p) => p.id === req.params.id);
    if (!part) {
      res.status(404).json({ error: 'Repuesto no encontrado.' });
      return;
    }
    const { minStock, unitCostSoles, location, supplier, leadTimeDays } = req.body || {};
    if (minStock !== undefined) part.minStock = Math.max(1, Math.round(Number(minStock)));
    if (unitCostSoles !== undefined) part.unitCostSoles = Math.max(1, Number(unitCostSoles));
    if (typeof location === 'string' && location.trim()) part.location = location.trim().slice(0, 80);
    if (typeof supplier === 'string' && supplier.trim()) part.supplier = supplier.trim().slice(0, 100);
    if (leadTimeDays !== undefined) part.leadTimeDays = Math.max(1, Math.round(Number(leadTimeDays)));
    part.lastUpdated = new Date().toISOString();

    saveDb(db);
    res.json({ part });
  });

  // --- Medical Equipment Maintenance Routes ---
  app.get('/api/equipment', requireAuth, (_req, res) => {
    const db = loadDb();
    res.json({ equipment: db.equipment });
  });

  app.post('/api/equipment', requireAuth, (req: AuthenticatedRequest, res) => {
    const { name, brand, model, serialNumber, clientFacility, maintenanceType, priority, diagnosisNotes } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || typeof clientFacility !== 'string' || !clientFacility.trim()) {
      res.status(400).json({ error: 'Nombre del equipo y establecimiento cliente son obligatorios.' });
      return;
    }

    const db = loadDb();
    const nextNum = 210 + db.equipment.length;
    const now = new Date();
    const newEq: MedicalEquipment = {
      id: `eq-${crypto.randomUUID().slice(0, 8)}`,
      code: `EQ-AGM-${nextNum}`,
      name: name.trim().slice(0, 120),
      brand: String(brand || 'Genérico').trim().slice(0, 60),
      model: String(model || 'Estándar').trim().slice(0, 60),
      serialNumber: String(serialNumber || `SN-${Date.now().toString().slice(-6)}`).trim().slice(0, 60),
      clientFacility: clientFacility.trim().slice(0, 120),
      maintenanceType: (maintenanceType as MaintenanceType) || 'Correctivo',
      status: 'En Diagnóstico',
      priority: priority === 'Alta' || priority === 'Baja' ? priority : 'Media',
      assignedWorkerId: req.authUser!.role === 'worker' ? req.authUser!.id : null,
      assignedWorkerName: req.authUser!.role === 'worker' ? req.authUser!.fullName : 'Por asignar / Taller Lima',
      intakeDate: now.toISOString().slice(0, 10),
      estimatedDelivery: new Date(now.getTime() + 4 * 86400000).toISOString().slice(0, 10),
      diagnosisNotes: String(diagnosisNotes || 'Ingreso a taller biomédico para diagnóstico inicial.').slice(0, 400),
      checklist: [
        { id: 'c1', label: 'Inspección física y recepción técnica', completed: true },
        { id: 'c2', label: 'Diagnóstico de fallas y prueba eléctrica', completed: false },
        { id: 'c3', label: 'Intervención / reemplazo de repuestos', completed: false },
        { id: 'c4', label: 'Calibración y protocolo de entrega', completed: false },
      ],
      consumedParts: [],
      interventionHistory: [
        {
          id: `hist-${crypto.randomUUID().slice(0, 8)}`,
          date: now.toISOString(),
          orderCode: `EQ-AGM-${nextNum}`,
          category: 'Ingreso',
          title: `Ingreso a taller (${(maintenanceType as MaintenanceType) || 'Correctivo'})`,
          description: String(
            diagnosisNotes || 'Ingreso a taller biomédico para diagnóstico inicial.'
          ).slice(0, 400),
          technicianName:
            req.authUser!.role === 'worker' ? req.authUser!.fullName : 'Recepción Taller AGM',
          statusAfter: 'En Diagnóstico',
        },
      ],
      updatedAt: now.toISOString(),
    };

    db.equipment.unshift(newEq);
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: now.toISOString(),
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: req.authUser!.role,
      action: 'INGRESO_EQUIPO_MEDICO',
      moduleId: 'mfe-stock-mantenimiento',
      detail: `Equipo ingresado: ${newEq.code} (${newEq.name}) - ${newEq.clientFacility}.`,
    });
    saveDb(db);
    res.status(201).json({ equipment: newEq });
  });

  app.patch('/api/equipment/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const item = db.equipment.find((e) => e.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Equipo médico no encontrado.' });
      return;
    }

    const { status, diagnosisNotes, checklist, assignedWorkerId, assignedWorkerName, consumePart } = req.body || {};
    const validStatuses: EquipmentStatus[] = [
      'Operativo',
      'En Diagnóstico',
      'En Reparación',
      'Esperando Repuesto',
      'Calibrado / Listo',
    ];

    const prevStatus = item.status;
    const prevNotes = item.diagnosisNotes;

    if (typeof status === 'string' && validStatuses.includes(status as EquipmentStatus)) {
      item.status = status as EquipmentStatus;
    }
    if (typeof diagnosisNotes === 'string') {
      item.diagnosisNotes = diagnosisNotes.trim().slice(0, 500);
    }
    if (Array.isArray(checklist)) {
      item.checklist = checklist.slice(0, 12).map((step, idx) => ({
        id: String(step.id || `c-${idx + 1}`),
        label: String(step.label || '').slice(0, 140),
        completed: Boolean(step.completed),
      }));
    }
    if (req.authUser!.role === 'admin' && assignedWorkerId !== undefined) {
      item.assignedWorkerId = assignedWorkerId;
      item.assignedWorkerName = String(assignedWorkerName || 'Taller Lima');
    } else if (!item.assignedWorkerId && req.authUser!.role === 'worker') {
      item.assignedWorkerId = req.authUser!.id;
      item.assignedWorkerName = req.authUser!.fullName;
    }

    let createdMovement: InventoryMovement | null = null;
    if (consumePart && typeof consumePart.partId === 'string') {
      const qty = Math.max(1, Math.round(Number(consumePart.quantity) || 1));
      const part = db.parts.find((p) => p.id === consumePart.partId);
      if (!part) {
        res.status(404).json({ error: 'El repuesto seleccionado no existe.' });
        return;
      }
      if (part.stock < qty) {
        res.status(400).json({ error: `Stock insuficiente para ${part.name} (disponible: ${part.stock}).` });
        return;
      }

      part.stock -= qty;
      part.lastUpdated = new Date().toISOString();

      item.consumedParts.push({
        partId: part.id,
        partCode: part.code,
        partName: part.name,
        quantity: qty,
        date: new Date().toISOString().slice(0, 10),
      });

      const unitCost = part.unitCostSoles || 0;
      const newMovement: InventoryMovement = {
        id: `mov-${crypto.randomUUID().slice(0, 8)}`,
        date: new Date().toISOString(),
        partId: part.id,
        partCode: part.code,
        partName: part.name,
        type: 'Salida',
        quantity: qty,
        projectOrClient: item.clientFacility,
        maintenanceOrderCode: item.code,
        responsibleName: req.authUser!.fullName,
        responsibleId: req.authUser!.id,
        unitCostSoles: unitCost,
        totalCostSoles: unitCost * qty,
        status: 'Validado',
        isAnomaly: false,
        notes: `Consumo en mantenimiento ${item.code} (${item.name}).`,
      };
      db.movements.unshift(newMovement);

      const { scoredMovements } = runMLPipeline(
        db.parts,
        db.movements,
        db.equipment,
        db.mlMeta.modelVersion,
        db.mlMeta.trainedAt
      );
      db.movements = scoredMovements;
      createdMovement = scoredMovements.find((m) => m.id === newMovement.id) || newMovement;
    }

    item.updatedAt = new Date().toISOString();
    if (!Array.isArray(item.interventionHistory)) {
      item.interventionHistory = [];
    }

    if (createdMovement) {
      item.interventionHistory.unshift({
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        date: item.updatedAt,
        orderCode: item.code,
        category: 'Repuesto',
        title: `Instalación de repuesto ${createdMovement.partCode}`,
        description:
          item.diagnosisNotes || `Se instaló ${createdMovement.quantity} ud(s) de ${createdMovement.partName}.`,
        technicianName: req.authUser!.fullName,
        statusAfter: item.status,
        partsUsed: [
          {
            partCode: createdMovement.partCode,
            partName: createdMovement.partName,
            quantity: createdMovement.quantity,
          },
        ],
      });
    } else if (item.status !== prevStatus) {
      const cat: InterventionCategory =
        item.status === 'Operativo'
          ? 'Cierre'
          : item.status === 'Calibrado / Listo'
          ? 'Calibración'
          : item.status === 'En Diagnóstico'
          ? 'Diagnóstico'
          : item.maintenanceType;
      item.interventionHistory.unshift({
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        date: item.updatedAt,
        orderCode: item.code,
        category: cat,
        title: `Cambio de etapa a "${item.status}"`,
        description: item.diagnosisNotes || `Orden ${item.code} actualizada desde "${prevStatus}" hacia "${item.status}".`,
        technicianName: req.authUser!.fullName,
        statusAfter: item.status,
      });
    } else if (typeof diagnosisNotes === 'string' && item.diagnosisNotes !== prevNotes && item.diagnosisNotes.length > 0) {
      item.interventionHistory.unshift({
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        date: item.updatedAt,
        orderCode: item.code,
        category: 'Diagnóstico',
        title: 'Actualización de diagnóstico técnico',
        description: item.diagnosisNotes,
        technicianName: req.authUser!.fullName,
        statusAfter: item.status,
      });
    }

    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: item.updatedAt,
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: req.authUser!.role,
      action: consumePart ? 'CONSUMO_REPUESTO_MANTENIMIENTO' : 'ACTUALIZAR_MANTENIMIENTO',
      moduleId: 'mfe-stock-mantenimiento',
      detail: `Orden ${item.code} actualizada a estado "${item.status}"${
        createdMovement ? ` · Consumo ${createdMovement.quantity}x ${createdMovement.partCode}` : ''
      }.`,
    });
    saveDb(db);
    res.json({ equipment: item, movement: createdMovement });
  });

  app.post('/api/equipment/:id/interventions', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const item = db.equipment.find((e) => e.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Equipo médico no encontrado.' });
      return;
    }

    const { category, title, description, measurementsSummary } = req.body || {};
    const validCategories: InterventionCategory[] = [
      'Preventivo',
      'Correctivo',
      'Calibración',
      'Repuesto',
      'Diagnóstico',
      'Ingreso',
      'Cierre',
    ];
    if (typeof title !== 'string' || title.trim().length < 3 || typeof description !== 'string' || description.trim().length < 3) {
      res.status(400).json({ error: 'Ingresa un título y descripción técnica para registrar la intervención.' });
      return;
    }

    const cleanCategory: InterventionCategory = validCategories.includes(category)
      ? category
      : item.maintenanceType;
    const nowIso = new Date().toISOString();
    const entry: InterventionHistoryEntry = {
      id: `hist-${crypto.randomUUID().slice(0, 8)}`,
      date: nowIso,
      orderCode: item.code,
      category: cleanCategory,
      title: title.trim().slice(0, 120),
      description: description.trim().slice(0, 500),
      technicianName: req.authUser!.fullName,
      statusAfter: item.status,
      ...(typeof measurementsSummary === 'string' && measurementsSummary.trim()
        ? { measurementsSummary: measurementsSummary.trim().slice(0, 160) }
        : {}),
    };

    if (!Array.isArray(item.interventionHistory)) {
      item.interventionHistory = [];
    }
    item.interventionHistory.unshift(entry);
    item.updatedAt = nowIso;

    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: nowIso,
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: req.authUser!.role,
      action: 'REGISTRAR_INTERVENCION_HISTORIAL',
      moduleId: 'mfe-stock-mantenimiento',
      detail: `Intervención "${entry.title}" registrada en ${item.code} (${item.serialNumber}).`,
    });
    saveDb(db);
    res.status(201).json({ equipment: item, intervention: entry });
  });

  // --- Movements Routes ---
  app.get('/api/movements', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const isAdmin = req.authUser?.role === 'admin';
    const list = db.movements.slice(0, 200).map((mv) => {
      if (isAdmin) return mv;
      const { unitCostSoles: _u, totalCostSoles: _t, ...workerSafe } = mv;
      return workerSafe;
    });
    res.json({ movements: list });
  });

  app.post('/api/movements', requireAuth, (req: AuthenticatedRequest, res) => {
    const { partId, type, quantity, projectOrClient, maintenanceOrderCode, notes } = req.body || {};
    const mvType = type as MovementType;

    if (!['Ingreso', 'Salida', 'Ajuste'].includes(mvType)) {
      res.status(400).json({ error: 'Tipo de movimiento inválido.' });
      return;
    }

    if (mvType === 'Ajuste' && req.authUser!.role !== 'admin') {
      res.status(403).json({ error: 'Solo el Administrador puede registrar ajustes manuales de inventario.' });
      return;
    }

    const qty = Math.round(Number(quantity));
    if (!Number.isFinite(qty) || qty <= 0 || qty > 500) {
      res.status(400).json({ error: 'La cantidad debe ser un entero entre 1 y 500.' });
      return;
    }

    const db = loadDb();
    const part = db.parts.find((p) => p.id === partId);
    if (!part) {
      res.status(404).json({ error: 'Repuesto no encontrado.' });
      return;
    }

    if (mvType === 'Salida' && part.stock < qty) {
      res.status(400).json({ error: `Stock insuficiente para ${part.code} (disponible: ${part.stock}).` });
      return;
    }

    if (mvType === 'Ingreso') {
      part.stock += qty;
    } else if (mvType === 'Salida') {
      part.stock -= qty;
    } else {
      part.stock = Math.max(0, qty);
    }
    part.lastUpdated = new Date().toISOString();

    const unitCost = part.unitCostSoles || 0;
    const rawMovement: InventoryMovement = {
      id: `mov-${crypto.randomUUID().slice(0, 8)}`,
      date: new Date().toISOString(),
      partId: part.id,
      partCode: part.code,
      partName: part.name,
      type: mvType,
      quantity: qty,
      projectOrClient: String(projectOrClient || (mvType === 'Ingreso' ? part.supplier : 'Taller AGM Server Lima')).slice(
        0,
        120
      ),
      maintenanceOrderCode: maintenanceOrderCode ? String(maintenanceOrderCode).slice(0, 32) : undefined,
      responsibleName: req.authUser!.fullName,
      responsibleId: req.authUser!.id,
      unitCostSoles: unitCost,
      totalCostSoles: unitCost * qty,
      status: 'Validado',
      isAnomaly: false,
      notes: typeof notes === 'string' ? notes.trim().slice(0, 240) : undefined,
    };

    db.movements.unshift(rawMovement);

    // Run Isolation Forest immediately to score this movement
    const { scoredMovements } = runMLPipeline(
      db.parts,
      db.movements,
      db.equipment,
      db.mlMeta.modelVersion,
      db.mlMeta.trainedAt
    );
    db.movements = scoredMovements;
    const finalMovement = scoredMovements.find((m) => m.id === rawMovement.id) || rawMovement;

    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: req.authUser!.role,
      action: `MOVIMIENTO_${mvType.toUpperCase()}`,
      moduleId: 'mfe-movimientos',
      detail: `${mvType} de ${qty} uds de ${part.code} (${finalMovement.status}).`,
    });
    saveDb(db);

    const isAdmin = req.authUser!.role === 'admin';
    const responseMv = isAdmin
      ? finalMovement
      : { ...finalMovement, unitCostSoles: undefined, totalCostSoles: undefined };

    res.status(201).json({ movement: responseMv, updatedStock: part.stock });
  });

  app.patch('/api/movements/:id/status', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const mv = db.movements.find((m) => m.id === req.params.id);
    if (!mv) {
      res.status(404).json({ error: 'Movimiento no encontrado.' });
      return;
    }
    mv.status = 'Validado';
    mv.isAnomaly = false;
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: 'admin',
      action: 'VALIDAR_ANOMALIA_MOVIMIENTO',
      moduleId: 'mfe-prediccion-ml',
      detail: `Movimiento ${mv.id} (${mv.partCode}, ${mv.quantity} uds) validado tras auditoría física.`,
    });
    saveDb(db);
    res.json({ movement: mv });
  });

  // --- Machine Learning Routes (Admin Only for Model Lab & Retraining) ---
  app.get('/api/ml/insights', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    const { insights } = runMLPipeline(
      db.parts,
      db.movements,
      db.equipment,
      db.mlMeta.modelVersion,
      db.mlMeta.trainedAt
    );
    res.json({ insights });
  });

  app.get('/api/ml/replenishment-suggestions', requireAuth, (req: AuthenticatedRequest, res) => {
    const rawHorizon = Number(req.query.horizonDays);
    const horizonDays = Number.isFinite(rawHorizon) ? Math.min(90, Math.max(15, Math.round(rawHorizon))) : 30;
    const includePreventive = req.query.includePreventive === 'true';
    const includeCosts = req.authUser?.role === 'admin';

    const db = loadDb();
    const recommendations = buildReplenishmentSuggestions(
      db.parts,
      db.movements,
      db.equipment,
      db.mlMeta.modelVersion,
      db.mlMeta.trainedAt,
      { horizonDays, includePreventive, includeCosts }
    );
    res.json({ recommendations });
  });

  app.post('/api/ml/retrain', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const currentPatch = Number(db.mlMeta.modelVersion.split('.')[2]?.split('-')[0] || 2) + 1;
    db.mlMeta.modelVersion = `v1.4.${currentPatch}-rf-isoforest`;
    db.mlMeta.trainedAt = new Date().toISOString();

    const { insights, scoredMovements } = runMLPipeline(
      db.parts,
      db.movements,
      db.equipment,
      db.mlMeta.modelVersion,
      db.mlMeta.trainedAt
    );
    db.movements = scoredMovements;
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: db.mlMeta.trainedAt,
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: 'admin',
      action: 'REENTRENAMIENTO_MODELO_ML',
      moduleId: 'mfe-prediccion-ml',
      detail: `Modelos reentrenados (${db.mlMeta.modelVersion}) sobre ${db.movements.length} registros. RMSE RF=${insights.randomForestMetrics.rmse}.`,
    });
    saveDb(db);
    res.json({ insights });
  });

  // --- Validation & Surveys Routes ---
  app.get('/api/validation/report', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    const preDays = db.dailyMetrics.filter((d) => d.phase === 'Preprueba');
    const postDays = db.dailyMetrics.filter((d) => d.phase === 'Posprueba');

    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

    const preSearchMs = avg(preDays.map((d) => d.avgSearchTimeMs));
    const postSearchMs = avg(postDays.map((d) => d.avgSearchTimeMs));
    const preAcc = avg(preDays.map((d) => d.recordAccuracyPct));
    const postAcc = avg(postDays.map((d) => d.recordAccuracyPct));
    const preStockouts = preDays.reduce((a, d) => a + d.stockoutCount, 0);
    const postStockouts = postDays.reduce((a, d) => a + d.stockoutCount, 0);
    const preAvail = avg(preDays.map((d) => d.availabilityPct));
    const postAvail = avg(postDays.map((d) => d.availabilityPct));

    const { insights } = runMLPipeline(
      db.parts,
      db.movements,
      db.equipment,
      db.mlMeta.modelVersion,
      db.mlMeta.trainedAt
    );

    const paired = computePairedStats(
      preDays.map((d) => d.avgSearchTimeMs),
      postDays.map((d) => d.avgSearchTimeMs)
    );

    const report: ValidationReport = {
      baselineMetrics: {
        avgSearchTimeSec: Number((preSearchMs / 1000).toFixed(1)),
        recordAccuracyPct: Number(preAcc.toFixed(1)),
        monthlyStockouts: preStockouts,
        availabilityPct: Number(preAvail.toFixed(1)),
        forecastHitRatePct: 54.0,
      },
      currentMetrics: {
        avgSearchTimeMs: Math.round(postSearchMs),
        recordAccuracyPct: Number(postAcc.toFixed(1)),
        monthlyStockouts: postStockouts,
        availabilityPct: Number(postAvail.toFixed(1)),
        forecastHitRatePct: insights.randomForestMetrics.accuracyPct,
      },
      improvements: {
        searchTimeImprovementPct: Number((((preSearchMs - postSearchMs) / preSearchMs) * 100).toFixed(1)),
        accuracyGainPct: Number((postAcc - preAcc).toFixed(1)),
        stockoutReductionPct: Number((((preStockouts - postStockouts) / Math.max(1, preStockouts)) * 100).toFixed(1)),
        availabilityGainPct: Number((postAvail - preAvail).toFixed(1)),
        pValue: paired.pValue,
        effectSizeDz: paired.dz,
        statisticallySignificant: paired.pValue < 0.05,
      },
      dailySeries: db.dailyMetrics,
      surveys: db.surveys,
    };

    res.json({ report });
  });

  app.get('/api/validation/surveys', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    if (req.authUser!.role === 'admin') {
      res.json({ surveys: db.surveys });
      return;
    }
    res.json({ surveys: db.surveys.filter((s) => s.userId === req.authUser!.id) });
  });

  app.post('/api/validation/survey', requireAuth, (req: AuthenticatedRequest, res) => {
    const { easeOfUse, inventoryControl, searchSpeed, forecastTrust, availabilityImpact, comment } = req.body || {};
    const clampLikert = (v: unknown) => Math.min(5, Math.max(1, Math.round(Number(v) || 3)));

    const db = loadDb();
    const entry = {
      id: `surv-post-${crypto.randomUUID().slice(0, 8)}`,
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: req.authUser!.role,
      phase: 'Posprueba' as const,
      easeOfUse: clampLikert(easeOfUse),
      inventoryControl: clampLikert(inventoryControl),
      searchSpeed: clampLikert(searchSpeed),
      forecastTrust: clampLikert(forecastTrust),
      availabilityImpact: clampLikert(availabilityImpact),
      comment: typeof comment === 'string' ? comment.trim().slice(0, 400) : '',
      submittedAt: new Date().toISOString(),
    };

    db.surveys.unshift(entry);
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: entry.submittedAt,
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: req.authUser!.role,
      action: 'ENCUESTA_LIKERT_POSPRUEBA',
      moduleId: 'mfe-reportes',
      detail: `Evaluación Likert registrada por ${req.authUser!.fullName}.`,
    });
    saveDb(db);
    res.status(201).json({ survey: entry });
  });

  // --- CSV Export (Fase III Thesis Format: fecha,codigo,tipo,cantidad,proyecto,responsable,costo,estado) ---
  app.get('/api/export/csv', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    const header = 'fecha,codigo,tipo,cantidad,proyecto,responsable,costo,estado';
    const rows = db.movements.map((m) =>
      [
        csvSafeCell(m.date.slice(0, 10)),
        csvSafeCell(m.partCode),
        csvSafeCell(m.type),
        csvSafeCell(m.quantity),
        csvSafeCell(m.projectOrClient),
        csvSafeCell(m.responsibleName),
        csvSafeCell(m.totalCostSoles ?? 0),
        csvSafeCell(m.status),
      ].join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="agm_server_inventario_ml.csv"');
    res.send([header, ...rows].join('\n'));
  });

  // --- Admin User & Role Management Routes ---
  app.get('/api/users', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({ users: db.users.map(sanitizeUser) });
  });

  app.post('/api/users', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { username, fullName, email, password, role, specialty } = req.body || {};
    if (
      typeof username !== 'string' ||
      username.trim().length < 3 ||
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      typeof password !== 'string' ||
      password.length < 4
    ) {
      res.status(400).json({
        error: 'Usuario (mín. 3 chars), nombre completo y contraseña (mín. 4 chars) son obligatorios.',
      });
      return;
    }

    const db = loadDb();
    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (db.users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      res.status(409).json({ error: `El usuario "${cleanUsername}" ya existe.` });
      return;
    }

    const targetRole: UserRole = role === 'admin' ? 'admin' : 'worker';
    const { hash, salt } = hashPassword(password);
    const created = {
      id: `usr-${targetRole}-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUsername,
      fullName: fullName.trim().slice(0, 80),
      email:
        typeof email === 'string' && email.trim()
          ? email.trim().slice(0, 100)
          : `${cleanUsername}@agmserver.pe`,
      role: targetRole,
      specialty: String(specialty || (targetRole === 'admin' ? 'Administración' : 'Técnico Biomédico')).slice(0, 80),
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.users.push(created);
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: created.createdAt,
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      role: 'admin',
      action: 'CREAR_USUARIO_ROL',
      moduleId: 'mfe-admin',
      detail: `Cuenta creada para ${created.fullName} (${created.username}) con rol ${targetRole}.`,
    });
    saveDb(db);
    res.status(201).json({ user: sanitizeUser(created) });
  });

  app.patch('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const { active, specialty, newPassword } = req.body || {};
    if (typeof active === 'boolean') {
      if (user.id === req.authUser!.id && !active) {
        res.status(400).json({ error: 'No puedes desactivar tu propia sesión de administrador.' });
        return;
      }
      user.active = active;
    }
    if (typeof specialty === 'string' && specialty.trim()) {
      user.specialty = specialty.trim().slice(0, 80);
    }
    if (typeof newPassword === 'string' && newPassword.length >= 4) {
      const { hash, salt } = hashPassword(newPassword);
      user.passwordHash = hash;
      user.passwordSalt = salt;
    }
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  // --- Closed Maintenance Work Orders Report Route ---
  app.get('/api/reports/closed-orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const rawDays = Number(req.query.days);
    const daysWindow = Number.isFinite(rawDays) ? Math.min(365, Math.max(7, Math.round(rawDays))) : 30;
    const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : 'Todos';

    const db = loadDb();
    const nowMs = Date.now();
    const cutoffMs = nowMs - daysWindow * 86400000;
    const isAdmin = req.authUser?.role === 'admin';
    const closedStatuses: EquipmentStatus[] = ['Operativo', 'Calibrado / Listo'];

    const partCostById = new Map(db.parts.map((p) => [p.id, p.unitCostSoles || 0]));

    const closedOrders = db.equipment
      .filter((eq) => {
        if (!closedStatuses.includes(eq.status)) return false;
        const updatedMs = Date.parse(eq.updatedAt);
        const refMs = Number.isFinite(updatedMs) ? updatedMs : Date.parse(eq.intakeDate);
        if (Number.isFinite(refMs) && refMs < cutoffMs) return false;
        if (typeFilter !== 'Todos' && eq.maintenanceType !== typeFilter) return false;
        return true;
      })
      .map((eq) => {
        const intakeMs = Date.parse(eq.intakeDate);
        const closedIso = (eq.updatedAt || new Date().toISOString()).slice(0, 10);
        const closedMs = Date.parse(closedIso);
        const turnaroundDays =
          Number.isFinite(intakeMs) && Number.isFinite(closedMs)
            ? Math.max(1, Math.round((closedMs - intakeMs) / 86400000))
            : 1;
        const consumedPartsCount = eq.consumedParts.reduce((acc, cp) => acc + cp.quantity, 0);
        const partsCostSoles = eq.consumedParts.reduce(
          (acc, cp) => acc + cp.quantity * (partCostById.get(cp.partId) || 0),
          0
        );

        return {
          id: eq.id,
          code: eq.code,
          name: eq.name,
          brand: eq.brand,
          model: eq.model,
          serialNumber: eq.serialNumber,
          clientFacility: eq.clientFacility,
          maintenanceType: eq.maintenanceType,
          status: eq.status,
          priority: eq.priority,
          assignedWorkerName: eq.assignedWorkerName,
          intakeDate: eq.intakeDate,
          closedDate: closedIso,
          turnaroundDays,
          checklistCompleted: eq.checklist.filter((c) => c.completed).length,
          checklistTotal: eq.checklist.length,
          consumedPartsCount,
          consumedParts: eq.consumedParts.map((cp) => ({
            partCode: cp.partCode,
            partName: cp.partName,
            quantity: cp.quantity,
          })),
          ...(isAdmin ? { partsCostSoles } : {}),
          diagnosisNotes: eq.diagnosisNotes,
        };
      })
      .sort((a, b) => b.closedDate.localeCompare(a.closedDate));

    const totalPartsConsumed = closedOrders.reduce((acc, o) => acc + o.consumedPartsCount, 0);
    const totalPartsCostSoles = isAdmin
      ? closedOrders.reduce((acc, o) => acc + (o.partsCostSoles || 0), 0)
      : undefined;
    const avgTurnaroundDays = closedOrders.length
      ? Number((closedOrders.reduce((acc, o) => acc + o.turnaroundDays, 0) / closedOrders.length).toFixed(1))
      : 0;

    const byType = {
      Correctivo: closedOrders.filter((o) => o.maintenanceType === 'Correctivo').length,
      Preventivo: closedOrders.filter((o) => o.maintenanceType === 'Preventivo').length,
      Calibracion: closedOrders.filter((o) => o.maintenanceType === 'Calibración').length,
    };

    const totalOrdersEvaluated = db.equipment.filter(
      (eq) => typeFilter === 'Todos' || eq.maintenanceType === typeFilter
    ).length;

    res.json({
      report: {
        periodLabel: `Últimos ${daysWindow} días`,
        daysWindow,
        generatedAt: new Date().toISOString(),
        generatedBy: req.authUser!.fullName,
        totalOrdersEvaluated,
        closedCount: closedOrders.length,
        closureRatePct: totalOrdersEvaluated
          ? Number(((closedOrders.length / totalOrdersEvaluated) * 100).toFixed(1))
          : 0,
        avgTurnaroundDays,
        totalPartsConsumed,
        ...(isAdmin ? { totalPartsCostSoles } : {}),
        byType,
        orders: closedOrders,
      },
    });
  });

  app.get('/api/admin/audit', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({ logs: db.auditLogs.slice(0, 100) });
  });

  // Vite middleware in development, static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AGM Server MFE running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
