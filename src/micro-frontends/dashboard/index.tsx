import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ClipboardList,
  Package,
  Plus,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import { api } from '../../api/client';
import type { MfeMountProps } from '../../shell/mfeRegistry';
import { signalBus } from '../../shell/signalBus';
import type { InventoryMovement, MLInsightsPayload, MedicalEquipment, SparePart } from '../../types/agm';

export default function DashboardMicroFrontend({ user, onNavigate }: MfeMountProps) {
  const isAdmin = user.role === 'admin';
  const [parts, setParts] = useState<SparePart[]>([]);
  const [equipment, setEquipment] = useState<MedicalEquipment[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [mlInsights, setMlInsights] = useState<MLInsightsPayload | null>(null);
  const [workerCount, setWorkerCount] = useState<number | null>(null);
  const [queryMs, setQueryMs] = useState<number>(0);
  const [eqStageFilter, setEqStageFilter] = useState<'activos' | 'espera' | 'listos'>('activos');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadDashboardData() {
    setLoading(true);
    setError(null);
    try {
      const [invRes, eqRes, mvRes] = await Promise.all([
        api.getInventory(),
        api.getEquipment(),
        api.getMovements(),
      ]);
      setParts(invRes.parts);
      setQueryMs(invRes.queryLatencyMs);
      setEquipment(eqRes.equipment);
      setMovements(mvRes.movements);

      if (isAdmin) {
        const [mlRes, usersRes] = await Promise.all([api.getMLInsights(), api.getUsers()]);
        setMlInsights(mlRes.insights);
        setWorkerCount(usersRes.users.filter((u) => u.role === 'worker').length);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando resumen operativo.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const start = performance.now();
    loadDashboardData().then(() => {
      signalBus.recordModuleLoadTime('dashboard', performance.now() - start);
    });
    const unsub = signalBus.subscribe((evt) => {
      if (evt.type === 'STOCK_UPDATED' || evt.type === 'MAINTENANCE_UPDATED' || evt.type === 'MODEL_RETRAINED') {
        loadDashboardData();
      }
    });
    return unsub;
  }, [isAdmin]);

  const criticalParts = useMemo(() => parts.filter((p) => p.mlAlertLevel === 'critical'), [parts]);
  const warningParts = useMemo(() => parts.filter((p) => p.mlAlertLevel === 'warning'), [parts]);
  const activeEquipment = useMemo(
    () =>
      equipment.filter(
        (e) => e.status === 'En Diagnóstico' || e.status === 'En Reparación' || e.status === 'Esperando Repuesto'
      ),
    [equipment]
  );
  const waitingEquipment = useMemo(
    () => equipment.filter((e) => e.status === 'Esperando Repuesto'),
    [equipment]
  );
  const readyEquipment = useMemo(
    () => equipment.filter((e) => e.status === 'Operativo' || e.status === 'Calibrado / Listo'),
    [equipment]
  );

  const visibleEquipment = useMemo(() => {
    if (eqStageFilter === 'espera') return waitingEquipment;
    if (eqStageFilter === 'listos') return readyEquipment;
    return activeEquipment;
  }, [eqStageFilter, activeEquipment, waitingEquipment, readyEquipment]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-white rounded-xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
        {error}
      </div>
    );
  }

  const totalValuationSoles = parts.reduce((acc, p) => acc + p.stock * (p.unitCostSoles || 0), 0);
  const healthyStockPct = parts.length
    ? Math.round((parts.filter((p) => p.mlAlertLevel === 'nominal').length / parts.length) * 100)
    : 0;
  const activeRatioPct = equipment.length
    ? Math.round((activeEquipment.length / equipment.length) * 100)
    : 0;

  return (
    <div className="space-y-8">
      {/* Header + Quick Action Bar */}
      <div className="flex flex-col gap-5 pb-6 border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {isAdmin ? 'Dirección de Operaciones · Control Global' : `Taller Biomédico y Almacén · ${user.specialty}`}
            </p>
            <h2 className="text-2xl font-semibold text-slate-900 mt-1">
              {isAdmin ? 'Panel Ejecutivo de Inventario y Mantenimiento' : `Mesa de Trabajo · ${user.fullName}`}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {isAdmin
                ? 'Supervisa stock crítico, órdenes biomédicas, pronósticos Random Forest y cuentas de tu equipo.'
                : 'Accede en un clic a tus equipos asignados, salidas rápidas de repuestos y ubicaciones en estante.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('mantenimiento', { openCreateModal: true })}
              className={`px-4 py-2 rounded-lg text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                isAdmin ? 'bg-sky-700 hover:bg-sky-800' : 'bg-teal-700 hover:bg-teal-800'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Ingresar Equipo</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate('inventario', { subView: 'catalogo', openCreateModal: true })}
                className="px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Package className="w-4 h-4" />
                <span>Nuevo Repuesto</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('inventario', { subView: 'kardex' })}
                className="px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Package className="w-4 h-4" />
                <span>Registrar Salida</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {isAdmin && workerCount === 0 && (
        <div className="p-5 bg-sky-50 border border-sky-200 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Crea accesos independientes para tus técnicos y almaceneros
            </h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Aún no hay cuentas de trabajadores registradas. Crea sus credenciales para que operen inventario y
              mantenimiento desde su propio panel.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Crear Trabajador</span>
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('mantenimiento')}
          className="text-left bg-white hover:border-slate-300 rounded-xl border border-slate-200 p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Equipos en Taller</span>
            <Wrench className="w-4 h-4 text-sky-700" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {activeEquipment.length}
          </p>
          <div className="mt-3 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-sky-600 rounded-full" style={{ width: `${activeRatioPct}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {readyEquipment.length} listos · {equipment.length} órdenes totales
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventario', { subView: 'catalogo', alertOnly: true })}
          className="text-left bg-white hover:border-slate-300 rounded-xl border border-slate-200 p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Alertas de Stock ML</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {criticalParts.length + warningParts.length}
          </p>
          <div className="mt-3 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${healthyStockPct}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-600">
            <span className="text-red-700 font-semibold">{criticalParts.length} críticos</span> ·{' '}
            <span>{warningParts.length} en reorden</span>
          </p>
        </button>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => onNavigate('inventario', { subView: 'catalogo' })}
            className="text-left bg-white hover:border-slate-300 rounded-xl border border-slate-200 p-5 transition-colors"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Valorización de Stock</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              S/ {totalValuationSoles.toLocaleString('es-PE')}
            </p>
            <div className="mt-3 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-600 rounded-full" style={{ width: '100%' }} />
            </div>
            <p className="mt-2 text-xs text-slate-600">
              {parts.reduce((a, p) => a + p.stock, 0)} uds en {parts.length} SKUs
            </p>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('inventario', { subView: 'catalogo' })}
            className="text-left bg-white hover:border-slate-300 rounded-xl border border-slate-200 p-5 transition-colors"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Stock Disponible</span>
              <CheckCircle2 className="w-4 h-4 text-teal-700" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {parts.filter((p) => p.stock > 0).length}/{parts.length}
            </p>
            <div className="mt-3 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-600 rounded-full"
                style={{
                  width: `${parts.length ? Math.round((parts.filter((p) => p.stock > 0).length / parts.length) * 100) : 0}%`,
                }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Consulta en <span className="font-mono tabular-nums">{queryMs} ms</span>
            </p>
          </button>
        )}

        {isAdmin && mlInsights ? (
          <button
            type="button"
            onClick={() => onNavigate('prediccion-ml')}
            className="text-left bg-white hover:border-slate-300 rounded-xl border border-slate-200 p-5 transition-colors"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Precisión {mlInsights.selectedAlgorithm}</span>
              <BrainCircuit className="w-4 h-4 text-sky-700" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {mlInsights.randomForestMetrics.accuracyPct}%
            </p>
            <div className="mt-3 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-700 rounded-full"
                style={{ width: `${Math.min(100, mlInsights.randomForestMetrics.accuracyPct)}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
              RMSE {mlInsights.randomForestMetrics.rmse} · {mlInsights.flaggedMovements.length} anomalías
            </p>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('inventario', { subView: 'kardex' })}
            className="text-left bg-white hover:border-slate-300 rounded-xl border border-slate-200 p-5 transition-colors"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Kardex Reciente</span>
              <ClipboardList className="w-4 h-4 text-slate-600" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {movements.slice(0, 30).length}
            </p>
            <div className="mt-3 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-slate-700 rounded-full" style={{ width: '100%' }} />
            </div>
            <p className="mt-2 text-xs text-slate-600">Últimos movimientos sincronizados</p>
          </button>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Cola de Equipos Médicos
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Haz clic en cualquier orden para abrir su checklist y repuestos
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit">
              <button
                type="button"
                onClick={() => setEqStageFilter('activos')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  eqStageFilter === 'activos' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                En Taller ({activeEquipment.length})
              </button>
              <button
                type="button"
                onClick={() => setEqStageFilter('espera')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  eqStageFilter === 'espera' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Sin Repuesto ({waitingEquipment.length})
              </button>
              <button
                type="button"
                onClick={() => setEqStageFilter('listos')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  eqStageFilter === 'listos' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Listos ({readyEquipment.length})
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {visibleEquipment.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-slate-500">
                No hay equipos en esta etapa operativa.
              </div>
            ) : (
              visibleEquipment.slice(0, 6).map((eq) => {
                const completedSteps = eq.checklist.filter((c) => c.completed).length;
                const progressPct = eq.checklist.length
                  ? Math.round((completedSteps / eq.checklist.length) * 100)
                  : 0;
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => onNavigate('mantenimiento', { equipmentId: eq.id })}
                    className="w-full text-left px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-800">{eq.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{eq.maintenanceType}</span>
                        <span aria-hidden="true">·</span>
                        <span>Prioridad {eq.priority}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">{eq.name}</p>
                      <p className="text-xs text-slate-600 truncate">
                        {eq.clientFacility} · {eq.assignedWorkerName}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right min-w-[120px]">
                        <span
                          className={`text-xs font-semibold ${
                            eq.status === 'Esperando Repuesto'
                              ? 'text-red-700'
                              : eq.status === 'Operativo' || eq.status === 'Calibrado / Listo'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {eq.status}
                        </span>
                        <div className="mt-1.5 flex items-center justify-end gap-2">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-sky-600 rounded-full"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <span className="text-xs text-slate-500 font-mono tabular-nums">
                            {completedSteps}/{eq.checklist.length}
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Repuestos Prioritarios para Reposición
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Clic en un ítem para registrar entrada o salida directa
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventario', { subView: 'catalogo', alertOnly: true })}
              className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Ver todos</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {[...criticalParts, ...warningParts].slice(0, 5).map((part) => (
              <button
                key={part.id}
                type="button"
                onClick={() => onNavigate('inventario', { subView: 'kardex', partId: part.id })}
                className="w-full text-left px-6 py-4 flex items-start justify-between gap-4 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-700">{part.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{part.location}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 truncate mt-0.5">{part.name}</p>
                  <p
                    className={`text-xs font-medium mt-1 ${
                      part.mlAlertLevel === 'critical' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {part.mlAlertMessage}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                    {part.stock} uds
                  </p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    Demanda ~{part.mlForecastNext30d}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
