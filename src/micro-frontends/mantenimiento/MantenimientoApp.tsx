import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Columns3, List, Plus, X } from 'lucide-react';
import type { MfeMountProps } from '../../shell/mfeRegistry';
import { signalBus } from '../../shell/signalBus';
import type { EquipmentStatus, MaintenanceType, MedicalEquipment, SparePart } from '../../types/agm';
import EquipmentQueueList, { getWorkshopAlertInfo } from './components/EquipmentQueueList';
import MaintenanceDetailPanel from './components/MaintenanceDetailPanel';
import { MANTENIMIENTO_MANIFEST } from './manifest';
import { mantenimientoService } from './services/mantenimientoService';

const EQUIPMENT_STATUSES: EquipmentStatus[] = [
  'En Diagnóstico',
  'En Reparación',
  'Esperando Repuesto',
  'Calibrado / Listo',
  'Operativo',
];

const KANBAN_COLUMNS: EquipmentStatus[] = [
  'En Diagnóstico',
  'En Reparación',
  'Esperando Repuesto',
  'Calibrado / Listo',
];

export default function MantenimientoApp({
  navigationContext,
  onConsumeContext,
}: MfeMountProps) {
  const [equipment, setEquipment] = useState<MedicalEquipment[]>([]);
  const [availableParts, setAvailableParts] = useState<SparePart[]>([]);
  const [viewMode, setViewMode] = useState<'split' | 'kanban'>('split');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [selectedId, setSelectedId] = useState<string | null>(navigationContext?.equipmentId || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showAddEq, setShowAddEq] = useState(Boolean(navigationContext?.openCreateModal));
  const [newEqForm, setNewEqForm] = useState({
    name: '',
    brand: '',
    model: '',
    serialNumber: '',
    clientFacility: '',
    maintenanceType: 'Correctivo' as MaintenanceType,
    priority: 'Media' as 'Alta' | 'Media' | 'Baja',
    diagnosisNotes: '',
  });

  useEffect(() => {
    if (!navigationContext) return;
    if (navigationContext.equipmentId) {
      setSelectedId(navigationContext.equipmentId);
      setViewMode('split');
    }
    if (navigationContext.openCreateModal) {
      setShowAddEq(true);
    }
    onConsumeContext?.();
  }, [navigationContext, onConsumeContext]);

  async function refreshWorkspace() {
    setLoading(true);
    setError(null);
    try {
      const data = await mantenimientoService.fetchMaintenanceWorkspace();
      setEquipment(data.equipment);
      setAvailableParts(data.availableParts);
      if (data.equipment.length > 0 && !selectedId) {
        setSelectedId(data.equipment[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando el micro-frontend de mantenimiento.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t0 = performance.now();
    refreshWorkspace().then(() => {
      signalBus.recordModuleLoadTime(MANTENIMIENTO_MANIFEST.id, performance.now() - t0);
    });

    const unsub = signalBus.subscribe((evt) => {
      if (
        evt.sourceMfe !== MANTENIMIENTO_MANIFEST.id &&
        (evt.type === 'STOCK_UPDATED' || evt.type === 'MOVEMENT_LOGGED')
      ) {
        refreshWorkspace();
      }
    });
    return unsub;
  }, []);

  const filteredEquipment = useMemo(
    () => equipment.filter((e) => statusFilter === 'Todos' || e.status === statusFilter),
    [equipment, statusFilter]
  );

  const selectedEquipment = useMemo(
    () => equipment.find((e) => e.id === selectedId) || filteredEquipment[0] || null,
    [equipment, selectedId, filteredEquipment]
  );

  async function handleCreateEquipment(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await mantenimientoService.createEquipmentOrder(newEqForm);
      setShowAddEq(false);
      setNewEqForm({
        name: '',
        brand: '',
        model: '',
        serialNumber: '',
        clientFacility: '',
        maintenanceType: 'Correctivo',
        priority: 'Media',
        diagnosisNotes: '',
      });
      setSelectedId(res.equipment.id);
      setViewMode('split');
      setFeedback(`Equipo médico ${res.equipment.code} ingresado a taller.`);
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo ingresar el equipo.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Taller Biomédico · {equipment.length} órdenes de mantenimiento
          </p>
          <h2 className="text-2xl font-semibold text-slate-900 mt-1">
            Control de Mantenimiento de Equipos Médicos
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap ${
                viewMode === 'split' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Lista y Detalle</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap ${
                viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Tablero Kanban</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAddEq(true)}
            className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Ingresar Equipo</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold underline">
            Cerrar
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {viewMode === 'split' && (
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit">
          {['Todos', ...EQUIPMENT_STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="h-72 bg-white rounded-xl border border-slate-200 animate-pulse" />
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {KANBAN_COLUMNS.map((colStatus) => {
            const colItems = equipment.filter((e) => e.status === colStatus);
            return (
              <div key={colStatus} className="bg-slate-100/80 rounded-xl border border-slate-200 p-3 space-y-3">
                <div className="px-2 py-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">{colStatus}</span>
                  <span className="text-xs font-mono font-semibold text-slate-500">{colItems.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colItems.length === 0 ? (
                    <div className="bg-white/60 rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-400">
                      Sin órdenes en esta columna
                    </div>
                  ) : (
                    colItems.map((eq) => {
                      const done = eq.checklist.filter((c) => c.completed).length;
                      const pct = eq.checklist.length ? Math.round((done / eq.checklist.length) * 100) : 0;
                      const alert = getWorkshopAlertInfo(eq);
                      return (
                        <button
                          key={eq.id}
                          type="button"
                          onClick={() => {
                            setSelectedId(eq.id);
                            setViewMode('split');
                          }}
                          className={`w-full text-left rounded-lg border p-3.5 transition-colors space-y-2 ${
                            alert.isOverdue48h
                              ? 'bg-red-50/70 border-red-300 hover:border-red-500'
                              : 'bg-white border-slate-200 hover:border-sky-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-slate-800">{eq.code}</span>
                            {alert.isOverdue48h ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-semibold font-mono tabular-nums whitespace-nowrap">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span>Alta · {alert.hoursInWorkshop}h</span>
                              </span>
                            ) : (
                              <span
                                className={
                                  eq.priority === 'Alta'
                                    ? 'px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold'
                                    : 'text-slate-500'
                                }
                              >
                                {eq.priority}
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-slate-900 leading-snug">{eq.name}</p>
                          <p className="text-xs text-slate-500 truncate">{eq.clientFacility}</p>
                          <div className="pt-1 flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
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
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <EquipmentQueueList
            equipment={filteredEquipment}
            selectedId={selectedEquipment?.id || null}
            onSelect={(eq) => setSelectedId(eq.id)}
          />
          <MaintenanceDetailPanel
            equipment={selectedEquipment}
            availableParts={availableParts}
            onUpdated={(updated) =>
              setEquipment((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
            }
            onRefreshAll={refreshWorkspace}
            onFeedback={setFeedback}
            onError={setError}
          />
        </div>
      )}

      {/* Slide-Over Drawer: New Equipment Order */}
      <AnimatePresence>
        {showAddEq && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/50"
              onClick={() => setShowAddEq(false)}
            />
            <motion.form
              onSubmit={handleCreateEquipment}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 p-6 flex flex-col justify-between z-10 overflow-y-auto"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                  <h3 className="text-lg font-semibold text-slate-900">
                    Ingresar Equipo Médico a Taller
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddEq(false)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Equipo médico</label>
                    <input
                      required
                      value={newEqForm.name}
                      onChange={(e) => setNewEqForm({ ...newEqForm, name: e.target.value })}
                      placeholder="Ej. Monitor Multiparámetro Mindray"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Marca / Modelo</label>
                    <input
                      required
                      value={newEqForm.brand}
                      onChange={(e) => setNewEqForm({ ...newEqForm, brand: e.target.value })}
                      placeholder="Mindray iPM12"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Número de serie</label>
                    <input
                      required
                      value={newEqForm.serialNumber}
                      onChange={(e) => setNewEqForm({ ...newEqForm, serialNumber: e.target.value })}
                      placeholder="SN-2026-0912"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Clínica / Hospital cliente
                    </label>
                    <input
                      required
                      value={newEqForm.clientFacility}
                      onChange={(e) => setNewEqForm({ ...newEqForm, clientFacility: e.target.value })}
                      placeholder="Clínica San Pablo · Surco"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tipo de mantenimiento
                    </label>
                    <select
                      value={newEqForm.maintenanceType}
                      onChange={(e) =>
                        setNewEqForm({ ...newEqForm, maintenanceType: e.target.value as MaintenanceType })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Correctivo">Correctivo</option>
                      <option value="Preventivo">Preventivo</option>
                      <option value="Calibración">Calibración</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Prioridad</label>
                    <select
                      value={newEqForm.priority}
                      onChange={(e) =>
                        setNewEqForm({ ...newEqForm, priority: e.target.value as 'Alta' | 'Media' | 'Baja' })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Alta">Alta</option>
                      <option value="Media">Media</option>
                      <option value="Baja">Baja</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Falla reportada / Observaciones
                    </label>
                    <textarea
                      rows={3}
                      value={newEqForm.diagnosisNotes}
                      onChange={(e) => setNewEqForm({ ...newEqForm, diagnosisNotes: e.target.value })}
                      placeholder="Descripción técnica inicial..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEq(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                >
                  Crear Orden de Trabajo
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
