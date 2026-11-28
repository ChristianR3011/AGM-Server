import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, BrainCircuit, Package } from 'lucide-react';
import type { MfeMountProps } from '../../shell/mfeRegistry';
import { signalBus } from '../../shell/signalBus';
import type { InventoryMovement, SparePart } from '../../types/agm';
import MlReplenishmentPanel from './components/MlReplenishmentPanel';
import MovementsKardexPanel from './components/MovementsKardexPanel';
import StockCatalogPanel from './components/StockCatalogPanel';
import { INVENTARIO_MANIFEST } from './manifest';
import { inventarioService } from './services/inventarioService';

export default function InventarioApp({
  user,
  navigationContext,
  onConsumeContext,
}: MfeMountProps) {
  const isAdmin = user.role === 'admin';
  const [subView, setSubView] = useState<'catalogo' | 'kardex' | 'pedidos-ml'>(
    navigationContext?.subView || 'catalogo'
  );
  const [parts, setParts] = useState<SparePart[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [queryLatencyMs, setQueryLatencyMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [initialPartId, setInitialPartId] = useState<string | undefined>(navigationContext?.partId);
  const [initialAlertOnly, setInitialAlertOnly] = useState<boolean>(
    Boolean(navigationContext?.alertOnly)
  );
  const [initialOpenCreate, setInitialOpenCreate] = useState<boolean>(
    Boolean(navigationContext?.openCreateModal)
  );

  useEffect(() => {
    if (!navigationContext) return;
    if (navigationContext.subView) setSubView(navigationContext.subView);
    if (navigationContext.partId) setInitialPartId(navigationContext.partId);
    if (navigationContext.alertOnly !== undefined) setInitialAlertOnly(navigationContext.alertOnly);
    if (navigationContext.openCreateModal) setInitialOpenCreate(true);
    onConsumeContext?.();
  }, [navigationContext, onConsumeContext]);

  async function refreshInventory() {
    setLoading(true);
    setError(null);
    try {
      const data = await inventarioService.fetchStockAndMovements();
      setParts(data.parts);
      setQueryLatencyMs(data.queryLatencyMs);
      setMovements(data.movements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando el micro-frontend de inventario.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t0 = performance.now();
    refreshInventory().then(() => {
      signalBus.recordModuleLoadTime(INVENTARIO_MANIFEST.id, performance.now() - t0);
    });

    const unsub = signalBus.subscribe((evt) => {
      if (evt.sourceMfe !== INVENTARIO_MANIFEST.id && (evt.type === 'STOCK_UPDATED' || evt.type === 'MODEL_RETRAINED')) {
        refreshInventory();
      }
    });
    return unsub;
  }, []);

  const mlReplenishmentCount = useMemo(
    () => parts.filter((p) => p.mlAlertLevel === 'critical' || p.mlAlertLevel === 'warning').length,
    [parts]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Almacén Biomédico · {parts.length} SKUs activos · Respuesta en{' '}
            <span className="font-mono tabular-nums">{queryLatencyMs} ms</span>
          </p>
          <h2 className="text-2xl font-semibold text-slate-900 mt-1">
            Inventario de Repuestos e Insumos
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit">
          <button
            type="button"
            onClick={() => setSubView('catalogo')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subView === 'catalogo' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Catálogo y Stock ({parts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('pedidos-ml')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subView === 'pedidos-ml' ? 'bg-white text-sky-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BrainCircuit className="w-3.5 h-3.5 text-sky-700" />
            <span>Pedidos Sugeridos ML ({mlReplenishmentCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('kardex')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subView === 'kardex' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Kardex ({movements.length})</span>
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

      {subView === 'catalogo' ? (
        <StockCatalogPanel
          parts={parts}
          isAdmin={isAdmin}
          loading={loading}
          initialAlertOnly={initialAlertOnly}
          initialOpenCreate={initialOpenCreate}
          onConsumeCreate={() => setInitialOpenCreate(false)}
          onOpenMlSuggestions={() => setSubView('pedidos-ml')}
          onRefresh={refreshInventory}
          onFeedback={setFeedback}
          onError={setError}
        />
      ) : subView === 'pedidos-ml' ? (
        <MlReplenishmentPanel
          isAdmin={isAdmin}
          onRefreshInventory={refreshInventory}
          onFeedback={setFeedback}
          onError={setError}
        />
      ) : (
        <MovementsKardexPanel
          parts={parts}
          movements={movements}
          isAdmin={isAdmin}
          loading={loading}
          initialPartId={initialPartId}
          onRefresh={refreshInventory}
          onFeedback={setFeedback}
          onError={setError}
        />
      )}
    </div>
  );
}
