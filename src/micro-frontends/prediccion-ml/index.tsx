import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import type { MfeMountProps } from '../../shell/mfeRegistry';
import { signalBus } from '../../shell/signalBus';
import type { MLInsightsPayload, PartForecastSeries } from '../../types/agm';
import { mlPredictionService } from './services/mlPredictionService';

function ForecastChart({ series }: { series: PartForecastSeries }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const points = series.historicalMonths;
  if (points.length === 0) return null;

  const width = 680;
  const height = 240;
  const padL = 42;
  const padR = 24;
  const padT = 20;
  const padB = 34;

  const allVals = [
    ...points.map((p) => p.actual),
    ...points.map((p) => p.predicted),
    series.forecastConfidenceHigh,
    series.reorderPoint,
  ];
  const maxVal = Math.max(10, Math.ceil(Math.max(...allVals) * 1.15));
  const totalSlots = points.length + 1;

  const xPos = (idx: number) =>
    padL + (idx / Math.max(1, totalSlots - 1)) * (width - padL - padR);
  const yPos = (val: number) =>
    height - padB - (val / maxVal) * (height - padT - padB);

  const actualPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(p.actual).toFixed(1)}`)
    .join(' ');

  const predPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(p.predicted).toFixed(1)}`)
    .join(' ');

  const lastIdx = points.length - 1;
  const nextIdx = points.length;
  const forecastLine = `M ${xPos(lastIdx).toFixed(1)} ${yPos(points[lastIdx].predicted).toFixed(1)} L ${xPos(nextIdx).toFixed(1)} ${yPos(series.forecastNext30d).toFixed(1)}`;
  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div>
      <div className="h-5 mb-2 flex items-center justify-end text-xs font-mono tabular-nums text-slate-600">
        {hoveredPoint ? (
          <span>
            {hoveredPoint.month}: Real <strong className="text-slate-900">{hoveredPoint.actual}</strong> ·
            Predicción <strong className="text-sky-700">{hoveredPoint.predicted}</strong>
          </span>
        ) : (
          <span className="text-slate-400">Pasa el cursor sobre un mes para inspeccionar</span>
        )}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-60 overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + t * (height - padT - padB);
          const label = Math.round(maxVal * (1 - t));
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
                {label}
              </text>
            </g>
          );
        })}

        <line
          x1={padL}
          y1={yPos(series.reorderPoint)}
          x2={width - padR}
          y2={yPos(series.reorderPoint)}
          stroke="#D97706"
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
        <text
          x={width - padR}
          y={yPos(series.reorderPoint) - 5}
          textAnchor="end"
          className="fill-amber-700 text-[10px] font-medium"
        >
          Punto de Reorden ({series.reorderPoint})
        </text>

        <rect
          x={xPos(nextIdx) - 10}
          y={yPos(series.forecastConfidenceHigh)}
          width={20}
          height={Math.max(4, yPos(series.forecastConfidenceLow) - yPos(series.forecastConfidenceHigh))}
          rx={4}
          fill="#BAE6FD"
          opacity={0.7}
        />

        <path d={actualPath} fill="none" stroke="#0F172A" strokeWidth={2.2} />
        <path d={predPath} fill="none" stroke="#0284C7" strokeWidth={2} strokeDasharray="5 3" />
        <path d={forecastLine} fill="none" stroke="#0284C7" strokeWidth={2.5} />

        {points.map((p, i) => (
          <g
            key={p.month}
            onMouseEnter={() => setHoveredIdx(i)}
            onMouseLeave={() => setHoveredIdx(null)}
            className="cursor-pointer"
          >
            {hoveredIdx === i && (
              <line
                x1={xPos(i)}
                y1={padT}
                x2={xPos(i)}
                y2={height - padB}
                stroke="#CBD5E1"
                strokeWidth={1}
              />
            )}
            <circle cx={xPos(i)} cy={yPos(p.actual)} r={hoveredIdx === i ? 5 : 3.2} fill="#0F172A" />
            <circle cx={xPos(i)} cy={yPos(p.predicted)} r={hoveredIdx === i ? 4.5 : 2.8} fill="#0284C7" />
            <circle cx={xPos(i)} cy={yPos(p.actual)} r={12} fill="transparent" />
            {i % 2 === 0 && (
              <text
                x={xPos(i)}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {p.month.slice(2)}
              </text>
            )}
          </g>
        ))}

        <circle cx={xPos(nextIdx)} cy={yPos(series.forecastNext30d)} r={5} fill="#0284C7" stroke="#FFFFFF" strokeWidth={2} />
        <text
          x={xPos(nextIdx)}
          y={height - 10}
          textAnchor="middle"
          className="fill-sky-700 text-[10px] font-mono font-semibold"
        >
          +30d
        </text>
      </svg>
    </div>
  );
}

function RocCurveChart({ points }: { points: { fpr: number; tpr: number }[] }) {
  const size = 220;
  const pad = 28;
  const inner = size - pad * 2;
  const toX = (fpr: number) => pad + fpr * inner;
  const toY = (tpr: number) => size - pad - tpr * inner;

  const rocPath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.fpr).toFixed(1)} ${toY(pt.tpr).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-52 h-52 mx-auto">
      <rect x={pad} y={pad} width={inner} height={inner} fill="#F8FAFC" stroke="#E2E8F0" />
      <line x1={pad} y1={size - pad} x2={size - pad} y2={pad} stroke="#CBD5E1" strokeDasharray="3 3" />
      <path d={rocPath} fill="none" stroke="#DC2626" strokeWidth={2.2} />
      {points.map((pt, i) => (
        <circle key={i} cx={toX(pt.fpr)} cy={toY(pt.tpr)} r={2.5} fill="#DC2626" />
      ))}
      <text x={size / 2} y={size - 6} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
        FPR (1 - Especificidad)
      </text>
      <text
        x={10}
        y={size / 2}
        textAnchor="middle"
        transform={`rotate(-90 10 ${size / 2})`}
        className="fill-slate-500 text-[10px] font-mono"
      >
        TPR (Sensibilidad)
      </text>
    </svg>
  );
}

export default function MachineLearningLabMicroFrontend({ user }: MfeMountProps) {
  const [insights, setInsights] = useState<MLInsightsPayload | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [retraining, setRetraining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function loadInsights() {
    setLoading(true);
    setError(null);
    try {
      const nextInsights = await mlPredictionService.fetchInsights();
      setInsights(nextInsights);
      if (nextInsights.partForecasts.length > 0 && !selectedPartId) {
        setSelectedPartId(nextInsights.partForecasts[0].partId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando motor de Machine Learning.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t0 = performance.now();
    loadInsights().then(() => {
      signalBus.recordModuleLoadTime('prediccion-ml', performance.now() - t0);
    });
    const unsub = signalBus.subscribe((evt) => {
      if (evt.type === 'MOVEMENT_LOGGED' || evt.type === 'STOCK_UPDATED') {
        loadInsights();
      }
    });
    return unsub;
  }, [user.id]);

  async function handleRetrain() {
    setRetraining(true);
    setStatusMessage(null);
    try {
      const nextInsights = await mlPredictionService.retrainModels();
      setInsights(nextInsights);
      setStatusMessage(
        `Modelos reentrenados (${nextInsights.modelVersion}) sobre ${nextInsights.datasetSize} registros.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error durante el reentrenamiento.');
    } finally {
      setRetraining(false);
    }
  }

  async function handleValidateAnomaly(movementId: string) {
    try {
      await mlPredictionService.validateAnomaly(movementId);
      setStatusMessage('Movimiento auditado y marcado como Validado.');
      await loadInsights();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo validar la anomalía.');
    }
  }

  const activeForecast = useMemo(() => {
    if (!insights) return null;
    return (
      insights.partForecasts.find((p) => p.partId === selectedPartId) ||
      insights.partForecasts[0] ||
      null
    );
  }, [insights, selectedPartId]);

  if (loading) {
    return <div className="h-96 bg-white rounded-xl border border-slate-200 animate-pulse" />;
  }

  if (error || !insights) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
        {error || 'No hay datos ML disponibles.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Micro-Frontend Exclusivo Administrador · {insights.modelVersion} · {insights.datasetSize} registros
          </p>
          <h2 className="text-2xl font-semibold text-slate-900 mt-1">
            Predicción de Demanda y Detección de Anomalías (Machine Learning)
          </h2>
        </div>

        <button
          type="button"
          onClick={handleRetrain}
          disabled={retraining}
          className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap self-start lg:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${retraining ? 'animate-spin' : ''}`} />
          <span>{retraining ? 'Entrenando modelos...' : 'Reentrenar Modelos ML'}</span>
        </button>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Modelo Base (Referencia)</span>
            <span className="font-mono">OLS</span>
          </div>
          <h3 className="text-base font-semibold text-slate-900 mt-1">
            {insights.linearRegressionMetrics.modelName}
          </h3>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center border-t border-slate-100 pt-3">
            <div>
              <p className="text-xs text-slate-500">MAE</p>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-900">
                {insights.linearRegressionMetrics.mae}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">RMSE</p>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-900">
                {insights.linearRegressionMetrics.rmse}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">R²</p>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-900">
                {insights.linearRegressionMetrics.r2}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-sky-300 p-5">
          <div className="flex items-center justify-between text-xs text-sky-700 font-semibold">
            <span>Modelo Seleccionado en Producción</span>
            <span className="font-mono">24 árboles</span>
          </div>
          <h3 className="text-base font-semibold text-slate-900 mt-1">
            {insights.randomForestMetrics.modelName}
          </h3>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center border-t border-slate-100 pt-3">
            <div>
              <p className="text-xs text-slate-500">MAE</p>
              <p className="text-base font-semibold font-mono tabular-nums text-sky-700">
                {insights.randomForestMetrics.mae}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">RMSE</p>
              <p className="text-base font-semibold font-mono tabular-nums text-sky-700">
                {insights.randomForestMetrics.rmse}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">R²</p>
              <p className="text-base font-semibold font-mono tabular-nums text-sky-700">
                {insights.randomForestMetrics.r2}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Detección No Supervisada</span>
            <span className="font-mono">40 árboles</span>
          </div>
          <h3 className="text-base font-semibold text-slate-900 mt-1">
            {insights.anomalyMetrics.algorithm}
          </h3>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center border-t border-slate-100 pt-3">
            <div>
              <p className="text-xs text-slate-500">Precisión</p>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-900">
                {(insights.anomalyMetrics.precision * 100).toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Sensibilidad</p>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-900">
                {(insights.anomalyMetrics.recall * 100).toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">F1-Score</p>
              <p className="text-base font-semibold font-mono tabular-nums text-emerald-700">
                {(insights.anomalyMetrics.f1Score * 100).toFixed(1)}%
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Serie Histórica (12 Meses) y Pronóstico de Demanda (+30 Días)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Línea sólida: consumo real · Línea punteada azul: predicción Random Forest con intervalo de confianza
              </p>
            </div>
            <select
              value={activeForecast?.partId || ''}
              onChange={(e) => setSelectedPartId(e.target.value)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white max-w-xs"
            >
              {insights.partForecasts.map((pf) => (
                <option key={pf.partId} value={pf.partId}>
                  {pf.partCode} · {pf.partName}
                </option>
              ))}
            </select>
          </div>

          {activeForecast && (
            <>
              <ForecastChart series={activeForecast} />
              <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Stock Actual</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900">
                    {activeForecast.currentStock} uds
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Pronóstico 30 Días</p>
                  <p className="font-mono tabular-nums font-semibold text-sky-700">
                    {activeForecast.forecastNext30d} uds ({activeForecast.forecastConfidenceLow}–{activeForecast.forecastConfidenceHigh})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Cantidad Económica (EOQ)</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900">
                    {activeForecast.eoq} uds
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Cobertura Estimada</p>
                  <p
                    className={`font-mono tabular-nums font-semibold ${
                      activeForecast.alertLevel === 'critical' ? 'text-red-700' : 'text-slate-900'
                    }`}
                  >
                    {activeForecast.daysToStockout !== null ? `${activeForecast.daysToStockout} días` : 'N/A'}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-6">
          <h3 className="text-base font-semibold text-slate-900">Curva ROC · Isolation Forest</h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Evaluación de capacidad discriminativa frente a consumos irregulares y posibles mermas.
          </p>
          <RocCurveChart points={insights.anomalyMetrics.rocPoints} />
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-xs">
            <div>
              <p className="text-slate-500">VP</p>
              <p className="font-mono font-semibold text-slate-900">{insights.anomalyMetrics.truePositives}</p>
            </div>
            <div>
              <p className="text-slate-500">FP</p>
              <p className="font-mono font-semibold text-slate-900">{insights.anomalyMetrics.falsePositives}</p>
            </div>
            <div>
              <p className="text-slate-500">FN</p>
              <p className="font-mono font-semibold text-slate-900">{insights.anomalyMetrics.falseNegatives}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Consumos Irregulares Detectados por Isolation Forest ({insights.flaggedMovements.length})
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Repuesto</th>
                <th className="py-3 px-4">Tipo / Motivo</th>
                <th className="py-3 px-4 text-right">Cantidad</th>
                <th className="py-3 px-4 text-right">Anomaly Score</th>
                <th className="py-3 px-4 text-right">Acción Auditoría</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {insights.flaggedMovements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No existen movimientos anómalos pendientes de verificación.
                  </td>
                </tr>
              ) : (
                insights.flaggedMovements.map((mv) => (
                  <tr key={mv.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                      {mv.date.slice(0, 10)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-xs font-semibold text-slate-800">{mv.partCode}</span>
                      <p className="text-xs text-slate-700">{mv.partName}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {mv.type} · {mv.projectOrClient}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-red-700">
                      {mv.quantity} uds
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-red-700">
                      <span className="inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {mv.anomalyScore}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleValidateAnomaly(mv.id)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Validar Físicamente</span>
                      </button>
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
