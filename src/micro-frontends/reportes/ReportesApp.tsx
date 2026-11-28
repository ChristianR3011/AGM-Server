import { useEffect, useState } from 'react';
import { BarChart3, FileText } from 'lucide-react';
import type { MfeMountProps } from '../../shell/mfeRegistry';
import { signalBus } from '../../shell/signalBus';
import type {
  ClosedOrdersReportPayload,
  LikertSurveyResponse,
  MaintenanceType,
  ValidationReport,
} from '../../types/agm';
import ClosedOrdersPdfPanel from './components/ClosedOrdersPdfPanel';
import ValidationAndSurveyPanel from './components/ValidationAndSurveyPanel';
import { REPORTES_MANIFEST } from './manifest';
import { reportesService } from './services/reportesService';

export default function ReportesApp({ user }: MfeMountProps) {
  const isAdmin = user.role === 'admin';
  const [subView, setSubView] = useState<'pdf' | 'validacion'>('pdf');

  const [daysWindow, setDaysWindow] = useState<number>(30);
  const [typeFilter, setTypeFilter] = useState<'Todos' | MaintenanceType>('Todos');
  const [closedReport, setClosedReport] = useState<ClosedOrdersReportPayload | null>(null);
  const [validationReport, setValidationReport] = useState<ValidationReport | null>(null);
  const [mySurveys, setMySurveys] = useState<LikertSurveyResponse[]>([]);

  const [loadingPdf, setLoadingPdf] = useState(true);
  const [loadingValidation, setLoadingValidation] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadClosedOrders(days = daysWindow, type = typeFilter) {
    setLoadingPdf(true);
    setError(null);
    try {
      const res = await reportesService.fetchClosedOrdersReport(days, type);
      setClosedReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando órdenes cerradas.');
    } finally {
      setLoadingPdf(false);
    }
  }

  async function loadValidation() {
    setLoadingValidation(true);
    try {
      if (isAdmin) {
        const res = await reportesService.fetchValidationReport();
        setValidationReport(res.report);
      } else {
        const res = await reportesService.fetchSurveys();
        setMySurveys(res.surveys);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando validación.');
    } finally {
      setLoadingValidation(false);
    }
  }

  useEffect(() => {
    const t0 = performance.now();
    Promise.all([loadClosedOrders(daysWindow, typeFilter), loadValidation()]).then(() => {
      signalBus.recordModuleLoadTime(REPORTES_MANIFEST.id, performance.now() - t0);
    });

    const unsub = signalBus.subscribe((evt) => {
      if (evt.type === 'MAINTENANCE_UPDATED' || evt.type === 'MOVEMENT_LOGGED') {
        loadClosedOrders(daysWindow, typeFilter);
      }
    });
    return unsub;
  }, [isAdmin, daysWindow, typeFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Micro-Frontend Independiente · {REPORTES_MANIFEST.remoteName} · Exportación PDF y Validación
          </p>
          <h2 className="text-2xl font-semibold text-slate-900 mt-1">
            {subView === 'pdf'
              ? 'Resumen PDF de Órdenes de Trabajo Cerradas'
              : isAdmin
                ? 'Validación Preprueba vs Posprueba y Exportación CSV'
                : 'Encuesta Likert de Operación del Sistema'}
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit">
          <button
            type="button"
            onClick={() => setSubView('pdf')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subView === 'pdf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Resumen PDF ({closedReport?.closedCount ?? 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('validacion')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subView === 'validacion'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{isAdmin ? 'Validación y Encuestas' : 'Encuesta Operativa'}</span>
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

      {subView === 'pdf' ? (
        <ClosedOrdersPdfPanel
          report={closedReport}
          loading={loadingPdf}
          isAdmin={isAdmin}
          daysWindow={daysWindow}
          typeFilter={typeFilter}
          onChangeDays={(d) => setDaysWindow(d)}
          onChangeType={(t) => setTypeFilter(t)}
          onFeedback={setFeedback}
          onError={setError}
        />
      ) : loadingValidation ? (
        <div className="h-80 bg-white rounded-xl border border-slate-200 animate-pulse" />
      ) : (
        <ValidationAndSurveyPanel
          user={user}
          report={validationReport}
          mySurveys={mySurveys}
          onRefresh={loadValidation}
          onError={setError}
        />
      )}
    </div>
  );
}
