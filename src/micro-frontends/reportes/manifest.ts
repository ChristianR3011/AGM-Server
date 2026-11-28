import type { MfeModuleDescriptor } from '../../types/agm';

export const REPORTES_MANIFEST: MfeModuleDescriptor = {
  id: 'reportes',
  remoteName: 'agm_mfe_reportes',
  title: 'Reportes y Resumen PDF',
  shortLabel: 'Reportes / PDF',
  description:
    'Micro-Frontend independiente para generar resúmenes PDF de órdenes de trabajo cerradas en el último mes, métricas de validación y encuestas Likert.',
  roles: ['admin', 'worker'],
  exposedComponent: './ReportesApp',
  emitsSignals: ['SURVEY_SUBMITTED'],
  consumesSignals: ['MAINTENANCE_UPDATED', 'MODEL_RETRAINED', 'MOVEMENT_LOGGED'],
  apiEndpoints: [
    '/api/reports/closed-orders',
    '/api/validation/report',
    '/api/validation/survey',
    '/api/export/csv',
  ],
};
