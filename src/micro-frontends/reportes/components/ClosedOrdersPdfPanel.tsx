import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileDown,
  FileText,
  PackageCheck,
  Search,
  Wrench,
} from 'lucide-react';
import type { ClosedOrdersReportPayload, MaintenanceType } from '../../../types/agm';
import { reportesService } from '../services/reportesService';

interface ClosedOrdersPdfPanelProps {
  report: ClosedOrdersReportPayload | null;
  loading: boolean;
  isAdmin: boolean;
  daysWindow: number;
  typeFilter: 'Todos' | MaintenanceType;
  onChangeDays: (days: number) => void;
  onChangeType: (type: 'Todos' | MaintenanceType) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export default function ClosedOrdersPdfPanel({
  report,
  loading,
  isAdmin,
  daysWindow,
  typeFilter,
  onChangeDays,
  onChangeType,
  onFeedback,
  onError,
}: ClosedOrdersPdfPanelProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [generating, setGenerating] = useState(false);

  const filteredOrders = useMemo(() => {
    if (!report) return [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return report.orders;
    return report.orders.filter(
      (o) =>
        o.code.toLowerCase().includes(q) ||
        o.name.toLowerCase().includes(q) ||
        o.clientFacility.toLowerCase().includes(q) ||
        o.assignedWorkerName.toLowerCase().includes(q)
    );
  }, [report, searchTerm]);

  function handleDownloadPdf() {
    if (!report) return;
    if (filteredOrders.length === 0) {
      onError('No hay órdenes cerradas en la selección actual para exportar a PDF.');
      return;
    }
    setGenerating(true);
    onError(null);
    try {
      const scopedReport: ClosedOrdersReportPayload = {
        ...report,
        orders: filteredOrders,
        closedCount: filteredOrders.length,
        totalPartsConsumed: filteredOrders.reduce((acc, o) => acc + o.consumedPartsCount, 0),
        ...(isAdmin
          ? {
              totalPartsCostSoles: filteredOrders.reduce(
                (acc, o) => acc + (o.partsCostSoles || 0),
                0
              ),
            }
          : {}),
      };
      const file = reportesService.buildClosedOrdersPdf(scopedReport, isAdmin);
      onFeedback(`Resumen PDF generado y descargado: ${file}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo generar el archivo PDF.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Controls & PDF Trigger Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {[
              { label: 'Último mes (30d)', days: 30 },
              { label: 'Últimos 15 días', days: 15 },
              { label: 'Trimestre (90d)', days: 90 },
            ].map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => onChangeDays(opt.days)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  daysWindow === opt.days
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={typeFilter}
            onChange={(e) => onChangeType(e.target.value as 'Todos' | MaintenanceType)}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700"
          >
            <option value="Todos">Todos los tipos</option>
            <option value="Correctivo">Correctivo</option>
            <option value="Preventivo">Preventivo</option>
            <option value="Calibración">Calibración</option>
          </select>

          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar orden, clínica o equipo..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={loading || generating || filteredOrders.length === 0}
          className="px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <FileDown className="w-4 h-4" />
          <span>{generating ? 'Generando PDF...' : 'Descargar Resumen PDF'}</span>
        </button>
      </div>

      {loading ? (
        <div className="h-72 bg-white rounded-xl border border-slate-200 animate-pulse" />
      ) : !report ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No hay datos de cierre disponibles para este período.
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} gap-4`}>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Órdenes Cerradas ({report.periodLabel})</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-2.5 text-3xl font-semibold font-mono tabular-nums text-slate-900">
                {filteredOrders.length}
              </p>
              <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                {report.closureRatePct}% de {report.totalOrdersEvaluated} órdenes evaluadas
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Tiempo Promedio de Cierre</span>
                <Clock className="w-4 h-4 text-sky-700" />
              </div>
              <p className="mt-2.5 text-3xl font-semibold font-mono tabular-nums text-slate-900">
                {report.avgTurnaroundDays} días
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Correctivo {report.byType.Correctivo} · Preventivo {report.byType.Preventivo} · Calib.{' '}
                {report.byType.Calibracion}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Repuestos Instalados</span>
                <PackageCheck className="w-4 h-4 text-teal-700" />
              </div>
              <p className="mt-2.5 text-3xl font-semibold font-mono tabular-nums text-slate-900">
                {filteredOrders.reduce((acc, o) => acc + o.consumedPartsCount, 0)} uds
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Descontados y vinculados en Kardex
              </p>
            </div>

            {isAdmin && (
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Costo Total en Repuestos</span>
                  <Wrench className="w-4 h-4 text-slate-700" />
                </div>
                <p className="mt-2.5 text-3xl font-semibold font-mono tabular-nums text-slate-900">
                  S/{' '}
                  {filteredOrders
                    .reduce((acc, o) => acc + (o.partsCostSoles || 0), 0)
                    .toLocaleString('es-PE')}
                </p>
                <p className="mt-1 text-xs text-slate-600">Valorizado según catálogo vigente</p>
              </div>
            )}
          </div>

          {/* Interactive Report Sheet Preview */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-700" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Vista Previa del Documento PDF ({filteredOrders.length} órdenes cerradas)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Incluye órdenes en estado Operativo y Calibrado / Listo dentro de los {report.periodLabel.toLowerCase()}
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono text-slate-500">
                Formato A4 · Generado por {report.generatedBy}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
                    <th className="py-3 px-4">Orden</th>
                    <th className="py-3 px-4">Equipo Médico y Serie</th>
                    <th className="py-3 px-4">Establecimiento / Técnico</th>
                    <th className="py-3 px-4">Tipo / Estado</th>
                    <th className="py-3 px-4 text-right">Cierre</th>
                    <th className="py-3 px-4 text-right">Checklist</th>
                    <th className="py-3 px-4">Repuestos Usados</th>
                    {isAdmin && <th className="py-3 px-4 text-right">Costo</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center text-slate-500">
                        No se encontraron órdenes cerradas en este período. Marca una orden como{' '}
                        <span className="font-semibold text-slate-700">Operativo</span> o{' '}
                        <span className="font-semibold text-slate-700">Calibrado / Listo</span> en Mantenimiento para
                        incluirla aquí.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {order.code}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-slate-900">{order.name}</p>
                          <p className="text-xs font-mono text-slate-500">S/N {order.serialNumber}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-xs font-medium text-slate-800">{order.clientFacility}</p>
                          <p className="text-xs text-slate-500">{order.assignedWorkerName}</p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="text-xs font-medium text-slate-700">{order.maintenanceType}</p>
                          <p className="text-xs font-semibold text-emerald-700">{order.status}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          <p>{order.closedDate}</p>
                          <p className="text-slate-500">{order.turnaroundDays} días</p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                          {order.checklistCompleted}/{order.checklistTotal}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          {order.consumedParts.length > 0
                            ? order.consumedParts.map((cp) => `${cp.quantity}x ${cp.partCode}`).join(', ')
                            : 'Sin consumo'}
                        </td>
                        {isAdmin && (
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 whitespace-nowrap">
                            S/ {(order.partsCostSoles ?? 0).toLocaleString('es-PE')}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
