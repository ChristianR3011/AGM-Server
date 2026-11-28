import { api } from '../../../api/client';
import { signalBus } from '../../../shell/signalBus';
import type {
  EquipmentStatus,
  InterventionCategory,
  MaintenanceStep,
  MaintenanceType,
} from '../../../types/agm';

export const mantenimientoService = {
  async fetchMaintenanceWorkspace() {
    const [eqRes, invRes] = await Promise.all([api.getEquipment(), api.getInventory()]);
    return {
      equipment: eqRes.equipment,
      availableParts: invRes.parts,
    };
  },

  async createEquipmentOrder(payload: {
    name: string;
    brand: string;
    model: string;
    serialNumber: string;
    clientFacility: string;
    maintenanceType: MaintenanceType;
    priority: 'Alta' | 'Media' | 'Baja';
    diagnosisNotes: string;
  }) {
    const res = await api.createEquipment(payload);
    signalBus.emit(
      'MAINTENANCE_UPDATED',
      'mantenimiento',
      ['dashboard', 'admin'],
      `Ingreso de equipo médico ${res.equipment.code} (${res.equipment.name})`
    );
    return res;
  },

  async updateOrder(
    equipmentId: string,
    equipmentCode: string,
    payload: {
      status?: EquipmentStatus;
      diagnosisNotes?: string;
      checklist?: MaintenanceStep[];
      consumePart?: { partId: string; quantity: number };
    }
  ) {
    const res = await api.updateEquipment(equipmentId, payload);
    if (payload.consumePart && res.movement) {
      signalBus.emit(
        res.movement.isAnomaly ? 'ANOMALY_DETECTED' : 'STOCK_UPDATED',
        'mantenimiento',
        ['inventario', 'prediccion-ml', 'dashboard'],
        `Consumo en ${equipmentCode}: ${payload.consumePart.quantity}x ${res.movement.partCode}`
      );
    } else if (payload.status) {
      signalBus.emit(
        'MAINTENANCE_UPDATED',
        'mantenimiento',
        ['dashboard', 'admin'],
        `${equipmentCode} actualizado a estado "${payload.status}"`
      );
    }
    return res;
  },

  async addIntervention(
    equipmentId: string,
    equipmentCode: string,
    payload: {
      category: InterventionCategory;
      title: string;
      description: string;
      measurementsSummary?: string;
    }
  ) {
    const res = await api.addEquipmentIntervention(equipmentId, payload);
    signalBus.emit(
      'MAINTENANCE_UPDATED',
      'mantenimiento',
      ['dashboard', 'admin'],
      `Nueva intervención registrada en ${equipmentCode}: ${payload.title}`
    );
    return res;
  },
};
