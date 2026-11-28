import type { MfeModuleDescriptor } from '../../types/agm';

export const MANTENIMIENTO_MANIFEST: MfeModuleDescriptor = {
  id: 'mantenimiento',
  remoteName: 'agm_mfe_mantenimiento',
  title: 'Mantenimiento de Equipos Médicos',
  shortLabel: 'Mantenimiento',
  description:
    'Micro-Frontend independiente para gestión de órdenes de mantenimiento biomédico, checklist de calibración y consumo de repuestos en taller.',
  roles: ['admin', 'worker'],
  exposedComponent: './MantenimientoApp',
  emitsSignals: ['MAINTENANCE_UPDATED', 'STOCK_UPDATED', 'ANOMALY_DETECTED'],
  consumesSignals: ['STOCK_UPDATED', 'MOVEMENT_LOGGED'],
  apiEndpoints: ['/api/equipment', '/api/equipment/:id', '/api/inventory'],
};
