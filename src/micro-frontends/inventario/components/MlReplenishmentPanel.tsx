import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import type { ReplenishmentSuggestion, ReplenishmentSuggestionsPayload } from '../../../types/agm';
import { mlPredictionService } from '../../prediccion-ml/services/mlPredictionService';
import { inventarioService } from '../services/inventarioService';

interface MlReplenishmentPanelProps {
  isAdmin: boolean;
  onRefreshInventory: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const HORIZON_OPTIONS = [15, 30, 60, 90] as const;

export default function MlReplenishmentPanel({
  isAdmin,
  onRefreshInventory,
  onFeedback,
  onError,
}: MlReplenishmentPanelProps) {
  const [horizonDays, setHorizonDays] = useState<number>(30);
  const [includePreventive, setIncludePreventive] = useState(false);
  const [data, setData] = useState<ReplenishmentSuggestionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, number>>({});
  const [orderingPartId, setOrderingPartId] = useState<string | null>(null);

  async function loadSuggestions(nextHorizon = horizonDays, nextPreventive = includePreventive) {
    setLoading(true);
    onError(null);
    try {
      const result = await mlPredictionService.fetchReplenishmentSuggestions(
        nextHorizon,
        nextPreventive
      );
      setData(result);
      const drafts: Record<string, number> = {};
      for (const s of result.suggestions) {
        drafts[s.partId] = s.recommendedOrderQty;
      }
      setQtyDrafts(drafts);
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'No se pudieron obtener las sugerencias de pedido desde el servicio ML.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSuggestions(horizonDays, includePreventive);
  }, [horizonDays, includePreventive]);

  async function handleConfirmOrder(suggestion: ReplenishmentSuggestion) {
    const qty = Math.max(1, Math.round(qtyDrafts[suggestion.partId] || suggestion.recommendedOrderQty));
    setOrderingPartId(suggestion.partId);
    onError(null);
    try {
      const res = await inventarioService.registerMovement({
        partId: suggestion.partId,
        type: 'Ingreso',
        quantity: qty,
        projectOrClient: suggestion.supplier,
        notes: `Reposición automática sugerida por ML (${data?.algorithm || 'Random Forest'} · ${
          data?.modelVersion || 'ML'
        })`,
      });
      onFeedback(
        `Ingreso registrado para ${suggestion.partCode} (+${qty} uds de ${suggestion.supplier}). Stock actual: ${res.updatedStock} uds.`
      );
      await Promise.all([
        onRefreshInventory(),
        loadSuggestions(horizonDays, includePreventive),
      ]);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar el pedido sugerido.');
    } finally {
      setOrderingPartId(null);
    }
  }

  function handleExportPurchaseCsv() {
    if (!data || data.suggestions.length === 0) return;
    const escapeCell = (v: string | number) => {
      const raw = String(v);
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = [
      'sku',
      'repuesto',
      'proveedor',
      'lead_time_dias',
      'stock_actual',
      'consumo_mensual_prom',
      `demanda_ml_${data.horizonDays}d`,
      'cantidad_pedir',
      'urgencia',
      ...(isAdmin ? ['costo_estimado_soles'] : []),
    ];
    const rows = data.suggestions.map((s) => {
      const qty = Math.max(1, Math.round(qtyDrafts[s.partId] || s.recommendedOrderQty));
      const cost = isAdmin ? Number(((s.unitCostSoles || 0) * qty).toFixed(2)) : undefined;
      return [
        escapeCell(s.partCode),
        escapeCell(s.partName),
        escapeCell(s.supplier),
        escapeCell(s.leadTimeDays),
        escapeCell(s.currentStock),
        escapeCell(s.avgMonthlyConsumption),
        escapeCell(s.predictedDemandHorizon),
        escapeCell(qty),
        escapeCell(s.urgency),
        ...(isAdmin ? [escapeCell(cost ?? 0)] : []),
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agm_pedidos_sugeridos_ml_${data.horizonDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-sky-700 font-semibold">
            <BrainCircuit className="w-4 h-4" />
            <span>Servicio ML de Predicción ({data?.algorithm || 'Random Forest'})</span>
            {data?.modelVersion && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-500">{data.modelVersion}</span>
              </>
            )}
          </div>
          <h3 className="text-base font-semibold text-slate-900 mt-1">
            Sugerencias Automáticas de Pedido según Ritmo de Consumo Histórico
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Calculado con series históricas de salidas válidas, tiempos de entrega por proveedor (lead time) y EOQ óptimo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {HORIZON_OPTIONS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setHorizonDays(days)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md font-mono tabular-nums whitespace-nowrap ${
                  horizonDays === days
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {days}d
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIncludePreventive((prev) => !prev)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
              includePreventive
                ? 'bg-sky-50 border-sky-300 text-sky-800'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {includePreventive ? 'Incluye Preventivos' : 'Solo Críticos y Reorden'}
          </button>

          <button
            type="button"
            onClick={() => loadSuggestions(horizonDays, includePreventive)}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Recalcular</span>
          </button>

          {data && data.suggestions.length > 0 && (
            <button
              type="button"
              onClick={handleExportPurchaseCsv}
              className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Orden CSV</span>
            </button>
          )}
        </div>
      </div>

      {data && (
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} gap-4`}>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Reposición Inmediata</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-red-700 mt-1">
              {data.criticalCount}
            </p>
            <p className="text-xs text-slate-500 mt-1">SKUs con riesgo de quiebre antes de entrega</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">En Punto de Reorden</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-amber-700 mt-1">
              {data.upcomingCount}
            </p>
            <p className="text-xs text-slate-500 mt-1">SKUs por debajo de cobertura {data.horizonDays}d</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Unidades Sugeridas</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {data.totalSuggestedUnits} uds
            </p>
            <p className="text-xs text-slate-500 mt-1">Total calculado por demanda + EOQ</p>
          </div>
          {isAdmin && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Inversión Estimada</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-sky-700 mt-1">
                S/ {(data.totalEstimatedCostSoles || 0).toLocaleString('es-PE')}
              </p>
              <p className="text-xs text-slate-500 mt-1">Valorizado al costo unitario vigente</p>
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
              <th className="py-3 px-4">Repuesto y Proveedor</th>
              <th className="py-3 px-4 text-right">Stock / Reorden</th>
              <th className="py-3 px-4 text-right">Consumo Histórico</th>
              <th className="py-3 px-4 text-right">Demanda ML ({horizonDays}d)</th>
              <th className="py-3 px-4">Diagnóstico ML</th>
              <th className="py-3 px-4 text-right">Cantidad a Pedir</th>
              <th className="py-3 px-4 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-500">
                  Analizando ritmo de consumo histórico con el servicio ML...
                </td>
              </tr>
            ) : !data || data.suggestions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-500">
                  No hay pedidos urgentes requeridos para el horizonte de {horizonDays} días. Activa "Incluye Preventivos" para planificar reposición anticipada.
                </td>
              </tr>
            ) : (
              data.suggestions.map((s) => {
                const draftQty = qtyDrafts[s.partId] ?? s.recommendedOrderQty;
                const isOrdering = orderingPartId === s.partId;
                const trendSign = s.consumptionTrendPct > 0 ? '+' : '';

                return (
                  <tr key={s.partId} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">{s.partCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{s.category}</span>
                      </div>
                      <p className="font-medium text-slate-900 mt-0.5">{s.partName}</p>
                      <p className="text-xs text-slate-500">
                        {s.supplier} · Lead time{' '}
                        <span className="font-mono tabular-nums">{s.leadTimeDays}d</span>
                      </p>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <p className="font-semibold text-slate-900">{s.currentStock} uds</p>
                      <p className="text-xs text-slate-500">Reorden {s.reorderPoint} uds</p>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <p className="font-semibold text-slate-900">{s.avgMonthlyConsumption} uds/mes</p>
                      <p className="text-xs text-slate-500">
                        Últ. mes: {s.recent30dConsumption} ({trendSign}
                        {s.consumptionTrendPct}%)
                      </p>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <p className="font-semibold text-sky-700">{s.predictedDemandHorizon} uds</p>
                      <p className="text-xs text-slate-500">Confianza {s.confidencePct}%</p>
                    </td>

                    <td className="py-3.5 px-4">
                      <div
                        className={`text-xs font-semibold flex items-center gap-1.5 ${
                          s.urgency === 'Inmediata'
                            ? 'text-red-700'
                            : s.urgency === 'Próxima'
                              ? 'text-amber-700'
                              : 'text-sky-700'
                        }`}
                      >
                        {s.urgency === 'Inmediata' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ) : s.urgency === 'Próxima' ? (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{s.urgency}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 max-w-xs">{s.reason}</p>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={draftQty}
                        onChange={(e) =>
                          setQtyDrafts((prev) => ({
                            ...prev,
                            [s.partId]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-20 px-2.5 py-1.5 text-sm text-right rounded-lg border border-slate-300 font-mono tabular-nums font-semibold"
                      />
                      {isAdmin && s.unitCostSoles !== undefined && (
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                          Est. S/ {(s.unitCostSoles * draftQty).toLocaleString('es-PE')}
                        </p>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isOrdering}
                        onClick={() => handleConfirmOrder(s)}
                        className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>{isOrdering ? 'Registrando...' : 'Recepcionar Pedido'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
