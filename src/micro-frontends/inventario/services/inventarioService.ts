import { api } from '../../../api/client';
import { signalBus } from '../../../shell/signalBus';
import type { MovementType, SparePart } from '../../../types/agm';

export const inventarioService = {
  async fetchStockAndMovements() {
    const [invRes, mvRes] = await Promise.all([api.getInventory(), api.getMovements()]);
    return {
      parts: invRes.parts,
      queryLatencyMs: invRes.queryLatencyMs,
      movements: mvRes.movements,
    };
  },

  async registerPart(payload: {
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
  }) {
    const res = await api.createPart(payload);
    signalBus.emit(
      'STOCK_UPDATED',
      'inventario',
      ['mantenimiento', 'prediccion-ml', 'dashboard'],
      `Nuevo repuesto ${res.part.code} incorporado al catálogo`
    );
    return res;
  },

  async registerMovement(payload: {
    partId: string;
    type: MovementType;
    quantity: number;
    projectOrClient: string;
    maintenanceOrderCode?: string;
    notes?: string;
  }) {
    const res = await api.createMovement(payload);
    const isAnomaly = Boolean(res.movement.isAnomaly);
    signalBus.emit(
      isAnomaly ? 'ANOMALY_DETECTED' : 'MOVEMENT_LOGGED',
      'inventario',
      ['mantenimiento', 'prediccion-ml', 'dashboard'],
      `${payload.type} ${payload.quantity}x ${res.movement.partCode} (Stock: ${res.updatedStock})`
    );
    return res;
  },
};
