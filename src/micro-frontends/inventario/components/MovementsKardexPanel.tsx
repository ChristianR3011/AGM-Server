import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Search, SlidersHorizontal } from 'lucide-react';
import type { InventoryMovement, MovementType, SparePart } from '../../../types/agm';
import { inventarioService } from '../services/inventarioService';

interface MovementsKardexPanelProps {
  parts: SparePart[];
  movements: InventoryMovement[];
  isAdmin: boolean;
  loading: boolean;
  initialPartId?: string;
  onRefresh: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export default function MovementsKardexPanel({
  parts,
  movements,
  isAdmin,
  loading,
  initialPartId,
  onRefresh,
  onFeedback,
  onError,
}: MovementsKardexPanelProps) {
  const [partId, setPartId] = useState(initialPartId || parts[0]?.id || '');
  const [type, setType] = useState<MovementType>('Salida');
  const [quantity, setQuantity] = useState(1);
  const [projectOrClient, setProjectOrClient] = useState('');
  const [maintenanceOrderCode, setMaintenanceOrderCode] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Todos' | MovementType | 'Anomalías'>('Todos');

  useEffect(() => {
    if (initialPartId) {
      setPartId(initialPartId);
    }
  }, [initialPartId]);

  const activePartId = partId || parts[0]?.id || '';
  const selectedPart = useMemo(() => parts.find((p) => p.id === activePartId) || null, [parts, activePartId]);

  const projectedStock = useMemo(() => {
    if (!selectedPart) return 0;
    if (type === 'Ingreso') return selectedPart.stock + quantity;
    if (type === 'Salida') return selectedPart.stock - quantity;
    return quantity;
  }, [selectedPart, type, quantity]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter === 'Anomalías' && !m.isAnomaly) return false;
      if (typeFilter !== 'Todos' && typeFilter !== 'Anomalías' && m.type !== typeFilter) return false;
      if (!q) return true;
      return (
        m.partCode.toLowerCase().includes(q) ||
        m.partName.toLowerCase().includes(q) ||
        m.projectOrClient.toLowerCase().includes(q) ||
        m.responsibleName.toLowerCase().includes(q)
      );
    });
  }, [movements, search, typeFilter]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activePartId) return;
    onError(null);
    setSubmitting(true);
    try {
      const res = await inventarioService.registerMovement({
        partId: activePartId,
        type,
        quantity,
        projectOrClient:
          projectOrClient.trim() ||
          (type === 'Ingreso' ? selectedPart?.supplier || 'Proveedor' : 'Taller AGM Server'),
        maintenanceOrderCode: maintenanceOrderCode.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      onFeedback(
        res.movement.isAnomaly
          ? `Movimiento ${res.movement.type} registrado (${res.movement.quantity} uds). Isolation Forest detectó consumo atípico (score ${res.movement.anomalyScore}).`
          : `Movimiento ${res.movement.type} validado. Nuevo stock de ${res.movement.partCode}: ${res.updatedStock} uds.`
      );
      setQuantity(1);
      setProjectOrClient('');
      setMaintenanceOrderCode('');
      setNotes('');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al registrar el movimiento.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-6 space-y-4"
      >
        <h3 className="text-base font-semibold text-slate-900">Registrar Movimiento en Kardex</h3>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Tipo de operación</label>
          <div className={`grid ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200`}>
            <button
              type="button"
              onClick={() => setType('Salida')}
              className={`py-2 text-xs font-semibold rounded-md flex items-center justify-center gap-1 whitespace-nowrap ${
                type === 'Salida' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5 text-amber-600" />
              <span>Salida</span>
            </button>
            <button
              type="button"
              onClick={() => setType('Ingreso')}
              className={`py-2 text-xs font-semibold rounded-md flex items-center justify-center gap-1 whitespace-nowrap ${
                type === 'Ingreso' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
              <span>Ingreso</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setType('Ajuste')}
                className={`py-2 text-xs font-semibold rounded-md flex items-center justify-center gap-1 whitespace-nowrap ${
                  type === 'Ajuste' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-700" />
                <span>Ajuste</span>
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Repuesto / SKU</label>
          <select
            value={activePartId}
            onChange={(e) => setPartId(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
          >
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name} ({p.stock} uds)
              </option>
            ))}
          </select>
          {selectedPart && (
            <p className="mt-1 text-xs text-slate-500">Ubicación: {selectedPart.location}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            {type === 'Ajuste' ? 'Stock exacto final' : 'Cantidad'}
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono font-semibold hover:bg-slate-50"
            >
              -1
            </button>
            <input
              type="number"
              min={1}
              max={500}
              required
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
              className="flex-1 px-3 py-2 text-sm text-center rounded-lg border border-slate-300 font-mono"
            />
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono font-semibold hover:bg-slate-50"
            >
              +1
            </button>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 5)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono font-semibold hover:bg-slate-50"
            >
              +5
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-slate-500">Stock proyectado</span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                projectedStock < 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {projectedStock} uds
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            {type === 'Ingreso' ? 'Proveedor / Guía de remisión' : 'Clínica / Área destino'}
          </label>
          <input
            type="text"
            required
            value={projectOrClient}
            onChange={(e) => setProjectOrClient(e.target.value)}
            placeholder={type === 'Ingreso' ? 'BiomedImport Lima · GR-0041' : 'Clínica Ricardo Palma · Taller'}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Orden de Mantenimiento (opcional)
          </label>
          <input
            type="text"
            value={maintenanceOrderCode}
            onChange={(e) => setMaintenanceOrderCode(e.target.value)}
            placeholder="EQ-AGM-204"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Observaciones</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalle breve del movimiento..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || projectedStock < 0}
          className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors disabled:opacity-50"
        >
          {submitting ? 'Registrando...' : `Confirmar ${type}`}
        </button>
      </form>

      <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por SKU, cliente o responsable..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(['Todos', 'Ingreso', 'Salida', 'Ajuste', 'Anomalías'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap ${
                  typeFilter === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Repuesto / Destino</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4 text-right">Cant.</th>
                {isAdmin && <th className="py-3 px-4 text-right">Costo</th>}
                <th className="py-3 px-4">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-10 text-center text-slate-500">
                    Cargando kardex...
                  </td>
                </tr>
              ) : (
                filteredMovements.slice(0, 40).map((mv) => (
                  <tr key={mv.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {mv.date.slice(0, 10)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">{mv.partCode}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{mv.projectOrClient}</span>
                      </div>
                      <p className="text-xs font-medium text-slate-800">{mv.partName}</p>
                      <p className="text-xs text-slate-500">Por: {mv.responsibleName}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {mv.type}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {mv.quantity}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        S/ {(mv.totalCostSoles ?? 0).toLocaleString('es-PE')}
                      </td>
                    )}
                    <td className="py-3 px-4 whitespace-nowrap">
                      {mv.isAnomaly ? (
                        <span className="text-xs font-semibold text-red-700 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Anomalía ({mv.anomalyScore})</span>
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700">{mv.status}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
