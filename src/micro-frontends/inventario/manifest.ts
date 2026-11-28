import type { MfeModuleDescriptor } from '../../types/agm';

export const INVENTARIO_MANIFEST: MfeModuleDescriptor = {
  id: 'inventario',
  remoteName: 'agm_mfe_inventario',
  title: 'Inventario de Repuestos y Kardex',
  shortLabel: 'Inventario',
  description:
    'Micro-Frontend independiente para consulta de stock en tiempo real, ubicación física, alertas ML de reposición y registro de ingresos/salidas.',
  roles: ['admin', 'worker'],
  exposedComponent: './InventarioApp',
  emitsSignals: ['STOCK_UPDATED', 'MOVEMENT_LOGGED', 'ANOMALY_DETECTED'],
  consumesSignals: ['MAINTENANCE_UPDATED', 'MODEL_RETRAINED'],
  apiEndpoints: ['/api/inventory', '/api/movements', '/api/ml/replenishment-suggestions'],
};
