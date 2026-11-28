import { useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Package,
  Plus,
  ShieldCheck,
  Stethoscope,
  Wrench,
  X,
} from 'lucide-react';
import type {
  InterventionCategory,
  InterventionHistoryEntry,
  MedicalEquipment,
} from '../../../types/agm';
import { mantenimientoService } from '../services/mantenimientoService';

interface EquipmentTimelineProps {
  equipment: MedicalEquipment;
  onUpdated: (updated: MedicalEquipment) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

type FilterOption = 'Todas' | 'Correctivo' | 'Preventivo' | 'Calibración' | 'Repuesto';

const FILTER_OPTIONS: FilterOption[] = [
  'Todas',
  'Correctivo',
  'Preventivo',
  'Calibración',
  'Repuesto',
];

const INTERVENTION_CATEGORIES: InterventionCategory[] = [
  'Correctivo',
  'Preventivo',
  'Calibración',
  'Diagnóstico',
  'Cierre',
];

function getNodeVisual(category: InterventionCategory) {
  switch (category) {
    case 'Calibración':
      return {
        icon: ShieldCheck,
        ringClass: 'border-emerald-300 text-emerald-700 bg-emerald-50',
        labelClass: 'text-emerald-700',
      };
    case 'Cierre':
      return {
        icon: CheckCircle2,
        ringClass: 'border-emerald-300 text-emerald-700 bg-emerald-50',
        labelClass: 'text-emerald-700',
      };
    case 'Preventivo':
      return {
        icon: ClipboardCheck,
        ringClass: 'border-sky-300 text-sky-700 bg-sky-50',
        labelClass: 'text-sky-700',
      };
    case 'Correctivo':
      return {
        icon: Wrench,
        ringClass: 'border-amber-300 text-amber-700 bg-amber-50',
        labelClass: 'text-amber-700',
      };
    case 'Repuesto':
      return {
        icon: Package,
        ringClass: 'border-indigo-300 text-indigo-700 bg-indigo-50',
        labelClass: 'text-indigo-700',
      };
    case 'Diagnóstico':
      return {
        icon: Stethoscope,
        ringClass: 'border-slate-300 text-slate-700 bg-slate-50',
        labelClass: 'text-slate-700',
      };
    case 'Ingreso':
    default:
      return {
        icon: Activity,
        ringClass: 'border-slate-300 text-slate-700 bg-slate-50',
        labelClass: 'text-slate-700',
      };
  }
}

function formatTimelineDate(iso: string): { dateStr: string; timeStr: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { dateStr: iso.slice(0, 10), timeStr: '' };
  }
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  const hh = String(parsed.getHours()).padStart(2, '0');
  const min = String(parsed.getMinutes()).padStart(2, '0');
  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    timeStr: `${hh}:${min}`,
  };
}

export default function EquipmentTimeline({
  equipment,
  onUpdated,
  onFeedback,
  onError,
}: EquipmentTimelineProps) {
  const [activeFilter, setActiveFilter] = useState<FilterOption>('Todas');
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [category, setCategory] = useState<InterventionCategory>('Correctivo');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [measurementsSummary, setMeasurementsSummary] = useState('');

  const sortedHistory = useMemo<InterventionHistoryEntry[]>(() => {
    const raw = equipment.interventionHistory || [];
    return [...raw].sort((a, b) => b.date.localeCompare(a.date));
  }, [equipment.interventionHistory]);

  const filteredHistory = useMemo(() => {
    if (activeFilter === 'Todas') return sortedHistory;
    return sortedHistory.filter((item) => item.category === activeFilter);
  }, [sortedHistory, activeFilter]);

  const distinctOrdersCount = useMemo(
    () => new Set(sortedHistory.map((h) => h.orderCode)).size,
    [sortedHistory]
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSubmitting(true);
    onError(null);
    try {
      const res = await mantenimientoService.addIntervention(equipment.id, equipment.code, {
        category,
        title: title.trim(),
        description: description.trim(),
        measurementsSummary: measurementsSummary.trim() || undefined,
      });
      onUpdated(res.equipment);
      setTitle('');
      setDescription('');
      setMeasurementsSummary('');
      setShowAddForm(false);
      onFeedback(`Intervención registrada en la línea de tiempo de ${equipment.code}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar la intervención.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div id="equipment-timeline" className="pt-5 border-t border-slate-200 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-700" />
            <h4 className="text-sm font-semibold text-slate-900">
              Línea de Tiempo de Intervenciones
            </h4>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            Serie {equipment.serialNumber} · {sortedHistory.length} eventos en {distinctOrdersCount}{' '}
            {distinctOrdersCount === 1 ? 'orden' : 'órdenes'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
        >
          {showAddForm ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>Cancelar</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar Intervención</span>
            </>
          )}
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo de intervención
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InterventionCategory)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
              >
                {INTERVENTION_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Título breve de la acción
              </label>
              <input
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Calibración con analizador Fluke ProSim 8"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detalle técnico realizado
            </label>
            <textarea
              required
              minLength={3}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe hallazgos, pruebas eléctricas, ajustes o verificación funcional..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mediciones metrológicas (opcional)
              </label>
              <input
                value={measurementsSummary}
                onChange={(e) => setMeasurementsSummary(e.target.value)}
                placeholder="Ej. Fuga eléctrica 16 µA · SpO2 ±1%"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
            >
              {submitting ? 'Guardando...' : 'Agregar al Historial'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => setActiveFilter(opt)}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeFilter === opt
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>

      {filteredHistory.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
          No hay intervenciones registradas bajo el filtro "{activeFilter}" para este equipo.
        </div>
      ) : (
        <div className="relative pl-10 space-y-4">
          {/* Vertical timeline spine */}
          <div
            aria-hidden="true"
            className="absolute left-[15px] top-2 bottom-2 w-px bg-slate-200"
          />

          {filteredHistory.map((entry, index) => {
            const visual = getNodeVisual(entry.category);
            const Icon = visual.icon;
            const { dateStr, timeStr } = formatTimelineDate(entry.date);
            const isCurrentOrder = entry.orderCode === equipment.code;
            const isLatest = index === 0 && activeFilter === 'Todas';

            return (
              <div key={entry.id} className="relative">
                {/* Timeline circular marker */}
                <div
                  className={`absolute -left-10 top-3 w-8 h-8 rounded-full border flex items-center justify-center ${visual.ringClass}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono tabular-nums font-semibold text-slate-800">
                        {dateStr}
                      </span>
                      {timeStr && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{timeStr}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-slate-700">
                        {entry.orderCode}
                      </span>
                      <span className="text-slate-400">
                        ({isCurrentOrder ? 'Orden actual' : 'Orden previa'})
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 font-medium">
                      <span className={visual.labelClass}>{entry.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-600">Estado: {entry.statusAfter}</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h5 className="text-sm font-semibold text-slate-900">
                        {entry.title}
                      </h5>
                      {isLatest && (
                        <span className="text-[11px] font-semibold text-sky-700">
                          Último evento
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Responsable: {entry.technicianName}
                    </p>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-700">
                    {entry.description}
                  </p>

                  {entry.measurementsSummary && (
                    <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums text-slate-700">
                      Mediciones: {entry.measurementsSummary}
                    </div>
                  )}

                  {entry.partsUsed && entry.partsUsed.length > 0 && (
                    <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="font-semibold text-slate-700">Repuestos:</span>
                      {entry.partsUsed.map((part, pIdx) => (
                        <span key={pIdx} className="font-mono tabular-nums">
                          {part.quantity}x {part.partCode} ({part.partName})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
