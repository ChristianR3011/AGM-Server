import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { api, setAuthToken } from '../api/client';
import type { AuthStatusResponse, AuthUser, UserRole } from '../types/agm';

interface AuthScreenProps {
  authStatus: AuthStatusResponse;
  onAuthenticated: (user: AuthUser) => void;
  onStatusRefresh: () => void;
}

export default function AuthScreen({ authStatus, onAuthenticated, onStatusRefresh }: AuthScreenProps) {
  const needsBootstrap = !authStatus.adminClaimed && !authStatus.envPasscodeConfigured;

  const [roleTab, setRoleTab] = useState<UserRole>('admin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Bootstrap form states
  const [fullName, setFullName] = useState('Administrador Principal AGM');
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminEmail, setAdminEmail] = useState('admin@agmserver.pe');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showBootPassword, setShowBootPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleBootstrap(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (adminPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    if (adminPassword.length < 4) {
      setError('La contraseña de administrador debe tener al menos 4 caracteres.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.bootstrapAdmin({
        fullName: fullName.trim() || 'Administrador AGM',
        username: adminUsername.trim() || 'admin',
        email: adminEmail.trim(),
        password: adminPassword,
      });
      setAuthToken(res.token);
      onStatusRefresh();
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la configuración inicial.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login({
        username: username.trim(),
        password,
        expectedRole: roleTab,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Credenciales inválidas.';
      if (roleTab === 'admin' && authStatus.envPasscodeConfigured && msg.toLowerCase().includes('incorrectos')) {
        setError(
          'Usuario o contraseña incorrectos. Si el entorno usa ADMIN_PASSCODE en Settings -> Secrets, verifica que coincida con tu contraseña configurada.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-8 sm:p-10"
      >
        <div className="flex items-center justify-between gap-4 pb-6 mb-6 border-b border-slate-100">
          <div className="flex items-center gap-2.5 text-sky-700">
            <Activity className="w-5 h-5 shrink-0" />
            <span className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap">
              AGM Server
            </span>
          </div>
          <span className="text-xs text-slate-500 whitespace-nowrap">Lima, Perú</span>
        </div>

        {needsBootstrap ? (
          <div>
            <div className="flex items-center gap-2 text-sky-700 text-xs font-semibold mb-2">
              <KeyRound className="w-4 h-4" />
              <span>Configuración Inicial Única</span>
            </div>
            <h1 className="text-2xl font-semibold text-slate-900">Activar Cuenta Administrador</h1>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Registra la clave de acceso para el usuario <span className="font-mono font-semibold">admin</span> y
              accede al panel principal.
            </p>

            <form onSubmit={handleBootstrap} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="boot-fullname">
                  Nombre completo
                </label>
                <input
                  id="boot-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Administrador Principal AGM"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="boot-username">
                    Usuario de acceso
                  </label>
                  <input
                    id="boot-username"
                    type="text"
                    required
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="boot-email">
                    Correo corporativo
                  </label>
                  <input
                    id="boot-email"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@agmserver.pe"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="boot-password">
                  Contraseña (mín. 4 caracteres)
                </label>
                <div className="relative">
                  <input
                    id="boot-password"
                    type={showBootPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Ingresa tu contraseña"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowBootPassword((v) => !v)}
                    aria-label={showBootPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showBootPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="boot-confirm">
                  Confirmar contraseña
                </label>
                <input
                  id="boot-confirm"
                  type={showBootPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la contraseña"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                />
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
              >
                <span>{loading ? 'Configurando...' : 'Guardar Acceso e Ingresar'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        ) : (
          <div>
            <p className="text-xs font-medium text-slate-500">Acceso Seguro por Rol</p>
            <h1 className="text-2xl font-semibold text-slate-900 mt-1">Iniciar Sesión</h1>
            <p className="mt-1 text-sm text-slate-600">
              Elige tu perfil para cargar los módulos autorizados en tu mesa de trabajo.
            </p>

            {/* Segmented Role Access Selector */}
            <div className="mt-6 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setRoleTab('admin');
                  setError(null);
                }}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  roleTab === 'admin'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-sky-700" />
                <span>Administrador</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRoleTab('worker');
                  setError(null);
                }}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  roleTab === 'worker'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 text-teal-700" />
                <span>Trabajador / Técnico</span>
              </button>
            </div>

            {roleTab === 'worker' && authStatus.workerCount === 0 && (
              <div className="mt-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
                Aún no hay cuentas de trabajadores registradas. Ingresa como{' '}
                <span className="font-semibold">Administrador</span> y crea los usuarios de taller en el módulo{' '}
                <span className="font-semibold">Admin y Roles</span>.
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="login-username">
                  {roleTab === 'admin' ? 'Usuario Administrador' : 'Usuario de Trabajador / Técnico'}
                </label>
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={roleTab === 'admin' ? 'admin' : 'ej. tecnico1'}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="login-password">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Ingresa tu contraseña"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`w-full py-2.5 px-4 rounded-lg text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap ${
                  roleTab === 'admin'
                    ? 'bg-sky-700 hover:bg-sky-800'
                    : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                <Lock className="w-4 h-4" />
                <span>
                  {loading
                    ? 'Verificando acceso...'
                    : roleTab === 'admin'
                      ? 'Ingresar como Administrador'
                      : 'Ingresar como Trabajador'}
                </span>
              </button>
            </form>
          </div>
        )}
      </motion.div>
    </div>
  );
}
