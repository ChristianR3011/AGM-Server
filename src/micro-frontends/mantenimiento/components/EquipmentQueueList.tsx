import { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Search } from 'lucide-react';
import type { MedicalEquipment } from '../../../types/agm';

export interface WorkshopAlertInfo {
  hoursInWorkshop: number;
  daysLabel: string;
  isHighPriority: boolean;
  isOverdue48h: boolean;
}

export function getWorkshopAlertInfo(eq: MedicalEquipment): WorkshopAlertInfo {
  const intakeEntry = eq.interventionHistory?.find((h) => h.category === 'Ingreso');
  const startMs = intakeEntry
    ? Date.parse(intakeEntry.date)
    : Date.parse(`${eq.intakeDate}T00:00:00`);
  const hoursInWorkshop = Number.isFinite(startMs)
    ? Math.max(0, Math.floor((Date.now() - startMs) / 3600000))
    : 0;
  const isActiveInWorkshop =
    eq.status !== 'Operativo' && eq.status !== 'Calibrado / Listo';
  const isHighPriority = eq.priority === 'Alta';
  const isOverdue48h = isActiveInWorkshop && isHighPriority && hoursInWorkshop > 48;

  const days = Math.floor(hoursInWorkshop / 24);
  const remHours = hoursInWorkshop % 24;
  const daysLabel = days >= 1 ? `${days}d ${remHours}h` : `${hoursInWorkshop}h`;

  return {
    hoursInWorkshop,
    daysLabel,
    isHighPriority,
    isOverdue48h,
  };
}

interface EquipmentQueueListProps {
  equipment: MedicalEquipment[];
  selectedId: string | null;
  onSelect: (eq: MedicalEquipment) => void;
}

export default function EquipmentQueueList({
  equipment,
  selectedId,
  onSelect,
}: EquipmentQueueListProps) {
  const [search, setSearch] = useState('');
  const [onlyOverdueAlerts, setOnlyOverdueAlerts] = useState(false);

  const enriched = useMemo(
    () =>
      equipment.map((eq) => ({
        eq,
        alert: getWorkshopAlertInfo(eq),
      })),
    [equipment]
  );

  const overdueCount = useMemo(
    () => enriched.filter((item) => item.alert.isOverdue48h).length,
    [enriched]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ eq, alert }) => {
      if (onlyOverdueAlerts && !alert.isOverdue48h) return false;
      if (!q) return true;
      return (
        eq.code.toLowerCase().includes(q) ||
        eq.name.toLowerCase().includes(q) ||
        eq.clientFacility.toLowerCase().includes(q) ||
        eq.serialNumber.toLowerCase().includes(q)
      );
    });
  }, [enriched, search, onlyOverdueAlerts]);

  return (
    <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="p-3 border-b border-slate-200 bg-slate-50/70 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar orden, equipo, serie o clínica..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyOverdueAlerts((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              onlyOverdueAlerts
                ? 'bg-red-600 border-red-600 text-white'
                : overdueCount > 0
                  ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                  : 'bg-white border-slate-200 text-slate-500'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="font-mono tabular-nums">&gt;48h ({overdueCount})</span>
          </button>
        </div>

        {overdueCount > 0 && (
          <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span>
                {overdueCount} {overdueCount === 1 ? 'orden crítica supera' : 'órdenes críticas superan'} 48h en taller
              </span>
            </span>
            {onlyOverdueAlerts && (
              <button
                type="button"
                onClick={() => setOnlyOverdueAlerts(false)}
                className="font-semibold underline text-red-700 whitespace-nowrap"
              >
                Ver todas
              </button>
            )}
          </div>
        )}
      </div>

      <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
        {filtered.map(({ eq, alert }) => {
          const isSelected = selectedId === eq.id;
          const done = eq.checklist.filter((c) => c.completed).length;
          const pct = eq.checklist.length ? Math.round((done / eq.checklist.length) * 100) : 0;

          const rowSurface = isSelected
            ? alert.isOverdue48h
              ? 'bg-red-50/90'
              : 'bg-sky-50'
            : alert.isOverdue48h
              ? 'bg-red-50/40 hover:bg-red-50/70'
              : 'hover:bg-slate-50';

          return (
            <button
              key={eq.id}
              type="button"
              onClick={() => onSelect(eq)}
              className={`w-full text-left px-5 py-4 transition-colors ${rowSurface}`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-semibold text-slate-800">{eq.code}</span>
                  {alert.isOverdue48h ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-semibold font-mono tabular-nums whitespace-nowrap">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Alta · {alert.hoursInWorkshop}h (&gt;48h)</span>
                    </span>
                  ) : eq.priority === 'Alta' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold whitespace-nowrap">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>Prioridad Alta · {alert.daysLabel}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium whitespace-nowrap">
                      {eq.priority}
                    </span>
                  )}
                </div>

                <span
                  className={`font-semibold whitespace-nowrap shrink-0 ${
                    eq.status === 'Esperando Repuesto'
                      ? 'text-red-700'
                      : eq.status === 'Operativo' || eq.status === 'Calibrado / Listo'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                  }`}
                >
                  {eq.status}
                </span>
              </div>

              <p className="text-sm font-semibold text-slate-900 mt-1.5">{eq.name}</p>
              <p className="text-xs text-slate-600 mt-0.5">
                {eq.clientFacility} · {eq.maintenanceType}
              </p>

              <div className="mt-2.5 flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      alert.isOverdue48h ? 'bg-red-600' : 'bg-sky-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {done}/{eq.checklist.length}
                </span>
              </div>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            No hay equipos médicos que coincidan con el filtro.
          </div>
        )}
      </div>
    </div>
  );
}
