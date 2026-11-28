import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Package, Search, Wrench, X } from 'lucide-react';
import { api } from '../api/client';
import type { AuthUser, MedicalEquipment, SparePart } from '../types/agm';
import type { MfeNavigationContext, RegisteredMicroFrontend } from './mfeRegistry';

interface QuickSearchPaletteProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser;
  authorizedModules: RegisteredMicroFrontend[];
  onNavigate: (mfeId: string, context?: MfeNavigationContext) => void;
}

export default function QuickSearchPalette({
  open,
  onClose,
  authorizedModules,
  onNavigate,
}: QuickSearchPaletteProps) {
  const [query, setQuery] = useState('');
  const [parts, setParts] = useState<SparePart[]>([]);
  const [equipment, setEquipment] = useState<MedicalEquipment[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setLoading(true);
    Promise.all([api.getInventory(), api.getEquipment()])
      .then(([inv, eq]) => {
        setParts(inv.parts);
        setEquipment(eq.equipment);
      })
      .catch(() => {
        // Ignore silent prefetch errors in quick palette
      })
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const matchedModules = useMemo(
    () =>
      authorizedModules.filter(
        (m) =>
          !q ||
          m.title.toLowerCase().includes(q) ||
          m.shortLabel.toLowerCase().includes(q)
      ),
    [authorizedModules, q]
  );

  const matchedParts = useMemo(
    () =>
      parts
        .filter(
          (p) =>
            !q ||
            p.code.toLowerCase().includes(q) ||
            p.name.toLowerCase().includes(q) ||
            p.location.toLowerCase().includes(q)
        )
        .slice(0, 5),
    [parts, q]
  );

  const matchedEquipment = useMemo(
    () =>
      equipment
        .filter(
          (eq) =>
            !q ||
            eq.code.toLowerCase().includes(q) ||
            eq.name.toLowerCase().includes(q) ||
            eq.clientFacility.toLowerCase().includes(q)
        )
        .slice(0, 5),
    [equipment, q]
  );

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden z-10"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar repuesto (SKU, estante), orden médica (EQ-AGM...) o módulo..."
                className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar búsqueda"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
              {loading && parts.length === 0 && (
                <div className="px-4 py-6 text-xs text-slate-500 text-center">
                  Sincronizando catálogo y órdenes...
                </div>
              )}

              {matchedModules.length > 0 && (
                <div className="p-3">
                  <p className="px-2 pb-1.5 text-xs font-medium text-slate-500">Micro-Frontends</p>
                  <div className="space-y-1">
                    {matchedModules.map((mod) => (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => {
                          onNavigate(mod.id);
                          onClose();
                        }}
                        className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 flex items-center justify-between text-left transition-colors"
                      >
                        <span className="text-sm font-medium text-slate-900">{mod.title}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedEquipment.length > 0 && (
                <div className="p-3">
                  <p className="px-2 pb-1.5 text-xs font-medium text-slate-500">Equipos en Mantenimiento</p>
                  <div className="space-y-1">
                    {matchedEquipment.map((eq) => (
                      <button
                        key={eq.id}
                        type="button"
                        onClick={() => {
                          onNavigate('mantenimiento', { equipmentId: eq.id });
                          onClose();
                        }}
                        className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 flex items-center justify-between gap-3 text-left transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Wrench className="w-4 h-4 text-sky-700 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              <span className="font-mono text-xs text-slate-600 mr-2">{eq.code}</span>
                              {eq.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {eq.clientFacility} · {eq.status}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedParts.length > 0 && (
                <div className="p-3">
                  <p className="px-2 pb-1.5 text-xs font-medium text-slate-500">Repuestos en Almacén</p>
                  <div className="space-y-1">
                    {matchedParts.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => {
                          onNavigate('inventario', { partId: part.id, subView: 'kardex' });
                          onClose();
                        }}
                        className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 flex items-center justify-between gap-3 text-left transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Package className="w-4 h-4 text-teal-700 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              <span className="font-mono text-xs text-slate-600 mr-2">{part.code}</span>
                              {part.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {part.location} · Stock:{' '}
                              <span className="font-mono tabular-nums font-semibold text-slate-700">
                                {part.stock} uds
                              </span>
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedModules.length === 0 && matchedEquipment.length === 0 && matchedParts.length === 0 && (
                <div className="p-8 text-center text-sm text-slate-500">
                  No se encontraron resultados para "{query}".
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
