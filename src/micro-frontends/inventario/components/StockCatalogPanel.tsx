import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  BrainCircuit,
  PackagePlus,
  Search,
  X,
} from 'lucide-react';
import type { MovementType, SparePart } from '../../../types/agm';
import { inventarioService } from '../services/inventarioService';

interface StockCatalogPanelProps {
  parts: SparePart[];
  isAdmin: boolean;
  loading: boolean;
  initialAlertOnly?: boolean;
  initialOpenCreate?: boolean;
  onConsumeCreate?: () => void;
  onOpenMlSuggestions?: () => void;
  onRefresh: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export default function StockCatalogPanel({
  parts,
  isAdmin,
  loading,
  initialAlertOnly = false,
  initialOpenCreate = false,
  onConsumeCreate,
  onOpenMlSuggestions,
  onRefresh,
  onFeedback,
  onError,
}: StockCatalogPanelProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [alertFilter, setAlertFilter] = useState<'all' | 'alerts'>(
    initialAlertOnly ? 'alerts' : 'all'
  );
  const [showAddPart, setShowAddPart] = useState(initialOpenCreate && isAdmin);

  // Slide-over quick movement drawer
  const [quickMovePart, setQuickMovePart] = useState<SparePart | null>(null);
  const [quickType, setQuickType] = useState<MovementType>('Salida');
  const [quickQty, setQuickQty] = useState(1);
  const [quickFacility, setQuickFacility] = useState('');
  const [quickOrder, setQuickOrder] = useState('');
  const [quickSubmitting, setQuickSubmitting] = useState(false);

  const [newPartForm, setNewPartForm] = useState({
    code: '',
    name: '',
    category: 'Sensores' as SparePart['category'],
    compatibleEquipment: '',
    location: '',
    stock: 5,
    minStock: 4,
    unitCostSoles: 120,
    supplier: '',
    leadTimeDays: 5,
  });

  useEffect(() => {
    if (initialAlertOnly) setAlertFilter('alerts');
  }, [initialAlertOnly]);

  useEffect(() => {
    if (initialOpenCreate && isAdmin) {
      setShowAddPart(true);
      onConsumeCreate?.();
    }
  }, [initialOpenCreate, isAdmin, onConsumeCreate]);

  const filteredParts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return parts.filter((p) => {
      if (categoryFilter !== 'Todas' && p.category !== categoryFilter) return false;
      if (alertFilter === 'alerts' && p.mlAlertLevel === 'nominal') return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.compatibleEquipment.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
      );
    });
  }, [parts, searchTerm, categoryFilter, alertFilter]);

  async function handleCreatePart(e: FormEvent) {
    e.preventDefault();
    onError(null);
    try {
      const res = await inventarioService.registerPart(newPartForm);
      setShowAddPart(false);
      setNewPartForm({
        code: '',
        name: '',
        category: 'Sensores',
        compatibleEquipment: '',
        location: '',
        stock: 5,
        minStock: 4,
        unitCostSoles: 120,
        supplier: '',
        leadTimeDays: 5,
      });
      onFeedback(`Repuesto ${res.part.code} agregado al catálogo.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar el repuesto.');
    }
  }

  function openQuickMovement(part: SparePart, initialType: MovementType) {
    setQuickMovePart(part);
    setQuickType(initialType);
    const suggestedQty =
      initialType === 'Ingreso' && part.mlAlertLevel !== 'nominal' && part.mlEoq
        ? part.mlEoq
        : 1;
    setQuickQty(suggestedQty);
    setQuickFacility(initialType === 'Ingreso' ? part.supplier : 'Taller Biomédico AGM');
    setQuickOrder('');
  }

  async function handleQuickMovement(e: FormEvent) {
    e.preventDefault();
    if (!quickMovePart) return;
    setQuickSubmitting(true);
    onError(null);
    try {
      const res = await inventarioService.registerMovement({
        partId: quickMovePart.id,
        type: quickType,
        quantity: quickQty,
        projectOrClient: quickFacility.trim() || 'Taller Biomédico AGM',
        maintenanceOrderCode: quickOrder.trim() || undefined,
      });
      setQuickMovePart(null);
      onFeedback(
        `${quickType} de ${res.movement.quantity} uds en ${res.movement.partCode} confirmado. Stock actual: ${res.updatedStock} uds.`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setQuickSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por SKU, repuesto, equipo o estante..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700"
          >
            <option value="Todas">Todas las categorías</option>
            <option value="Sensores">Sensores</option>
            <option value="Energía">Energía</option>
            <option value="Neumática">Neumática</option>
            <option value="Cables y Accesorios">Cables y Accesorios</option>
            <option value="Electrónica">Electrónica</option>
            <option value="Consumibles">Consumibles</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setAlertFilter('all')}
              className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap ${
                alertFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => setAlertFilter('alerts')}
              className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap ${
                alertFilter === 'alerts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Solo Alertas ML
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddPart(true)}
              className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Nuevo Repuesto</span>
            </button>
          )}
        </div>
      </div>

      {onOpenMlSuggestions &&
        parts.some((p) => p.mlAlertLevel === 'critical' || p.mlAlertLevel === 'warning') && (
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-700">
              <BrainCircuit className="w-4 h-4 text-sky-700 shrink-0" />
              <span>
                El servicio de <strong>Predicción ML</strong> detectó{' '}
                <strong className="font-mono tabular-nums text-sky-800">
                  {parts.filter((p) => p.mlAlertLevel !== 'nominal').length} repuestos
                </strong>{' '}
                que requieren reposición según su ritmo de consumo histórico.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenMlSuggestions}
              className="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap self-start sm:self-auto"
            >
              Ver Pedidos Sugeridos ML
            </button>
          </div>
        )}

      {/* Catalog Table with Stock Health Bars & 1-Click Quick Move Actions */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
              <th className="py-3 px-4">SKU y Repuesto</th>
              <th className="py-3 px-4">Ubicación Física</th>
              <th className="py-3 px-4 text-right">Stock / Mínimo</th>
              <th className="py-3 px-4 text-right">Demanda ML 30d</th>
              {isAdmin && <th className="py-3 px-4 text-right">Costo Unit.</th>}
              <th className="py-3 px-4">Estado Predictivo ML</th>
              <th className="py-3 px-4 text-right">Acción Rápida</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 7 : 6} className="py-10 text-center text-slate-500">
                  Consultando inventario y servicio ML...
                </td>
              </tr>
            ) : filteredParts.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 7 : 6} className="py-10 text-center text-slate-500">
                  No se encontraron repuestos que coincidan con el filtro actual.
                </td>
              </tr>
            ) : (
              filteredParts.map((part) => {
                const targetMax = Math.max(part.minStock * 2, part.stock, 1);
                const stockPct = Math.min(100, Math.round((part.stock / targetMax) * 100));
                return (
                  <tr key={part.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-800">{part.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{part.category}</span>
                      </div>
                      <p className="font-medium text-slate-900 mt-0.5">{part.name}</p>
                      <p className="text-xs text-slate-500">{part.compatibleEquipment}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {part.location}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <p className="font-mono tabular-nums font-semibold text-slate-900">
                        {part.stock} uds
                      </p>
                      <div className="mt-1 flex items-center justify-end gap-1.5">
                        <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              part.mlAlertLevel === 'critical'
                                ? 'bg-red-600'
                                : part.mlAlertLevel === 'warning'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${stockPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                          /{part.minStock}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      <p>{part.mlForecastNext30d ?? '—'} uds</p>
                      <p className="text-[11px] text-slate-500">EOQ {part.mlEoq ?? '—'}</p>
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        S/ {part.unitCostSoles ?? 0}
                      </td>
                    )}
                    <td className="py-3.5 px-4">
                      <div
                        className={`text-xs font-semibold flex items-center gap-1.5 ${
                          part.mlAlertLevel === 'critical'
                            ? 'text-red-700'
                            : part.mlAlertLevel === 'warning'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {part.mlAlertLevel !== 'nominal' && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                        <span>{part.mlAlertMessage}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={part.stock <= 0}
                          onClick={() => openQuickMovement(part, 'Salida')}
                          className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <ArrowUpRight className="w-3 h-3 text-amber-600" />
                          <span>Salida</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openQuickMovement(part, 'Ingreso')}
                          className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1"
                        >
                          <ArrowDownLeft className="w-3 h-3 text-emerald-600" />
                          <span>Ingreso</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Slide-Over Drawer: Quick Stock Movement */}
      <AnimatePresence>
        {quickMovePart && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/50"
              onClick={() => setQuickMovePart(null)}
            />
            <motion.form
              onSubmit={handleQuickMovement}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 p-6 flex flex-col justify-between z-10 overflow-y-auto"
            >
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <p className="text-xs font-mono font-semibold text-sky-700">{quickMovePart.code}</p>
                    <h3 className="text-lg font-semibold text-slate-900 mt-0.5">{quickMovePart.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {quickMovePart.location} · Stock actual:{' '}
                      <span className="font-mono font-semibold text-slate-800">{quickMovePart.stock} uds</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickMovePart(null)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setQuickType('Salida')}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                      quickType === 'Salida' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Salida a Taller
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickType('Ingreso')}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                      quickType === 'Ingreso' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Ingreso / Reposición
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Cantidad</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQuickQty((q) => Math.max(1, q - 1))}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono font-semibold hover:bg-slate-50"
                    >
                      -1
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={quickType === 'Salida' ? quickMovePart.stock : 500}
                      required
                      value={quickQty}
                      onChange={(e) => setQuickQty(Math.max(1, Number(e.target.value)))}
                      className="flex-1 px-3 py-2 text-sm text-center rounded-lg border border-slate-300 font-mono font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setQuickQty((q) => q + 1)}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono font-semibold hover:bg-slate-50"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickQty((q) => q + 5)}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono font-semibold hover:bg-slate-50"
                    >
                      +5
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Stock resultante:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {quickType === 'Ingreso'
                        ? quickMovePart.stock + quickQty
                        : quickMovePart.stock - quickQty}{' '}
                      uds
                    </span>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {quickType === 'Ingreso' ? 'Proveedor / Guía' : 'Clínica o Área destino'}
                  </label>
                  <input
                    type="text"
                    required
                    value={quickFacility}
                    onChange={(e) => setQuickFacility(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Orden de Mantenimiento (opcional)
                  </label>
                  <input
                    type="text"
                    value={quickOrder}
                    onChange={(e) => setQuickOrder(e.target.value)}
                    placeholder="Ej. EQ-AGM-204"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickMovePart(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    quickSubmitting ||
                    (quickType === 'Salida' && quickQty > quickMovePart.stock)
                  }
                  className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40"
                >
                  {quickSubmitting ? 'Guardando...' : `Confirmar ${quickType}`}
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Slide-Over Drawer: New Spare Part (Admin) */}
      <AnimatePresence>
        {showAddPart && isAdmin && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/50"
              onClick={() => setShowAddPart(false)}
            />
            <motion.form
              onSubmit={handleCreatePart}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 p-6 flex flex-col justify-between z-10 overflow-y-auto"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                  <h3 className="text-lg font-semibold text-slate-900">
                    Registrar Nuevo Repuesto
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddPart(false)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Código SKU</label>
                    <input
                      required
                      value={newPartForm.code}
                      onChange={(e) => setNewPartForm({ ...newPartForm, code: e.target.value })}
                      placeholder="REP-ECG-10"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría</label>
                    <select
                      value={newPartForm.category}
                      onChange={(e) =>
                        setNewPartForm({ ...newPartForm, category: e.target.value as SparePart['category'] })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Sensores">Sensores</option>
                      <option value="Energía">Energía</option>
                      <option value="Neumática">Neumática</option>
                      <option value="Cables y Accesorios">Cables y Accesorios</option>
                      <option value="Electrónica">Electrónica</option>
                      <option value="Consumibles">Consumibles</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Descripción técnica</label>
                    <input
                      required
                      value={newPartForm.name}
                      onChange={(e) => setNewPartForm({ ...newPartForm, name: e.target.value })}
                      placeholder="Ej. Batería Litio Desfibrilador Zoll"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ubicación física</label>
                    <input
                      required
                      value={newPartForm.location}
                      onChange={(e) => setNewPartForm({ ...newPartForm, location: e.target.value })}
                      placeholder="Estante B-03 · Caja 01"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Equipo compatible</label>
                    <input
                      required
                      value={newPartForm.compatibleEquipment}
                      onChange={(e) =>
                        setNewPartForm({ ...newPartForm, compatibleEquipment: e.target.value })
                      }
                      placeholder="Monitor / Ventilador"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Stock inicial</label>
                    <input
                      type="number"
                      min={0}
                      value={newPartForm.stock}
                      onChange={(e) => setNewPartForm({ ...newPartForm, stock: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Stock mínimo</label>
                    <input
                      type="number"
                      min={1}
                      value={newPartForm.minStock}
                      onChange={(e) => setNewPartForm({ ...newPartForm, minStock: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Costo unitario (S/)</label>
                    <input
                      type="number"
                      min={1}
                      value={newPartForm.unitCostSoles}
                      onChange={(e) =>
                        setNewPartForm({ ...newPartForm, unitCostSoles: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Proveedor</label>
                    <input
                      value={newPartForm.supplier}
                      onChange={(e) => setNewPartForm({ ...newPartForm, supplier: e.target.value })}
                      placeholder="BiomedImport Lima S.A.C."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddPart(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                >
                  Guardar Repuesto
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
