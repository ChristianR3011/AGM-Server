import { useEffect, useState, type FormEvent } from 'react';
import { CheckSquare, Clock, Square, Stethoscope, Wrench } from 'lucide-react';
import type { EquipmentStatus, MedicalEquipment, SparePart } from '../../../types/agm';
import { mantenimientoService } from '../services/mantenimientoService';
import EquipmentTimeline from './EquipmentTimeline';

const EQUIPMENT_STATUSES: EquipmentStatus[] = [
  'En Diagnóstico',
  'En Reparación',
  'Esperando Repuesto',
  'Calibrado / Listo',
  'Operativo',
];

interface MaintenanceDetailPanelProps {
  equipment: MedicalEquipment | null;
  availableParts: SparePart[];
  onUpdated: (updated: MedicalEquipment) => void;
  onRefreshAll: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export default function MaintenanceDetailPanel({
  equipment,
  availableParts,
  onUpdated,
  onRefreshAll,
  onFeedback,
  onError,
}: MaintenanceDetailPanelProps) {
  const [notesDraft, setNotesDraft] = useState(equipment?.diagnosisNotes || '');
  const [consumePartId, setConsumePartId] = useState(availableParts[0]?.id || '');
  const [consumeQty, setConsumeQty] = useState(1);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNotesDraft(equipment?.diagnosisNotes || '');
  }, [equipment?.id, equipment?.diagnosisNotes]);

  useEffect(() => {
    if (!consumePartId && availableParts.length > 0) {
      setConsumePartId(availableParts[0].id);
    }
  }, [availableParts, consumePartId]);

  if (!equipment) {
    return (
      <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        Selecciona un equipo médico de la cola para gestionar su protocolo de mantenimiento.
      </div>
    );
  }

  const completedSteps = equipment.checklist.filter((s) => s.completed).length;
  const progressPct = equipment.checklist.length
    ? Math.round((completedSteps / equipment.checklist.length) * 100)
    : 0;

  async function handleStatusOrNotes(status: EquipmentStatus) {
    if (!equipment) return;
    setSaving(true);
    onError(null);
    try {
      const res = await mantenimientoService.updateOrder(equipment.id, equipment.code, {
        status,
        diagnosisNotes: notesDraft,
      });
      onUpdated(res.equipment);
      onFeedback(`Orden ${equipment.code} actualizada a estado "${status}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al actualizar estado.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleChecklist(stepId: string) {
    if (!equipment) return;
    const updatedChecklist = equipment.checklist.map((step) =>
      step.id === stepId ? { ...step, completed: !step.completed } : step
    );
    setSaving(true);
    onError(null);
    try {
      const res = await mantenimientoService.updateOrder(equipment.id, equipment.code, {
        checklist: updatedChecklist,
      });
      onUpdated(res.equipment);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al actualizar checklist.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConsumePart(e: FormEvent) {
    e.preventDefault();
    if (!equipment || !consumePartId) return;
    setSaving(true);
    onError(null);
    try {
      const res = await mantenimientoService.updateOrder(equipment.id, equipment.code, {
        diagnosisNotes: notesDraft,
        consumePart: { partId: consumePartId, quantity: consumeQty },
      });
      onUpdated(res.equipment);
      onFeedback(
        `Repuesto descontado y vinculado a ${equipment.code}.${
          res.movement?.isAnomaly ? ' Alerta ML: consumo atípico detectado.' : ''
        }`
      );
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo asignar el repuesto.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-6">
      <div className="pb-4 border-b border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Stethoscope className="w-4 h-4 text-sky-700" />
              <span className="font-mono font-semibold text-slate-800">{equipment.code}</span>
              <span aria-hidden="true">·</span>
              <span>Serie {equipment.serialNumber}</span>
              <span aria-hidden="true">·</span>
              <span>Entrega est. {equipment.estimatedDelivery}</span>
            </div>
            <h3 className="text-xl font-semibold text-slate-900 mt-1">{equipment.name}</h3>
            <p className="text-sm text-slate-600">
              {equipment.clientFacility} · Responsable: {equipment.assignedWorkerName}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              document.getElementById('equipment-timeline')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Clock className="w-3.5 h-3.5 text-sky-700" />
            <span>Historial ({equipment.interventionHistory?.length || 0})</span>
          </button>
        </div>

        {/* Interactive 1-Click Stage Pipeline */}
        <div>
          <p className="text-xs font-medium text-slate-500 mb-2">Cambiar etapa en 1 clic</p>
          <div className="flex flex-wrap gap-1.5">
            {EQUIPMENT_STATUSES.map((st) => {
              const isCurrent = equipment.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={saving || isCurrent}
                  onClick={() => handleStatusOrNotes(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-slate-900">
            Protocolo de Mantenimiento Biomédico
          </h4>
          <span className="text-xs font-mono tabular-nums font-semibold text-sky-700">
            {completedSteps}/{equipment.checklist.length} pasos ({progressPct}%)
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-3">
          <div
            className="h-full bg-emerald-600 rounded-full transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="space-y-2">
          {equipment.checklist.map((step) => (
            <button
              key={step.id}
              type="button"
              disabled={saving}
              onClick={() => handleToggleChecklist(step.id)}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-left transition-colors"
            >
              {step.completed ? (
                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span className={`text-sm ${step.completed ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                {step.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm font-semibold text-slate-900 mb-1.5">
          Diagnóstico y Notas Técnicas
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <textarea
            rows={2}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => handleStatusOrNotes(equipment.status)}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap self-end"
          >
            Guardar Notas
          </button>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200">
        <h4 className="text-sm font-semibold text-slate-900 mb-2">
          Descontar Repuesto para esta Orden
        </h4>
        <form onSubmit={handleConsumePart} className="flex flex-col sm:flex-row gap-2">
          <select
            value={consumePartId}
            onChange={(e) => setConsumePartId(e.target.value)}
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
          >
            {availableParts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name} (Stock: {p.stock})
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={20}
            value={consumeQty}
            onChange={(e) => setConsumeQty(Number(e.target.value))}
            className="w-24 px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Descontar</span>
          </button>
        </form>

        {equipment.consumedParts.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold text-slate-500 mb-1.5">Repuestos instalados en esta orden</p>
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {equipment.consumedParts.map((cp, idx) => (
                <li key={idx} className="px-3.5 py-2 text-xs flex items-center justify-between text-slate-700">
                  <span>
                    <span className="font-mono font-semibold text-slate-900">{cp.partCode}</span> · {cp.partName}
                  </span>
                  <span className="font-mono tabular-nums font-semibold">
                    {cp.quantity} ud(s) · {cp.date}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <EquipmentTimeline
        equipment={equipment}
        onUpdated={onUpdated}
        onFeedback={onFeedback}
        onError={onError}
      />
    </div>
  );
}
