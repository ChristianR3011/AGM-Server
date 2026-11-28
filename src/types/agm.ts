export type UserRole = 'admin' | 'worker';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  specialty: string;
  active: boolean;
  createdAt: string;
}

export interface AuthStatusResponse {
  adminClaimed: boolean;
  envPasscodeConfigured: boolean;
  workerCount: number;
}

export type EquipmentStatus =
  | 'Operativo'
  | 'En Diagnóstico'
  | 'En Reparación'
  | 'Esperando Repuesto'
  | 'Calibrado / Listo';

export type MaintenanceType = 'Preventivo' | 'Correctivo' | 'Calibración';

export interface MaintenanceStep {
  id: string;
  label: string;
  completed: boolean;
}

export type InterventionCategory =
  | 'Preventivo'
  | 'Correctivo'
  | 'Calibración'
  | 'Repuesto'
  | 'Diagnóstico'
  | 'Ingreso'
  | 'Cierre';

export interface InterventionHistoryEntry {
  id: string;
  date: string;
  orderCode: string;
  category: InterventionCategory;
  title: string;
  description: string;
  technicianName: string;
  statusAfter: EquipmentStatus;
  partsUsed?: {
    partCode: string;
    partName: string;
    quantity: number;
  }[];
  measurementsSummary?: string;
}

export interface MedicalEquipment {
  id: string;
  code: string;
  name: string;
  brand: string;
  model: string;
  serialNumber: string;
  clientFacility: string;
  maintenanceType: MaintenanceType;
  status: EquipmentStatus;
  priority: 'Alta' | 'Media' | 'Baja';
  assignedWorkerId: string | null;
  assignedWorkerName: string;
  intakeDate: string;
  estimatedDelivery: string;
  diagnosisNotes: string;
  checklist: MaintenanceStep[];
  consumedParts: {
    partId: string;
    partCode: string;
    partName: string;
    quantity: number;
    date: string;
  }[];
  interventionHistory?: InterventionHistoryEntry[];
  updatedAt: string;
}

export interface SparePart {
  id: string;
  code: string;
  name: string;
  category: 'Sensores' | 'Energía' | 'Neumática' | 'Cables y Accesorios' | 'Electrónica' | 'Consumibles';
  compatibleEquipment: string;
  location: string;
  stock: number;
  minStock: number;
  unitCostSoles?: number;
  supplier: string;
  leadTimeDays: number;
  lastUpdated: string;
  mlForecastNext30d?: number;
  mlReorderPoint?: number;
  mlEoq?: number;
  mlDaysToStockout?: number | null;
  mlAlertLevel?: 'nominal' | 'warning' | 'critical';
  mlAlertMessage?: string;
}

export type MovementType = 'Ingreso' | 'Salida' | 'Ajuste';

export interface InventoryMovement {
  id: string;
  date: string;
  partId: string;
  partCode: string;
  partName: string;
  type: MovementType;
  quantity: number;
  projectOrClient: string;
  maintenanceOrderCode?: string;
  responsibleName: string;
  responsibleId: string;
  unitCostSoles?: number;
  totalCostSoles?: number;
  status: 'Validado' | 'Anomalía Detectada' | 'Pendiente Revisión';
  anomalyScore?: number;
  isAnomaly?: boolean;
  notes?: string;
}

export interface MLModelMetrics {
  modelName: string;
  mae: number;
  rmse: number;
  r2: number;
  accuracyPct: number;
}

export interface AnomalyDetectionMetrics {
  algorithm: string;
  precision: number;
  recall: number;
  f1Score: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  rocPoints: { fpr: number; tpr: number }[];
}

export interface PartForecastSeries {
  partId: string;
  partCode: string;
  partName: string;
  historicalMonths: { month: string; actual: number; predicted: number }[];
  forecastNext30d: number;
  forecastConfidenceLow: number;
  forecastConfidenceHigh: number;
  eoq: number;
  reorderPoint: number;
  currentStock: number;
  daysToStockout: number | null;
  alertLevel: 'nominal' | 'warning' | 'critical';
  alertMessage: string;
}

export interface MLInsightsPayload {
  modelVersion: string;
  trainedAt: string;
  datasetSize: number;
  selectedAlgorithm: 'Random Forest' | 'Regresión Lineal Múltiple';
  linearRegressionMetrics: MLModelMetrics;
  randomForestMetrics: MLModelMetrics;
  anomalyMetrics: AnomalyDetectionMetrics;
  partForecasts: PartForecastSeries[];
  flaggedMovements: InventoryMovement[];
  retrainRecommended: boolean;
}

export interface ReplenishmentSuggestion {
  partId: string;
  partCode: string;
  partName: string;
  category: SparePart['category'];
  supplier: string;
  location: string;
  leadTimeDays: number;
  currentStock: number;
  minStock: number;
  avgMonthlyConsumption: number;
  recent30dConsumption: number;
  consumptionTrendPct: number;
  predictedDemandHorizon: number;
  reorderPoint: number;
  recommendedOrderQty: number;
  daysToStockout: number | null;
  urgency: 'Inmediata' | 'Próxima' | 'Preventiva';
  confidencePct: number;
  reason: string;
  unitCostSoles?: number;
  estimatedOrderCostSoles?: number;
}

export interface ReplenishmentSuggestionsPayload {
  modelVersion: string;
  algorithm: string;
  horizonDays: number;
  generatedAt: string;
  criticalCount: number;
  upcomingCount: number;
  totalSuggestedUnits: number;
  totalEstimatedCostSoles?: number;
  suggestions: ReplenishmentSuggestion[];
}

export interface LikertSurveyResponse {
  id: string;
  userId: string;
  userName: string;
  role: UserRole;
  phase: 'Preprueba' | 'Posprueba';
  easeOfUse: number;
  inventoryControl: number;
  searchSpeed: number;
  forecastTrust: number;
  availabilityImpact: number;
  comment: string;
  submittedAt: string;
}

export interface OperationalMetricDay {
  day: string;
  phase: 'Preprueba' | 'Posprueba';
  avgSearchTimeMs: number;
  recordAccuracyPct: number;
  stockoutCount: number;
  availabilityPct: number;
  predictionErrorMae: number;
}

export interface ValidationReport {
  baselineMetrics: {
    avgSearchTimeSec: number;
    recordAccuracyPct: number;
    monthlyStockouts: number;
    availabilityPct: number;
    forecastHitRatePct: number;
  };
  currentMetrics: {
    avgSearchTimeMs: number;
    recordAccuracyPct: number;
    monthlyStockouts: number;
    availabilityPct: number;
    forecastHitRatePct: number;
  };
  improvements: {
    searchTimeImprovementPct: number;
    accuracyGainPct: number;
    stockoutReductionPct: number;
    availabilityGainPct: number;
    pValue: number;
    effectSizeDz: number;
    statisticallySignificant: boolean;
  };
  dailySeries: OperationalMetricDay[];
  surveys: LikertSurveyResponse[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: UserRole;
  action: string;
  moduleId: string;
  detail: string;
}

export interface ClosedWorkOrderItem {
  id: string;
  code: string;
  name: string;
  brand: string;
  model: string;
  serialNumber: string;
  clientFacility: string;
  maintenanceType: MaintenanceType;
  status: EquipmentStatus;
  priority: 'Alta' | 'Media' | 'Baja';
  assignedWorkerName: string;
  intakeDate: string;
  closedDate: string;
  turnaroundDays: number;
  checklistCompleted: number;
  checklistTotal: number;
  consumedPartsCount: number;
  consumedParts: {
    partCode: string;
    partName: string;
    quantity: number;
  }[];
  partsCostSoles?: number;
  diagnosisNotes: string;
}

export interface ClosedOrdersReportPayload {
  periodLabel: string;
  daysWindow: number;
  generatedAt: string;
  generatedBy: string;
  totalOrdersEvaluated: number;
  closedCount: number;
  closureRatePct: number;
  avgTurnaroundDays: number;
  totalPartsConsumed: number;
  totalPartsCostSoles?: number;
  byType: {
    Correctivo: number;
    Preventivo: number;
    Calibracion: number;
  };
  orders: ClosedWorkOrderItem[];
}

export interface MfeModuleDescriptor {
  id: string;
  remoteName: string;
  title: string;
  shortLabel: string;
  description: string;
  roles: UserRole[];
  exposedComponent: string;
  emitsSignals: string[];
  consumesSignals: string[];
  apiEndpoints: string[];
}
