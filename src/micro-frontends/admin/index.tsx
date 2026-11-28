import { useEffect, useState, type FormEvent } from 'react';
import { Activity, Eye, EyeOff, Layers, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { api } from '../../api/client';
import { MFE_REGISTRY, type MfeMountProps } from '../../shell/mfeRegistry';
import { signalBus, type SignalEvent } from '../../shell/signalBus';
import type { AuditLogEntry, AuthUser, UserRole } from '../../types/agm';

export default function AdminArchitectureMicroFrontend({ user }: MfeMountProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [signalHistory, setSignalHistory] = useState<SignalEvent[]>(signalBus.getHistory());
  const [moduleLoads, setModuleLoads] = useState<Record<string, number>>(signalBus.getModuleLoadTimes());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('worker');
  const [specialty, setSpecialty] = useState('Técnico Biomédico');
  const [creating, setCreating] = useState(false);

  async function loadAdminData() {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, auditRes] = await Promise.all([api.getUsers(), api.getAuditLogs()]);
      setUsers(usersRes.users);
      setAuditLogs(auditRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando datos de administración.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t0 = performance.now();
    loadAdminData().then(() => {
      signalBus.recordModuleLoadTime('admin', performance.now() - t0);
      setModuleLoads(signalBus.getModuleLoadTimes());
    });

    const unsub = signalBus.subscribe(() => {
      setSignalHistory([...signalBus.getHistory()]);
      setModuleLoads(signalBus.getModuleLoadTimes());
    });
    return unsub;
  }, [user.id]);

  function applyQuickPreset(targetRole: UserRole, presetSpecialty: string) {
    setRole(targetRole);
    setSpecialty(presetSpecialty);
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setCreating(true);
    try {
      const res = await api.createUser({
        username: username.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        specialty: specialty.trim(),
      });
      setUsers((prev) => [...prev, res.user]);
      setUsername('');
      setFullName('');
      setEmail('');
      setPassword('');
      setFeedback(
        `Cuenta creada para ${res.user.fullName} (usuario: ${res.user.username}, rol: ${
          res.user.role === 'admin' ? 'Administrador' : 'Trabajador'
        }).`
      );
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el usuario.');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(target: AuthUser) {
    setError(null);
    try {
      const res = await api.updateUser(target.id, { active: !target.active });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      setFeedback(`Usuario ${res.user.username} ${res.user.active ? 'activado' : 'desactivado'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el usuario.');
    }
  }

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-slate-200">
        <p className="text-xs font-medium text-slate-500">
          Gobernanza de Accesos y Arquitectura Shell + Micro-Frontends
        </p>
        <h2 className="text-2xl font-semibold text-slate-900 mt-1">
          Personal, Control de Roles y Arquitectura MFE
        </h2>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCreateUser}
          className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-sky-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Crear Acceso para Trabajador o Admin
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyQuickPreset('worker', 'Técnico Biomédico')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                role === 'worker' && specialty === 'Técnico Biomédico'
                  ? 'bg-teal-50 border-teal-300 text-teal-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              Técnico Biomédico
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('admin', 'Jefatura de Operaciones')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                role === 'admin'
                  ? 'bg-sky-50 border-sky-300 text-sky-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              Administrador
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Usuario</label>
              <input
                required
                minLength={3}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="tecnico1"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Rol asignado</label>
              <select
                value={role}
                onChange={(e) => {
                  const r = e.target.value as UserRole;
                  setRole(r);
                  setSpecialty(r === 'admin' ? 'Jefatura de Operaciones' : 'Técnico Biomédico');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="worker">Trabajador / Técnico</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nombre completo</label>
            <input
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ej. Carlos Mendoza Quispe"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Especialidad / Área</label>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="Técnico Biomédico">Técnico Biomédico</option>
                <option value="Jefatura de Operaciones">Jefatura de Operaciones</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Correo (opcional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tecnico@agmserver.pe"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Contraseña (mín. 4 caracteres)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingresa contraseña inicial"
                className="w-full pl-3 pr-10 py-2 text-sm rounded-lg border border-slate-300"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold transition-colors"
          >
            {creating ? 'Creando cuenta...' : 'Registrar Usuario en AGM Server'}
          </button>
        </form>

        <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-700" />
              <h3 className="text-base font-semibold text-slate-900">
                Cuentas Activas del Personal ({users.length})
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Colaborador</th>
                  <th className="py-3 px-4">Usuario</th>
                  <th className="py-3 px-4">Rol / Panel</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Cargando personal...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No hay cuentas registradas en base local todavía. Crea tu primer trabajador a la izquierda.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{u.fullName}</p>
                        <p className="text-xs text-slate-500">{u.specialty}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{u.username}</td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={u.role === 'admin' ? 'text-sky-700' : 'text-teal-700'}>
                          {u.role === 'admin' ? 'Administrador (6 MFEs)' : 'Trabajador (4 MFEs)'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        {u.active ? (
                          <span className="text-emerald-700">Activo</span>
                        ) : (
                          <span className="text-slate-400">Desactivado</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          disabled={u.id === user.id}
                          className="text-xs font-semibold text-slate-700 hover:text-slate-900 disabled:opacity-40"
                        >
                          {u.active ? 'Desactivar' : 'Reactivar'}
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

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-700" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Registro de Micro-Frontends Independientes y Matriz de Comunicación
              </h3>
              <p className="text-xs text-slate-500">
                Contenedor Shell (`src/shell/`) + remotos independientes (`inventario` y `mantenimiento`)
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
                <th className="py-3 px-4">Remoto MFE</th>
                <th className="py-3 px-4">Roles Autorizados</th>
                <th className="py-3 px-4">Señales Emitidas</th>
                <th className="py-3 px-4">Señales Consumidas</th>
                <th className="py-3 px-4 text-right">Tiempo Carga</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {MFE_REGISTRY.map((mod) => (
                <tr key={mod.id} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-slate-900">{mod.title}</p>
                    <p className="font-mono text-slate-500">
                      {mod.remoteName} · {mod.exposedComponent}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 font-medium text-slate-700">
                    {mod.roles.map((r) => (r === 'admin' ? 'Administrador' : 'Trabajador')).join(' · ')}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-600">{mod.emitsSignals.join(', ')}</td>
                  <td className="py-3.5 px-4 font-mono text-slate-600">{mod.consumesSignals.join(', ')}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-sky-700">
                    {moduleLoads[mod.id] ? `${moduleLoads[mod.id]} ms` : 'Bajo demanda'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-sky-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Bus de Señales Entre Micro-Frontends ({signalHistory.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {signalHistory.map((sig) => (
              <div key={sig.id} className="px-6 py-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-sky-700">{sig.type}</span>
                  <span className="font-mono text-slate-400">{sig.timestamp.slice(11, 19)}</span>
                </div>
                <p className="text-slate-800 mt-0.5">{sig.summary}</p>
                <p className="text-slate-500 font-mono mt-0.5">
                  {sig.sourceMfe} → {sig.targetMfes.join(', ')}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Bitácora de Auditoría del Sistema ({auditLogs.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {auditLogs.slice(0, 25).map((log) => (
              <div key={log.id} className="px-6 py-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-800">{log.action}</span>
                  <span className="font-mono text-slate-400">{log.timestamp.slice(0, 16).replace('T', ' ')}</span>
                </div>
                <p className="text-slate-700 mt-0.5">{log.detail}</p>
                <p className="text-slate-500 mt-0.5">
                  {log.userName} · Rol: {log.role}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
