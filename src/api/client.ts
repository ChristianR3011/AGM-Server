import type {
  AuditLogEntry,
  AuthStatusResponse,
  AuthUser,
  ClosedOrdersReportPayload,
  EquipmentStatus,
  InterventionCategory,
  InterventionHistoryEntry,
  InventoryMovement,
  LikertSurveyResponse,
  MLInsightsPayload,
  MaintenanceStep,
  MaintenanceType,
  MedicalEquipment,
  MovementType,
  ReplenishmentSuggestionsPayload,
  SparePart,
  UserRole,
  ValidationReport,
} from '../types/agm';

// Session token stored strictly in JS memory (no localStorage/sessionStorage persistence)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Error HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  getAuthStatus: () => apiRequest<AuthStatusResponse>('/api/auth/status'),

  bootstrapAdmin: (payload: { fullName: string; username: string; email: string; password: string }) =>
    apiRequest<{ token: string; user: AuthUser }>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { username: string; password: string; expectedRole?: UserRole }) =>
    apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => apiRequest<{ user: AuthUser }>('/api/auth/me'),

  getInventory: () => apiRequest<{ parts: SparePart[]; queryLatencyMs: number }>('/api/inventory'),

  createPart: (payload: {
    code: string;
    name: string;
    category: SparePart['category'];
    compatibleEquipment: string;
    location: string;
    stock: number;
    minStock: number;
    unitCostSoles: number;
    supplier: string;
    leadTimeDays: number;
  }) =>
    apiRequest<{ part: SparePart }>('/api/inventory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePart: (
    id: string,
    payload: Partial<Pick<SparePart, 'minStock' | 'unitCostSoles' | 'location' | 'supplier' | 'leadTimeDays'>>
  ) =>
    apiRequest<{ part: SparePart }>(`/api/inventory/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getEquipment: () => apiRequest<{ equipment: MedicalEquipment[] }>('/api/equipment'),

  createEquipment: (payload: {
    name: string;
    brand: string;
    model: string;
    serialNumber: string;
    clientFacility: string;
    maintenanceType: MaintenanceType;
    priority: 'Alta' | 'Media' | 'Baja';
    diagnosisNotes: string;
  }) =>
    apiRequest<{ equipment: MedicalEquipment }>('/api/equipment', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateEquipment: (
    id: string,
    payload: {
      status?: EquipmentStatus;
      diagnosisNotes?: string;
      checklist?: MaintenanceStep[];
      assignedWorkerId?: string | null;
      assignedWorkerName?: string;
      consumePart?: { partId: string; quantity: number };
    }
  ) =>
    apiRequest<{ equipment: MedicalEquipment; movement: InventoryMovement | null }>(`/api/equipment/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  addEquipmentIntervention: (
    id: string,
    payload: {
      category: InterventionCategory;
      title: string;
      description: string;
      measurementsSummary?: string;
    }
  ) =>
    apiRequest<{ equipment: MedicalEquipment; intervention: InterventionHistoryEntry }>(
      `/api/equipment/${id}/interventions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getMovements: () => apiRequest<{ movements: InventoryMovement[] }>('/api/movements'),

  createMovement: (payload: {
    partId: string;
    type: MovementType;
    quantity: number;
    projectOrClient: string;
    maintenanceOrderCode?: string;
    notes?: string;
  }) =>
    apiRequest<{ movement: InventoryMovement; updatedStock: number }>('/api/movements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  validateAnomalyMovement: (id: string) =>
    apiRequest<{ movement: InventoryMovement }>(`/api/movements/${id}/status`, {
      method: 'PATCH',
    }),

  getMLInsights: () => apiRequest<{ insights: MLInsightsPayload }>('/api/ml/insights'),

  getMLReplenishmentSuggestions: (horizonDays = 30, includePreventive = false) =>
    apiRequest<{ recommendations: ReplenishmentSuggestionsPayload }>(
      `/api/ml/replenishment-suggestions?horizonDays=${encodeURIComponent(
        String(horizonDays)
      )}&includePreventive=${includePreventive ? 'true' : 'false'}`
    ),

  retrainML: () =>
    apiRequest<{ insights: MLInsightsPayload }>('/api/ml/retrain', {
      method: 'POST',
    }),

  getValidationReport: () => apiRequest<{ report: ValidationReport }>('/api/validation/report'),

  getClosedOrdersReport: (days = 30, type = 'Todos') =>
    apiRequest<{ report: ClosedOrdersReportPayload }>(
      `/api/reports/closed-orders?days=${encodeURIComponent(String(days))}&type=${encodeURIComponent(type)}`
    ),

  getSurveys: () => apiRequest<{ surveys: LikertSurveyResponse[] }>('/api/validation/surveys'),

  submitSurvey: (payload: {
    easeOfUse: number;
    inventoryControl: number;
    searchSpeed: number;
    forecastTrust: number;
    availabilityImpact: number;
    comment: string;
  }) =>
    apiRequest<{ survey: LikertSurveyResponse }>('/api/validation/survey', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exportCsv: async () => {
    const headers = new Headers();
    if (inMemoryToken) {
      headers.set('Authorization', `Bearer ${inMemoryToken}`);
    }
    const res = await fetch('/api/export/csv', { headers });
    if (!res.ok) throw new Error('No se pudo exportar el archivo CSV.');
    return res.text();
  },

  getUsers: () => apiRequest<{ users: AuthUser[] }>('/api/users'),

  createUser: (payload: {
    username: string;
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    specialty: string;
  }) =>
    apiRequest<{ user: AuthUser }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUser: (
    id: string,
    payload: { active?: boolean; specialty?: string; newPassword?: string }
  ) =>
    apiRequest<{ user: AuthUser }>(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getAuditLogs: () => apiRequest<{ logs: AuditLogEntry[] }>('/api/admin/audit'),
};
