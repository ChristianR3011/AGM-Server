export type SignalType =
  | 'STOCK_UPDATED'
  | 'MOVEMENT_LOGGED'
  | 'MAINTENANCE_UPDATED'
  | 'ANOMALY_DETECTED'
  | 'MODEL_RETRAINED'
  | 'SURVEY_SUBMITTED'
  | 'MFE_MOUNTED';

export interface SignalEvent {
  id: string;
  type: SignalType;
  sourceMfe: string;
  targetMfes: string[];
  summary: string;
  timestamp: string;
  latencyMs?: number;
}

type SignalListener = (event: SignalEvent) => void;

class MicroFrontendSignalBus {
  private listeners = new Set<SignalListener>();
  private history: SignalEvent[] = [];
  private moduleLoadTimes = new Map<string, number>();

  emit(
    type: SignalType,
    sourceMfe: string,
    targetMfes: string[],
    summary: string,
    latencyMs?: number
  ): SignalEvent {
    const evt: SignalEvent = {
      id: `sig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      sourceMfe,
      targetMfes,
      summary,
      timestamp: new Date().toISOString(),
      latencyMs,
    };
    this.history = [evt, ...this.history].slice(0, 60);
    this.listeners.forEach((listener) => listener(evt));
    return evt;
  }

  subscribe(listener: SignalListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getHistory(): SignalEvent[] {
    return this.history;
  }

  recordModuleLoadTime(mfeId: string, loadMs: number) {
    this.moduleLoadTimes.set(mfeId, Number(loadMs.toFixed(1)));
  }

  getModuleLoadTimes(): Record<string, number> {
    return Object.fromEntries(this.moduleLoadTimes.entries());
  }
}

export const signalBus = new MicroFrontendSignalBus();
