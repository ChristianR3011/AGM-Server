import { api } from '../../../api/client';
import { signalBus } from '../../../shell/signalBus';

/**
 * Servicio expuesto por el Micro-Frontend `prediccion-ml` para consumo interno
 * y cross-MFE (por ejemplo, desde el MFE `inventario` para sugerencias de pedido).
 */
export const mlPredictionService = {
  async fetchInsights() {
    const res = await api.getMLInsights();
    return res.insights;
  },

  async fetchReplenishmentSuggestions(horizonDays = 30, includePreventive = false) {
    const res = await api.getMLReplenishmentSuggestions(horizonDays, includePreventive);
    return res.recommendations;
  },

  async retrainModels() {
    const res = await api.retrainML();
    signalBus.emit(
      'MODEL_RETRAINED',
      'prediccion-ml',
      ['dashboard', 'inventario', 'reportes'],
      `Reentrenamiento completado · RMSE=${res.insights.randomForestMetrics.rmse}`
    );
    return res.insights;
  },

  async validateAnomaly(movementId: string) {
    const res = await api.validateAnomalyMovement(movementId);
    signalBus.emit(
      'STOCK_UPDATED',
      'prediccion-ml',
      ['inventario', 'dashboard'],
      `Anomalía ${movementId} verificada por Administrador`
    );
    return res.movement;
  },
};
