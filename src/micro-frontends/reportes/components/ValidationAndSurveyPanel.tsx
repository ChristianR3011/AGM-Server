import { useState, type FormEvent } from 'react';
import { BarChart3, CheckCircle2, ClipboardCheck, Download } from 'lucide-react';
import { signalBus } from '../../../shell/signalBus';
import type {
  AuthUser,
  LikertSurveyResponse,
  OperationalMetricDay,
  ValidationReport,
} from '../../../types/agm';
import { reportesService } from '../services/reportesService';

function PrePostTrendChart({ daily }: { daily: OperationalMetricDay[] }) {
  const pre = daily.filter((d) => d.phase === 'Preprueba');
  const post = daily.filter((d) => d.phase === 'Posprueba');
  if (pre.length === 0 || post.length === 0) return null;

  const width = 640;
  const height = 210;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const n = Math.min(pre.length, post.length);

  const xPos = (i: number) => padL + (i / Math.max(1, n - 1)) * (width - padL - padR);
  const yPos = (pct: number) => height - padB - ((pct - 60) / 40) * (height - padT - padB);

  const prePath = pre
    .slice(0, n)
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(d.recordAccuracyPct).toFixed(1)}`)
    .join(' ');
  const postPath = post
    .slice(0, n)
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(d.recordAccuracyPct).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-52">
      {[60, 70, 80, 90, 100].map((val) => {
        const y = yPos(val);
        return (
          <g key={val}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
              {val}%
            </text>
          </g>
        );
      })}
      <path d={prePath} fill="none" stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 4" />
      <path d={postPath} fill="none" stroke="#0284C7" strokeWidth={2.5} />
      {post.slice(0, n).map((d, i) => (
        <g key={d.day}>
          <circle cx={xPos(i)} cy={yPos(pre[i].recordAccuracyPct)} r={3} fill="#94A3B8" />
          <circle cx={xPos(i)} cy={yPos(d.recordAccuracyPct)} r={3.5} fill="#0284C7" />
          <text x={xPos(i)} y={height - 8} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
            {d.day}
          </text>
        </g>
      ))}
    </svg>
  );
}

const LIKERT_QUESTIONS: {
  key: keyof Pick<
    LikertSurveyResponse,
    'easeOfUse' | 'inventoryControl' | 'searchSpeed' | 'forecastTrust' | 'availabilityImpact'
  >;
  label: string;
}[] = [
  { key: 'easeOfUse', label: '01. Facilidad percibida de uso e interfaz modular sin asistencia técnica' },
  { key: 'inventoryControl', label: '02. Precisión y control en el registro de entradas, salidas y equipos médicos' },
  { key: 'searchSpeed', label: '03. Reducción del tiempo de búsqueda y verificación de repuestos en almacén' },
  { key: 'forecastTrust', label: '04. Utilidad y confianza en las alertas predictivas de reposición ML' },
  { key: 'availabilityImpact', label: '05. Mejora en la disponibilidad oportuna de repuestos para reparaciones' },
];

interface ValidationAndSurveyPanelProps {
  user: AuthUser;
  report: ValidationReport | null;
  mySurveys: LikertSurveyResponse[];
  onRefresh: () => Promise<void>;
  onError: (msg: string | null) => void;
}

export default function ValidationAndSurveyPanel({
  user,
  report,
  mySurveys,
  onRefresh,
  onError,
}: ValidationAndSurveyPanelProps) {
  const isAdmin = user.role === 'admin';
  const [exporting, setExporting] = useState(false);

  const [scores, setScores] = useState({
    easeOfUse: 5,
    inventoryControl: 5,
    searchSpeed: 5,
    forecastTrust: 4,
    availabilityImpact: 5,
  });
  const [comment, setComment] = useState('');
  const [submittingSurvey, setSubmittingSurvey] = useState(false);
  const [surveySuccess, setSurveySuccess] = useState<string | null>(null);

  async function handleExportCsv() {
    setExporting(true);
    onError(null);
    try {
      const csvText = await reportesService.exportCsv();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'agm_server_inventario_ml.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo descargar el CSV.');
    } finally {
      setExporting(false);
    }
  }

  async function handleSubmitSurvey(e: FormEvent) {
    e.preventDefault();
    setSubmittingSurvey(true);
    setSurveySuccess(null);
    onError(null);
    try {
      await reportesService.submitSurvey({ ...scores, comment });
      setComment('');
      setSurveySuccess('Evaluación Likert Posprueba registrada correctamente.');
      signalBus.emit(
        'SURVEY_SUBMITTED',
        'reportes',
        ['admin'],
        `Encuesta Likert enviada por ${user.fullName}`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al enviar la encuesta.');
    } finally {
      setSubmittingSurvey(false);
    }
  }

  return (
    <div className="space-y-6">
      {isAdmin && report && (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'Exportando...' : 'Exportar Dataset CSV (Fase III)'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <p className="text-xs font-medium text-slate-500">Tiempo de Búsqueda</p>
              <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {report.currentMetrics.avgSearchTimeMs} ms
              </p>
              <p className="mt-1 text-xs text-emerald-700 font-medium">
                -{report.improvements.searchTimeImprovementPct}% vs {report.baselineMetrics.avgSearchTimeSec}s manual
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <p className="text-xs font-medium text-slate-500">Exactitud del Registro</p>
              <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {report.currentMetrics.recordAccuracyPct}%
              </p>
              <p className="mt-1 text-xs text-emerald-700 font-medium">
                +{report.improvements.accuracyGainPct} pts vs {report.baselineMetrics.recordAccuracyPct}% preprueba
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <p className="text-xs font-medium text-slate-500">Disponibilidad de Repuestos</p>
              <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {report.currentMetrics.availabilityPct}%
              </p>
              <p className="mt-1 text-xs text-emerald-700 font-medium">
                +{report.improvements.availabilityGainPct} pts · -{report.improvements.stockoutReductionPct}% quiebres
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <p className="text-xs font-medium text-slate-500">Prueba Pareada (α = 0.05)</p>
              <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-sky-700">
                p = {report.improvements.pValue}
              </p>
              <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                d_z = {report.improvements.effectSizeDz} · {report.improvements.statisticallySignificant ? 'Significativa' : 'No sig.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-6">
              <div className="flex items-center gap-2 mb-1">
                <BarChart3 className="w-4 h-4 text-sky-700" />
                <h3 className="text-base font-semibold text-slate-900">
                  Tendencia Diaria de Exactitud (10 Días Preprueba vs Posprueba)
                </h3>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Línea gris punteada: proceso manual (Preprueba) · Línea azul sólida: prototipo MFE+ML (Posprueba)
              </p>
              <PrePostTrendChart daily={report.dailySeries} />
            </div>

            <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="text-base font-semibold text-slate-900">
                  Cuestionario Likert de Colaboradores ({report.surveys.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Escala 1 a 5 (códigos C-01 / C-02 y usuarios activos)
                </p>
              </div>
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {report.surveys.map((s) => {
                  const avgScore = (
                    (s.easeOfUse + s.inventoryControl + s.searchSpeed + s.forecastTrust + s.availabilityImpact) /
                    5
                  ).toFixed(1);
                  return (
                    <div key={s.id} className="px-6 py-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{s.userName}</span>
                        <span className="font-mono font-semibold text-sky-700">
                          {s.phase} · {avgScore}/5.0
                        </span>
                      </div>
                      {s.comment && <p className="text-xs text-slate-600 mt-1">{s.comment}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmitSurvey}
          className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-5"
        >
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-sky-700" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Cuestionario de Percepción Operativa (Escala Likert 1–5)
              </h3>
              <p className="text-xs text-slate-500">
                Evalúa tu experiencia diaria con el sistema modular frente al registro manual previo.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {LIKERT_QUESTIONS.map((q) => (
              <div key={q.key} className="pb-3 border-b border-slate-100">
                <p className="text-sm font-medium text-slate-800 mb-2">{q.label}</p>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setScores((prev) => ({ ...prev, [q.key]: val }))}
                      className={`w-10 h-9 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                        scores[q.key] === val
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                  <span className="text-xs text-slate-500 ml-2">
                    {scores[q.key] === 5
                      ? 'Muy de acuerdo'
                      : scores[q.key] === 4
                        ? 'De acuerdo'
                        : scores[q.key] === 3
                          ? 'Neutral'
                          : scores[q.key] === 2
                            ? 'En desacuerdo'
                            : 'Muy en desacuerdo'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Comentarios para triangulación cualitativa (entrevista)
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ej. Las alertas de reposición evitaron retrasos en reparaciones de monitores..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          {surveySuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{surveySuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submittingSurvey}
            className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
          >
            {submittingSurvey ? 'Guardando...' : 'Enviar Encuesta Posprueba'}
          </button>
        </form>

        {!isAdmin && (
          <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-1">Mis Encuestas Registradas</h3>
            <p className="text-xs text-slate-500 mb-4">Historial de evaluaciones enviadas desde tu perfil técnico.</p>
            {mySurveys.length === 0 ? (
              <p className="text-sm text-slate-500 py-6">Aún no has enviado evaluaciones en fase Posprueba.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {mySurveys.map((s) => (
                  <div key={s.id} className="py-3 text-xs">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>{s.phase}</span>
                      <span className="font-mono text-sky-700">{s.submittedAt.slice(0, 10)}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{s.comment || 'Sin comentario adicional.'}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
