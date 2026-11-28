import { lazy, type ComponentType } from 'react';
import { INVENTARIO_MANIFEST } from '../micro-frontends/inventario/manifest';
import { MANTENIMIENTO_MANIFEST } from '../micro-frontends/mantenimiento/manifest';
import { REPORTES_MANIFEST } from '../micro-frontends/reportes/manifest';
import type { AuthUser, MfeModuleDescriptor, UserRole } from '../types/agm';

export interface MfeNavigationContext {
  equipmentId?: string;
  partId?: string;
  subView?: 'catalogo' | 'kardex' | 'pedidos-ml';
  openCreateModal?: boolean;
  alertOnly?: boolean;
}

export interface MfeMountProps {
  user: AuthUser;
  onNavigate: (mfeId: string, context?: MfeNavigationContext) => void;
  navigationContext?: MfeNavigationContext | null;
  onConsumeContext?: () => void;
}

export interface RegisteredMicroFrontend extends MfeModuleDescriptor {
  component: ComponentType<MfeMountProps>;
}

export const MFE_REGISTRY: RegisteredMicroFrontend[] = [
  {
    id: 'dashboard',
    remoteName: 'agm_mfe_dashboard',
    title: 'Resumen Operativo',
    shortLabel: 'Resumen',
    description:
      'Vista de inicio adaptada al rol: indicadores ejecutivos para Administrador o mesa operativa diaria para Técnico Biomédico.',
    roles: ['admin', 'worker'],
    exposedComponent: './DashboardApp',
    emitsSignals: ['MFE_MOUNTED'],
    consumesSignals: ['STOCK_UPDATED', 'MAINTENANCE_UPDATED', 'MODEL_RETRAINED'],
    apiEndpoints: ['/api/inventory', '/api/equipment', '/api/movements'],
    component: lazy(() => import('../micro-frontends/dashboard/index')),
  },
  {
    ...INVENTARIO_MANIFEST,
    component: lazy(() => import('../micro-frontends/inventario/remoteEntry')),
  },
  {
    ...MANTENIMIENTO_MANIFEST,
    component: lazy(() => import('../micro-frontends/mantenimiento/remoteEntry')),
  },
  {
    id: 'prediccion-ml',
    remoteName: 'agm_mfe_ml_forecast',
    title: 'Predicción ML y Anomalías',
    shortLabel: 'Predicción ML',
    description:
      'Laboratorio de Machine Learning: Regresión Lineal Múltiple vs Random Forest (MAE/RMSE/R²), EOQ e Isolation Forest.',
    roles: ['admin'],
    exposedComponent: './PrediccionMlApp',
    emitsSignals: ['MODEL_RETRAINED', 'ANOMALY_DETECTED'],
    consumesSignals: ['MOVEMENT_LOGGED', 'STOCK_UPDATED'],
    apiEndpoints: ['/api/ml/insights', '/api/ml/replenishment-suggestions', '/api/ml/retrain', '/api/movements/:id/status'],
    component: lazy(() => import('../micro-frontends/prediccion-ml/index')),
  },
  {
    ...REPORTES_MANIFEST,
    component: lazy(() => import('../micro-frontends/reportes/remoteEntry')),
  },
  {
    id: 'admin',
    remoteName: 'agm_mfe_admin',
    title: 'Personal y Arquitectura MFE',
    shortLabel: 'Admin y Roles',
    description:
      'Gestión de cuentas de trabajadores y administradores, matriz de comunicación MFE, bus de señales y bitácora.',
    roles: ['admin'],
    exposedComponent: './AdminApp',
    emitsSignals: ['MFE_MOUNTED'],
    consumesSignals: ['STOCK_UPDATED', 'MOVEMENT_LOGGED', 'MAINTENANCE_UPDATED', 'ANOMALY_DETECTED', 'MODEL_RETRAINED'],
    apiEndpoints: ['/api/users', '/api/admin/audit'],
    component: lazy(() => import('../micro-frontends/admin/index')),
  },
];

export function getModulesForRole(role: UserRole): RegisteredMicroFrontend[] {
  return MFE_REGISTRY.filter((m) => m.roles.includes(role));
}
