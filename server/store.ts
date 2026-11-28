import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLogEntry,
  AuthUser,
  InterventionHistoryEntry,
  InventoryMovement,
  LikertSurveyResponse,
  MedicalEquipment,
  OperationalMetricDay,
  SparePart,
  UserRole,
} from '../src/types/agm.ts';

export interface StoredUserRecord extends AuthUser {
  passwordHash: string;
  passwordSalt: string;
}

export interface DatabaseState {
  users: StoredUserRecord[];
  parts: SparePart[];
  equipment: MedicalEquipment[];
  movements: InventoryMovement[];
  surveys: LikertSurveyResponse[];
  dailyMetrics: OperationalMetricDay[];
  auditLogs: AuditLogEntry[];
  mlMeta: {
    modelVersion: string;
    trainedAt: string;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'agm_database.json');

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function buildSeedParts(): SparePart[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'part-01',
      code: 'REP-SPO2-01',
      name: 'Sensor SpO2 Adulto Nellcor OxiMax 9 Pines',
      category: 'Sensores',
      compatibleEquipment: 'Monitor Multiparámetro Mindray / Oxímetro',
      location: 'Estante A-01 · Caja 03',
      stock: 6,
      minStock: 8,
      unitCostSoles: 145,
      supplier: 'BiomedImport Lima S.A.C.',
      leadTimeDays: 5,
      lastUpdated: now,
    },
    {
      id: 'part-02',
      code: 'REP-BAT-04',
      name: 'Batería Li-Ion 11.1V 4400mAh Grado Médico',
      category: 'Energía',
      compatibleEquipment: 'Monitor Multiparámetro / Electrocardiógrafo',
      location: 'Estante B-02 · Nivel 1',
      stock: 4,
      minStock: 6,
      unitCostSoles: 260,
      supplier: 'TecnoSalud Perú E.I.R.L.',
      leadTimeDays: 7,
      lastUpdated: now,
    },
    {
      id: 'part-03',
      code: 'REP-VAL-07',
      name: 'Válvula Espiratoria Autoclavable Dräger',
      category: 'Neumática',
      compatibleEquipment: 'Ventilador Mecánico Dräger Evita',
      location: 'Estante C-01 · Gaveta 02',
      stock: 2,
      minStock: 4,
      unitCostSoles: 680,
      supplier: 'MedTech Andina S.A.',
      leadTimeDays: 10,
      lastUpdated: now,
    },
    {
      id: 'part-04',
      code: 'REP-BRA-02',
      name: 'Brazalete PNI Adulto Doble Manguera TPU',
      category: 'Cables y Accesorios',
      compatibleEquipment: 'Monitor Multiparámetro Mindray iPM12',
      location: 'Estante A-03 · Caja 01',
      stock: 14,
      minStock: 6,
      unitCostSoles: 85,
      supplier: 'BiomedImport Lima S.A.C.',
      leadTimeDays: 4,
      lastUpdated: now,
    },
    {
      id: 'part-05',
      code: 'REP-ECG-03',
      name: 'Cable Troncal ECG 5 Derivaciones Snap AHA',
      category: 'Cables y Accesorios',
      compatibleEquipment: 'Electrocardiógrafo GE / Monitor Multiparámetro',
      location: 'Estante A-02 · Caja 05',
      stock: 9,
      minStock: 5,
      unitCostSoles: 190,
      supplier: 'MedEquip Perú S.A.C.',
      leadTimeDays: 5,
      lastUpdated: now,
    },
    {
      id: 'part-06',
      code: 'REP-O2C-09',
      name: 'Celda Galvánica Sensor de Oxígeno O2',
      category: 'Sensores',
      compatibleEquipment: 'Ventilador Mecánico / Concentrador O2',
      location: 'Estante C-02 · Gaveta 04',
      stock: 3,
      minStock: 5,
      unitCostSoles: 340,
      supplier: 'MedTech Andina S.A.',
      leadTimeDays: 8,
      lastUpdated: now,
    },
    {
      id: 'part-07',
      code: 'REP-FUS-12',
      name: 'Fusible Cerámico Médico 250V 3.15A Lento',
      category: 'Electrónica',
      compatibleEquipment: 'Electrobisturí Valleylab / Bomba Infusión',
      location: 'Estante D-01 · Gaveta 12',
      stock: 32,
      minStock: 12,
      unitCostSoles: 14,
      supplier: 'Electrónica Médica Sur S.A.C.',
      leadTimeDays: 2,
      lastUpdated: now,
    },
    {
      id: 'part-08',
      code: 'REP-FIL-15',
      name: 'Filtro Bacteriano/Viral HEPA Alta Eficiencia',
      category: 'Consumibles',
      compatibleEquipment: 'Ventilador Mecánico / Concentrador Philips',
      location: 'Estante E-01 · Nivel 2',
      stock: 18,
      minStock: 10,
      unitCostSoles: 38,
      supplier: 'BiomedImport Lima S.A.C.',
      leadTimeDays: 3,
      lastUpdated: now,
    },
    {
      id: 'part-09',
      code: 'REP-PSU-18',
      name: 'Módulo Fuente de Poder 24V 5A Aislamiento Médico',
      category: 'Electrónica',
      compatibleEquipment: 'Bomba de Infusión B. Braun / Desfibrilador',
      location: 'Estante D-03 · Caja 02',
      stock: 1,
      minStock: 3,
      unitCostSoles: 520,
      supplier: 'TecnoSalud Perú E.I.R.L.',
      leadTimeDays: 9,
      lastUpdated: now,
    },
    {
      id: 'part-10',
      code: 'REP-FLW-21',
      name: 'Sensor de Flujo Proximal Neonatal/Pediátrico',
      category: 'Sensores',
      compatibleEquipment: 'Ventilador Mecánico Dräger Evita',
      location: 'Estante C-01 · Gaveta 06',
      stock: 5,
      minStock: 4,
      unitCostSoles: 410,
      supplier: 'MedTech Andina S.A.',
      leadTimeDays: 7,
      lastUpdated: now,
    },
  ];
}

function buildSeedEquipment(): MedicalEquipment[] {
  const now = new Date();
  const isoDay = (offsetDays: number) =>
    new Date(now.getTime() + offsetDays * 86400000).toISOString().slice(0, 10);
  const isoTimestamp = (offsetDays: number, hour = 10) => {
    const d = new Date(now.getTime() + offsetDays * 86400000);
    d.setUTCHours(hour, 15, 0, 0);
    return d.toISOString();
  };

  return [
    {
      id: 'eq-01',
      code: 'EQ-AGM-204',
      name: 'Monitor Multiparámetro Mindray iPM12',
      brand: 'Mindray',
      model: 'iPM12',
      serialNumber: 'MR-2023-88412',
      clientFacility: 'Clínica Ricardo Palma · San Isidro',
      maintenanceType: 'Correctivo',
      status: 'En Reparación',
      priority: 'Alta',
      assignedWorkerId: null,
      assignedWorkerName: 'Por asignar / Taller Lima',
      intakeDate: isoDay(-4),
      estimatedDelivery: isoDay(2),
      diagnosisNotes: 'Falla intermitente en lectura de SpO2 y caída rápida de carga en batería interna.',
      checklist: [
        { id: 'c1', label: 'Inspección visual y limpieza de placa principal', completed: true },
        { id: 'c2', label: 'Prueba de impedancia y fuga eléctrica IEC 60601', completed: true },
        { id: 'c3', label: 'Reemplazo de sensor SpO2 / batería Li-Ion', completed: false },
        { id: 'c4', label: 'Calibración con simulador de paciente Fluke', completed: false },
      ],
      consumedParts: [
        {
          partId: 'part-01',
          partCode: 'REP-SPO2-01',
          partName: 'Sensor SpO2 Adulto Nellcor OxiMax 9 Pines',
          quantity: 1,
          date: isoDay(-2),
        },
      ],
      interventionHistory: [
        {
          id: 'hist-eq01-05',
          date: isoTimestamp(-2, 16),
          orderCode: 'EQ-AGM-204',
          category: 'Repuesto',
          title: 'Sustitución de sensor SpO2 adulto y prueba de placa',
          description:
            'Se instaló nuevo sensor Nellcor OxiMax de 9 pines y se ejecutó prueba de impedancia y fuga eléctrica IEC 60601 dentro de tolerancia.',
          technicianName: 'Carlos Mendoza Quispe',
          statusAfter: 'En Reparación',
          partsUsed: [
            {
              partCode: 'REP-SPO2-01',
              partName: 'Sensor SpO2 Adulto Nellcor OxiMax 9 Pines',
              quantity: 1,
            },
          ],
          measurementsSummary: 'Corriente de fuga: 18 µA · Precisión SpO2: ±1% en simulador',
        },
        {
          id: 'hist-eq01-04',
          date: isoTimestamp(-4, 10),
          orderCode: 'EQ-AGM-204',
          category: 'Ingreso',
          title: 'Ingreso a taller por lectura intermitente de SpO2',
          description:
            'Recepción desde UCI Clínica Ricardo Palma. Se verifica autonomía de batería menor a 18 minutos y conector SpO2 con falso contacto.',
          technicianName: 'Carlos Mendoza Quispe',
          statusAfter: 'En Diagnóstico',
        },
        {
          id: 'hist-eq01-03',
          date: isoTimestamp(-112, 14),
          orderCode: 'EQ-AGM-148',
          category: 'Calibración',
          title: 'Calibración metrológica multiparámetro semestral',
          description:
            'Verificación anual de módulos ECG, PNI, SpO2 y temperatura con analizador Fluke ProSim 8. Emisión de certificado de operatividad.',
          technicianName: 'Lucía Paredes Salazar',
          statusAfter: 'Calibrado / Listo',
          measurementsSummary: 'PNI 120/80 mmHg (±1.5 mmHg) · ECG 60 BPM exacto',
        },
        {
          id: 'hist-eq01-02',
          date: isoTimestamp(-210, 11),
          orderCode: 'EQ-AGM-102',
          category: 'Preventivo',
          title: 'Mantenimiento preventivo y cambio de brazalete PNI',
          description:
            'Limpieza interna de turbina PNI, inspección de placa fuente y reemplazo preventivo de brazalete adulto doble manguera.',
          technicianName: 'Carlos Mendoza Quispe',
          statusAfter: 'Operativo',
          partsUsed: [
            {
              partCode: 'REP-BRA-02',
              partName: 'Brazalete PNI Adulto Doble Manguera TPU',
              quantity: 1,
            },
          ],
          measurementsSummary: 'Prueba estanqueidad PNI: caída < 2 mmHg/min',
        },
        {
          id: 'hist-eq01-01',
          date: isoTimestamp(-365, 9),
          orderCode: 'EQ-AGM-041',
          category: 'Correctivo',
          title: 'Reemplazo de cable troncal ECG por interferencia en V2',
          description:
            'Corrección de ruido basal en canal ECG mediante sustitución de cable troncal de 5 derivaciones y limpieza de conectores.',
          technicianName: 'Lucía Paredes Salazar',
          statusAfter: 'Operativo',
          partsUsed: [
            {
              partCode: 'REP-ECG-03',
              partName: 'Cable Troncal ECG 5 Derivaciones Snap AHA',
              quantity: 1,
            },
          ],
        },
      ],
      updatedAt: now.toISOString(),
    },
    {
      id: 'eq-02',
      code: 'EQ-AGM-205',
      name: 'Ventilador Mecánico Dräger Evita V300',
      brand: 'Dräger',
      model: 'Evita V300',
      serialNumber: 'DRG-V3-55201',
      clientFacility: 'Hospital Nacional Edgardo Rebagliati',
      maintenanceType: 'Correctivo',
      status: 'Esperando Repuesto',
      priority: 'Alta',
      assignedWorkerId: null,
      assignedWorkerName: 'Área Neumática UCI',
      intakeDate: isoDay(-6),
      estimatedDelivery: isoDay(4),
      diagnosisNotes: 'Alarma de fuga en bloque espiratorio y desviación >12% en lectura de FiO2.',
      checklist: [
        { id: 'c1', label: 'Desmontaje y esterilización de bloque neumático', completed: true },
        { id: 'c2', label: 'Verificación de celda galvánica O2', completed: true },
        { id: 'c3', label: 'Instalación de válvula espiratoria nueva', completed: false },
        { id: 'c4', label: 'Test de estanqueidad y volumen tidal 24h', completed: false },
      ],
      consumedParts: [],
      interventionHistory: [
        {
          id: 'hist-eq02-04',
          date: isoTimestamp(-5, 15),
          orderCode: 'EQ-AGM-205',
          category: 'Diagnóstico',
          title: 'Desmontaje de bloque espiratorio y diagnóstico de membrana',
          description:
            'Se esterilizó el módulo neumático y se verificó desgaste en sello de válvula espiratoria. En espera de reemplazo desde almacén.',
          technicianName: 'Área Neumática UCI',
          statusAfter: 'Esperando Repuesto',
          measurementsSummary: 'Desviación FiO2 detectada: +13.4% · Fuga circuito: 240 mL/min',
        },
        {
          id: 'hist-eq02-03',
          date: isoTimestamp(-6, 9),
          orderCode: 'EQ-AGM-205',
          category: 'Ingreso',
          title: 'Ingreso urgente por alarma de fuga en UCI Adultos',
          description:
            'Equipo retirado de cama 14 UCI por imposibilidad de completar autotest pre-uso en bloque espiratorio.',
          technicianName: 'Área Neumática UCI',
          statusAfter: 'En Diagnóstico',
        },
        {
          id: 'hist-eq02-02',
          date: isoTimestamp(-145, 13),
          orderCode: 'EQ-AGM-121',
          category: 'Preventivo',
          title: 'Mantenimiento preventivo 3000h y cambio de celda O2',
          description:
            'Reemplazo programado de celda galvánica de oxígeno, filtro HEPA y sensor de flujo proximal con test de estanqueidad de 24 horas.',
          technicianName: 'Javier Huamán Torres',
          statusAfter: 'Operativo',
          partsUsed: [
            {
              partCode: 'REP-O2C-09',
              partName: 'Celda Galvánica Sensor de Oxígeno O2',
              quantity: 1,
            },
            {
              partCode: 'REP-FIL-15',
              partName: 'Filtro Bacteriano/Viral HEPA Alta Eficiencia',
              quantity: 2,
            },
          ],
          measurementsSummary: 'Volumen tidal 500 mL (±2.1%) · FiO2 21%–100% lineal',
        },
        {
          id: 'hist-eq02-01',
          date: isoTimestamp(-320, 10),
          orderCode: 'EQ-AGM-059',
          category: 'Calibración',
          title: 'Calibración anual de flujo proximal y PEEP',
          description:
            'Calibración completa con analizador de gases y flujo Fluke VT650 según manual de servicio Dräger.',
          technicianName: 'Javier Huamán Torres',
          statusAfter: 'Calibrado / Listo',
          partsUsed: [
            {
              partCode: 'REP-FLW-21',
              partName: 'Sensor de Flujo Proximal Neonatal/Pediátrico',
              quantity: 1,
            },
          ],
          measurementsSummary: 'PEEP 10 cmH2O (±0.3) · Presión pico verificada',
        },
      ],
      updatedAt: now.toISOString(),
    },
    {
      id: 'eq-03',
      code: 'EQ-AGM-206',
      name: 'Bomba de Infusión B. Braun Infusomat Space',
      brand: 'B. Braun',
      model: 'Infusomat Space',
      serialNumber: 'BBR-99104-PE',
      clientFacility: 'Clínica Internacional · Sede Lima',
      maintenanceType: 'Preventivo',
      status: 'En Diagnóstico',
      priority: 'Media',
      assignedWorkerId: null,
      assignedWorkerName: 'Taller Electrónica',
      intakeDate: isoDay(-2),
      estimatedDelivery: isoDay(3),
      diagnosisNotes: 'Mantenimiento preventivo semestral, revisión de fuente AC/DC 24V y sensor de oclusión.',
      checklist: [
        { id: 'c1', label: 'Verificación de fuente de alimentación 24V', completed: true },
        { id: 'c2', label: 'Prueba de presión de oclusión y flujo volumétrico', completed: false },
        { id: 'c3', label: 'Certificado de calibración y etiqueta metrológica', completed: false },
      ],
      consumedParts: [],
      interventionHistory: [
        {
          id: 'hist-eq03-03',
          date: isoTimestamp(-2, 11),
          orderCode: 'EQ-AGM-206',
          category: 'Ingreso',
          title: 'Recepción para mantenimiento preventivo semestral',
          description:
            'Ingreso programado desde Hospitalización Piso 5. Se completó verificación inicial de fuente AC/DC 24V sin fluctuaciones.',
          technicianName: 'Taller Electrónica',
          statusAfter: 'En Diagnóstico',
          measurementsSummary: 'Salida DC 24.02V estable · Sin rizado apreciable',
        },
        {
          id: 'hist-eq03-02',
          date: isoTimestamp(-184, 15),
          orderCode: 'EQ-AGM-094',
          category: 'Calibración',
          title: 'Calibración volumétrica 25 mL/h y 100 mL/h',
          description:
            'Prueba gravimétrica de precisión de flujo y verificación de alarma de aire en línea y oclusión distal.',
          technicianName: 'Carlos Mendoza Quispe',
          statusAfter: 'Calibrado / Listo',
          measurementsSummary: 'Error volumétrico: +0.8% a 100 mL/h · Oclusión 0.8 bar',
        },
        {
          id: 'hist-eq03-01',
          date: isoTimestamp(-360, 12),
          orderCode: 'EQ-AGM-028',
          category: 'Correctivo',
          title: 'Cambio de fusible cerámico en etapa de entrada',
          description:
            'Reemplazo de fusible por sobretensión en sala de recuperación y limpieza de mecanismo peristáltico.',
          technicianName: 'Taller Electrónica',
          statusAfter: 'Operativo',
          partsUsed: [
            {
              partCode: 'REP-FUS-12',
              partName: 'Fusible Cerámico Médico 250V 3.15A Lento',
              quantity: 1,
            },
          ],
        },
      ],
      updatedAt: now.toISOString(),
    },
    {
      id: 'eq-04',
      code: 'EQ-AGM-207',
      name: 'Electrobisturí Valleylab FT10',
      brand: 'Medtronic Valleylab',
      model: 'FT10',
      serialNumber: 'VYL-FT10-3321',
      clientFacility: 'Clínica San Felipe · Jesús María',
      maintenanceType: 'Calibración',
      status: 'Calibrado / Listo',
      priority: 'Media',
      assignedWorkerId: null,
      assignedWorkerName: 'Taller Alta Frecuencia',
      intakeDate: isoDay(-5),
      estimatedDelivery: isoDay(0),
      diagnosisNotes: 'Reemplazo preventivo de fusibles cerámicos y verificación de potencia monopolar/bipolar.',
      checklist: [
        { id: 'c1', label: 'Revisión de etapa de potencia RF', completed: true },
        { id: 'c2', label: 'Cambio de fusibles 250V 3.15A', completed: true },
        { id: 'c3', label: 'Medición con analizador electroquirúrgico', completed: true },
      ],
      consumedParts: [
        {
          partId: 'part-07',
          partCode: 'REP-FUS-12',
          partName: 'Fusible Cerámico Médico 250V 3.15A Lento',
          quantity: 2,
          date: isoDay(-3),
        },
      ],
      interventionHistory: [
        {
          id: 'hist-eq04-04',
          date: isoTimestamp(-1, 17),
          orderCode: 'EQ-AGM-207',
          category: 'Calibración',
          title: 'Certificación RF con analizador electroquirúrgico',
          description:
            'Todas las curvas de potencia monopolar (Corte 300W / Coag 120W) y bipolar (70W) cumplen tolerancia ±5% y retorno REM verificado.',
          technicianName: 'Taller Alta Frecuencia',
          statusAfter: 'Calibrado / Listo',
          measurementsSummary: 'Corte 300W → 298W medido · REM impedancia 5–135 Ω OK',
        },
        {
          id: 'hist-eq04-03',
          date: isoTimestamp(-3, 11),
          orderCode: 'EQ-AGM-207',
          category: 'Repuesto',
          title: 'Reemplazo preventivo de fusibles cerámicos 250V 3.15A',
          description:
            'Sustitución del par de fusibles principales en módulo de alimentación RF e inspección térmica de disipadores.',
          technicianName: 'Taller Alta Frecuencia',
          statusAfter: 'En Reparación',
          partsUsed: [
            {
              partCode: 'REP-FUS-12',
              partName: 'Fusible Cerámico Médico 250V 3.15A Lento',
              quantity: 2,
            },
          ],
        },
        {
          id: 'hist-eq04-02',
          date: isoTimestamp(-5, 9),
          orderCode: 'EQ-AGM-207',
          category: 'Ingreso',
          title: 'Ingreso desde Centro Quirúrgico Sala 3',
          description: 'Programación de calibración anual obligatoria pre-auditoría SUSALUD.',
          technicianName: 'Taller Alta Frecuencia',
          statusAfter: 'En Diagnóstico',
        },
        {
          id: 'hist-eq04-01',
          date: isoTimestamp(-250, 14),
          orderCode: 'EQ-AGM-076',
          category: 'Preventivo',
          title: 'Inspección de placa de retorno y pedalera inalámbrica',
          description:
            'Limpieza dieléctrica interna, verificación de contactos de pedal doble y prueba de aislamiento de alta frecuencia.',
          technicianName: 'Lucía Paredes Salazar',
          statusAfter: 'Operativo',
        },
      ],
      updatedAt: now.toISOString(),
    },
    {
      id: 'eq-05',
      code: 'EQ-AGM-208',
      name: 'Desfibrilador Bifásico Zoll R Series',
      brand: 'Zoll Medical',
      model: 'R Series',
      serialNumber: 'ZLL-RS-7409',
      clientFacility: 'Hospital Nacional Dos de Mayo',
      maintenanceType: 'Preventivo',
      status: 'Operativo',
      priority: 'Baja',
      assignedWorkerId: null,
      assignedWorkerName: 'Taller Emergencia',
      intakeDate: isoDay(-8),
      estimatedDelivery: isoDay(-1),
      diagnosisNotes: 'Descargas de prueba 200J nominales verificadas, batería en 96% de capacidad.',
      checklist: [
        { id: 'c1', label: 'Prueba de energía entregada 50J / 150J / 200J', completed: true },
        { id: 'c2', label: 'Inspección de palas y cable ECG 5 derivaciones', completed: true },
        { id: 'c3', label: 'Emisión de protocolo técnico de operatividad', completed: true },
      ],
      consumedParts: [],
      interventionHistory: [
        {
          id: 'hist-eq05-04',
          date: isoTimestamp(-1, 16),
          orderCode: 'EQ-AGM-208',
          category: 'Cierre',
          title: 'Protocolo técnico de operatividad emitido y alta de taller',
          description:
            'Descargas de prueba sobre carga 50 Ω verificadas en 50J, 150J y 200J. Equipo aprobado para retorno a Shock Trauma.',
          technicianName: 'Taller Emergencia',
          statusAfter: 'Operativo',
          measurementsSummary: '200J → 199.2J entregado · Tiempo de carga 4.1 s',
        },
        {
          id: 'hist-eq05-03',
          date: isoTimestamp(-8, 10),
          orderCode: 'EQ-AGM-208',
          category: 'Ingreso',
          title: 'Ingreso para mantenimiento preventivo trimestral',
          description: 'Revisión de palas externas, cardioversión sincronizada y estado de batería SurePower.',
          technicianName: 'Taller Emergencia',
          statusAfter: 'En Diagnóstico',
        },
        {
          id: 'hist-eq05-02',
          date: isoTimestamp(-130, 11),
          orderCode: 'EQ-AGM-135',
          category: 'Correctivo',
          title: 'Reemplazo de módulo fuente 24V y cable ECG',
          description:
            'Falla de carga en dock AC corregida mediante reemplazo del módulo fuente aislado 24V 5A y cable troncal de monitoreo.',
          technicianName: 'Javier Huamán Torres',
          statusAfter: 'Operativo',
          partsUsed: [
            {
              partCode: 'REP-PSU-18',
              partName: 'Módulo Fuente de Poder 24V 5A Aislamiento Médico',
              quantity: 1,
            },
            {
              partCode: 'REP-ECG-03',
              partName: 'Cable Troncal ECG 5 Derivaciones Snap AHA',
              quantity: 1,
            },
          ],
        },
        {
          id: 'hist-eq05-01',
          date: isoTimestamp(-290, 9),
          orderCode: 'EQ-AGM-063',
          category: 'Calibración',
          title: 'Calibración de marcapasos externo y onda bifásica',
          description: 'Verificación de pulsos de marcapasos 30–180 ppm y energía máxima bifásica.',
          technicianName: 'Lucía Paredes Salazar',
          statusAfter: 'Calibrado / Listo',
          measurementsSummary: 'Error marcapasos < 1% · Sincronismo onda R: 22 ms',
        },
      ],
      updatedAt: now.toISOString(),
    },
    {
      id: 'eq-06',
      code: 'EQ-AGM-209',
      name: 'Electrocardiógrafo GE MAC 2000',
      brand: 'GE Healthcare',
      model: 'MAC 2000',
      serialNumber: 'GEM-2K-1187',
      clientFacility: 'Instituto Nacional de Salud del Niño',
      maintenanceType: 'Correctivo',
      status: 'En Reparación',
      priority: 'Media',
      assignedWorkerId: null,
      assignedWorkerName: 'Taller Diagnóstico',
      intakeDate: isoDay(-3),
      estimatedDelivery: isoDay(2),
      diagnosisNotes: 'Ruido basal en derivación V3 por cable troncal fisurado.',
      checklist: [
        { id: 'c1', label: 'Prueba de adquisición 12 derivaciones', completed: true },
        { id: 'c2', label: 'Sustitución de cable troncal ECG', completed: false },
        { id: 'c3', label: 'Limpieza de cabezal térmico impresora', completed: false },
      ],
      consumedParts: [],
      interventionHistory: [
        {
          id: 'hist-eq06-03',
          date: isoTimestamp(-3, 12),
          orderCode: 'EQ-AGM-209',
          category: 'Ingreso',
          title: 'Ingreso por ruido basal en derivación precordial V3',
          description:
            'Se aisló discontinuidad en blindaje de latiguillo V3 durante prueba con simulador 12 derivaciones. En cola para cambio de cable troncal.',
          technicianName: 'Taller Diagnóstico',
          statusAfter: 'En Reparación',
          measurementsSummary: 'Señal 1 mV · Ruido V3: 180 µVpp (fuera de norma)',
        },
        {
          id: 'hist-eq06-02',
          date: isoTimestamp(-165, 14),
          orderCode: 'EQ-AGM-110',
          category: 'Preventivo',
          title: 'Mantenimiento preventivo y cambio de batería Li-Ion',
          description:
            'Sustitución de batería interna por baja autonomía en rondas de cardiología pediátrica y limpieza de rodillo térmico.',
          technicianName: 'Carlos Mendoza Quispe',
          statusAfter: 'Operativo',
          partsUsed: [
            {
              partCode: 'REP-BAT-04',
              partName: 'Batería Li-Ion 11.1V 4400mAh Grado Médico',
              quantity: 1,
            },
          ],
          measurementsSummary: 'Autonomía verificada: 145 impresiones continuas',
        },
        {
          id: 'hist-eq06-01',
          date: isoTimestamp(-340, 10),
          orderCode: 'EQ-AGM-035',
          category: 'Calibración',
          title: 'Verificación metrológica de ganancia y velocidad de papel',
          description:
            'Calibración de velocidades 25/50 mm/s y amplitudes 5/10/20 mm/mV con simulador ECG.',
          technicianName: 'Lucía Paredes Salazar',
          statusAfter: 'Calibrado / Listo',
          measurementsSummary: 'Velocidad 25.0 mm/s · Ganancia 10.0 mm/mV (±0.5%)',
        },
      ],
      updatedAt: now.toISOString(),
    },
  ];
}

function buildSeedHistoricalMovements(parts: SparePart[]): InventoryMovement[] {
  const movements: InventoryMovement[] = [];
  const baseDate = new Date();
  const facilities = [
    'Clínica Ricardo Palma',
    'Hospital Rebagliati',
    'Clínica Internacional',
    'Clínica San Felipe',
    'Hospital Dos de Mayo',
    'Clínica Vesalio',
  ];

  // Deterministic pseudo-random generator for clean 12-month history
  let seed = 918273;
  const nextRand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let counter = 1;
  // Generate 12 months back to current month
  for (let monthOffset = 11; monthOffset >= 0; monthOffset--) {
    const dt = new Date(baseDate.getFullYear(), baseDate.getMonth() - monthOffset, 10);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');

    // Seasonal healthcare maintenance peak in May-August (winter respiratory demand in Lima)
    const monthNum = dt.getMonth() + 1;
    const seasonalFactor = monthNum >= 5 && monthNum <= 8 ? 1.35 : 1.0;

    for (const part of parts) {
      const baseMonthlyDemand = Math.max(2, Math.round((part.minStock * 0.65) * seasonalFactor));
      const qtyOut = Math.max(1, Math.round(baseMonthlyDemand + (nextRand() - 0.4) * 3));
      const dayOut = String(Math.min(26, 4 + Math.floor(nextRand() * 20))).padStart(2, '0');
      const facility = facilities[Math.floor(nextRand() * facilities.length)];
      const unitCost = part.unitCostSoles || 100;

      movements.push({
        id: `mov-hist-${String(counter++).padStart(4, '0')}`,
        date: `${yyyy}-${mm}-${dayOut}T10:15:00.000Z`,
        partId: part.id,
        partCode: part.code,
        partName: part.name,
        type: 'Salida',
        quantity: qtyOut,
        projectOrClient: facility,
        maintenanceOrderCode: `OT-${yyyy.toString().slice(-2)}${mm}-${10 + (counter % 80)}`,
        responsibleName: counter % 2 === 0 ? 'C-01 (Área Técnica)' : 'C-02 (Almacén)',
        responsibleId: counter % 2 === 0 ? 'C-01' : 'C-02',
        unitCostSoles: unitCost,
        totalCostSoles: unitCost * qtyOut,
        status: 'Validado',
        isAnomaly: false,
        notes: 'Consumo programado por orden de mantenimiento biomédico.',
      });

      // Every 2 months, log a replenishment Ingreso
      if (monthOffset % 2 === 1) {
        const qtyIn = Math.max(4, Math.round(baseMonthlyDemand * 1.9));
        movements.push({
          id: `mov-hist-${String(counter++).padStart(4, '0')}`,
          date: `${yyyy}-${mm}-03T09:00:00.000Z`,
          partId: part.id,
          partCode: part.code,
          partName: part.name,
          type: 'Ingreso',
          quantity: qtyIn,
          projectOrClient: part.supplier,
          responsibleName: 'Jefatura Operaciones AGM',
          responsibleId: 'admin-seed',
          unitCostSoles: unitCost,
          totalCostSoles: unitCost * qtyIn,
          status: 'Validado',
          isAnomaly: false,
          notes: 'Reposición de stock por orden de compra.',
        });
      }
    }
  }

  // Inject 4 calibrated realistic anomalies across recent months so Isolation Forest flags them meaningfully
  const recentMonth = `${baseDate.getFullYear()}-${String(baseDate.getMonth() + 1).padStart(2, '0')}`;
  const prevDt = new Date(baseDate.getFullYear(), baseDate.getMonth() - 1, 18);
  const prevMonth = `${prevDt.getFullYear()}-${String(prevDt.getMonth() + 1).padStart(2, '0')}`;

  movements.push(
    {
      id: 'mov-anom-01',
      date: `${prevMonth}-18T22:40:00.000Z`,
      partId: 'part-03',
      partCode: 'REP-VAL-07',
      partName: 'Válvula Espiratoria Autoclavable Dräger',
      type: 'Salida',
      quantity: 14,
      projectOrClient: 'Salida no vinculada a OT',
      responsibleName: 'C-02 (Almacén)',
      responsibleId: 'C-02',
      unitCostSoles: 680,
      totalCostSoles: 9520,
      status: 'Anomalía Detectada',
      isAnomaly: true,
      notes: 'Consumo atípico fuera de horario laboral (3.8x promedio mensual).',
    },
    {
      id: 'mov-anom-02',
      date: `${prevMonth}-24T19:50:00.000Z`,
      partId: 'part-02',
      partCode: 'REP-BAT-04',
      partName: 'Batería Li-Ion 11.1V 4400mAh Grado Médico',
      type: 'Ajuste',
      quantity: 19,
      projectOrClient: 'Ajuste manual inventario',
      responsibleName: 'C-01 (Área Técnica)',
      responsibleId: 'C-01',
      unitCostSoles: 260,
      totalCostSoles: 4940,
      status: 'Anomalía Detectada',
      isAnomaly: true,
      notes: 'Ajuste masivo de stock pendiente de auditoría física.',
    },
    {
      id: 'mov-anom-03',
      date: `${recentMonth}-05T21:10:00.000Z`,
      partId: 'part-01',
      partCode: 'REP-SPO2-01',
      partName: 'Sensor SpO2 Adulto Nellcor OxiMax 9 Pines',
      type: 'Salida',
      quantity: 22,
      projectOrClient: 'Despacho urgente sin orden',
      responsibleName: 'C-02 (Almacén)',
      responsibleId: 'C-02',
      unitCostSoles: 145,
      totalCostSoles: 3190,
      status: 'Anomalía Detectada',
      isAnomaly: true,
      notes: 'Volumen atípico detectado por Isolation Forest.',
    }
  );

  return movements.sort((a, b) => b.date.localeCompare(a.date));
}

function buildSeedDailyMetrics(): OperationalMetricDay[] {
  const days: OperationalMetricDay[] = [];
  // 10 baseline Preprueba days (manual Excel / paper process)
  const preSearchMs = [18400, 21200, 19600, 24100, 20500, 22800, 19100, 23400, 21000, 20900];
  const preAcc = [78.5, 76.0, 80.2, 75.4, 79.0, 77.8, 81.0, 76.5, 78.2, 77.4];
  const preStockouts = [3, 4, 3, 5, 4, 3, 4, 5, 3, 4];
  const preAvail = [74.0, 71.5, 75.2, 70.0, 73.8, 74.5, 76.0, 72.0, 74.2, 73.0];
  const preMae = [4.8, 5.1, 4.6, 5.4, 4.9, 5.0, 4.7, 5.2, 4.9, 5.1];

  for (let i = 0; i < 10; i++) {
    days.push({
      day: `Día ${i + 1}`,
      phase: 'Preprueba',
      avgSearchTimeMs: preSearchMs[i],
      recordAccuracyPct: preAcc[i],
      stockoutCount: preStockouts[i],
      availabilityPct: preAvail[i],
      predictionErrorMae: preMae[i],
    });
  }

  // 10 Posprueba days (Micro-Frontend + ML system in Docker/Express operation)
  const postSearchMs = [420, 390, 365, 340, 315, 330, 305, 295, 310, 285];
  const postAcc = [94.5, 95.8, 96.2, 97.0, 97.5, 97.8, 98.1, 98.4, 98.6, 98.9];
  const postStockouts = [1, 1, 1, 0, 0, 1, 0, 0, 0, 0];
  const postAvail = [89.5, 91.0, 92.4, 94.0, 95.2, 94.8, 96.0, 96.5, 97.1, 97.5];
  const postMae = [1.85, 1.72, 1.65, 1.54, 1.48, 1.52, 1.42, 1.38, 1.35, 1.31];

  for (let i = 0; i < 10; i++) {
    days.push({
      day: `Día ${i + 1}`,
      phase: 'Posprueba',
      avgSearchTimeMs: postSearchMs[i],
      recordAccuracyPct: postAcc[i],
      stockoutCount: postStockouts[i],
      availabilityPct: postAvail[i],
      predictionErrorMae: postMae[i],
    });
  }

  return days;
}

function buildSeedSurveys(): LikertSurveyResponse[] {
  return [
    {
      id: 'surv-pre-01',
      userId: 'C-01',
      userName: 'Colaborador C-01 (Mantenimiento Biomédico)',
      role: 'worker',
      phase: 'Preprueba',
      easeOfUse: 2,
      inventoryControl: 2,
      searchSpeed: 1,
      forecastTrust: 2,
      availabilityImpact: 2,
      comment: 'Línea base manual: demoras al buscar repuestos físicos y hojas dispersas.',
      submittedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    },
    {
      id: 'surv-pre-02',
      userId: 'C-02',
      userName: 'Colaborador C-02 (Almacén y Logística)',
      role: 'worker',
      phase: 'Preprueba',
      easeOfUse: 2,
      inventoryControl: 2,
      searchSpeed: 2,
      forecastTrust: 1,
      availabilityImpact: 2,
      comment: 'Línea base manual: sin alertas anticipadas antes de quiebres de stock.',
      submittedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    },
  ];
}

function createInitialState(): DatabaseState {
  const parts = buildSeedParts();
  const equipment = buildSeedEquipment();
  const movements = buildSeedHistoricalMovements(parts);
  const dailyMetrics = buildSeedDailyMetrics();
  const surveys = buildSeedSurveys();

  return {
    users: [],
    parts,
    equipment,
    movements,
    surveys,
    dailyMetrics,
    auditLogs: [
      {
        id: 'audit-init-01',
        timestamp: new Date().toISOString(),
        userId: 'system',
        userName: 'Sistema AGM Server',
        role: 'admin',
        action: 'INICIALIZACION_BASE',
        moduleId: 'mfe-admin',
        detail: 'Carga inicial de catálogo biomédico (10 SKUs, 6 órdenes de mantenimiento e historial de 12 meses).',
      },
    ],
    mlMeta: {
      modelVersion: 'v1.4.2-rf-isoforest',
      trainedAt: new Date().toISOString(),
    },
  };
}

let cachedState: DatabaseState | null = null;

function hydrateEquipmentHistory(state: DatabaseState): boolean {
  const seedById = new Map(buildSeedEquipment().map((item) => [item.id, item.interventionHistory || []]));
  let mutated = false;
  for (const eq of state.equipment) {
    if (!Array.isArray(eq.interventionHistory) || eq.interventionHistory.length === 0) {
      const seedHist = seedById.get(eq.id);
      if (seedHist && seedHist.length > 0) {
        eq.interventionHistory = seedHist;
      } else {
        const derived: InterventionHistoryEntry[] = [
          {
            id: `hist-${eq.id}-intake`,
            date: `${eq.intakeDate}T10:00:00.000Z`,
            orderCode: eq.code,
            category: 'Ingreso',
            title: `Ingreso a taller (${eq.maintenanceType})`,
            description: eq.diagnosisNotes || 'Recepción técnica inicial en taller AGM Server.',
            technicianName: eq.assignedWorkerName,
            statusAfter: eq.status,
          },
        ];
        eq.consumedParts.forEach((cp, idx) => {
          derived.unshift({
            id: `hist-${eq.id}-part-${idx}`,
            date: `${cp.date}T15:00:00.000Z`,
            orderCode: eq.code,
            category: 'Repuesto',
            title: `Instalación de repuesto ${cp.partCode}`,
            description: `Consumo registrado en orden ${eq.code}.`,
            technicianName: eq.assignedWorkerName,
            statusAfter: eq.status,
            partsUsed: [{ partCode: cp.partCode, partName: cp.partName, quantity: cp.quantity }],
          });
        });
        eq.interventionHistory = derived;
      }
      mutated = true;
    }
  }
  return mutated;
}

export function loadDb(): DatabaseState {
  if (cachedState) return cachedState;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      cachedState = JSON.parse(raw) as DatabaseState;
      if (hydrateEquipmentHistory(cachedState)) {
        saveDb(cachedState);
      }
      return cachedState;
    } catch {
      cachedState = createInitialState();
      saveDb(cachedState);
      return cachedState;
    }
  }
  cachedState = createInitialState();
  saveDb(cachedState);
  return cachedState;
}

export function saveDb(state: DatabaseState): void {
  cachedState = state;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

// Ephemeral session signing key (env var or cryptographically random 32-byte fallback)
const SESSION_KEY = process.env.SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest()
  : crypto.randomBytes(32);

export interface SessionTokenPayload {
  uid: string;
  username: string;
  role: UserRole;
  exp: number;
}

export function signToken(payload: SessionTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_KEY).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_KEY).update(encoded).digest('base64url');
  const bufProvided = Buffer.from(providedSig, 'utf-8');
  const bufExpected = Buffer.from(expectedSig, 'utf-8');
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionTokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeUser(user: StoredUserRecord): AuthUser {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    specialty: user.specialty,
    active: user.active,
    createdAt: user.createdAt,
  };
}
