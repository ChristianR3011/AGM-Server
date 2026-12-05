import { Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  BrainCircuit,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { api, setAuthToken } from '../api/client';
import AuthScreen from '../components/AuthScreen';
import type { AuthStatusResponse, AuthUser } from '../types/agm';
import { MfeErrorBoundary } from './MfeErrorBoundary';
import QuickSearchPalette from './QuickSearchPalette';
import { getModulesForRole, type MfeNavigationContext } from './mfeRegistry';
import { signalBus, type SignalEvent } from './signalBus';

const MODULE_ICONS: Record<string, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  inventario: Package,
  mantenimiento: Wrench,
  'prediccion-ml': BrainCircuit,
  reportes: BarChart3,
  admin: Users,
};

export default function ShellHost() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeMfeId, setActiveMfeId] = useState<string>('dashboard');
  const [navContext, setNavContext] = useState<MfeNavigationContext | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [latestSignal, setLatestSignal] = useState<SignalEvent | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  async function refreshAuthStatus() {
    try {
      const status = await api.getAuthStatus();
      setAuthStatus(status);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'No se pudo conectar con el servidor AGM.');
    }
  }

  useEffect(() => {
    refreshAuthStatus();
  }, []);

  useEffect(() => {
    function handleGlobalShortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && user) {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, [user]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = signalBus.subscribe((evt) => {
      if (evt.type !== 'MFE_MOUNTED') {
        setLatestSignal(evt);
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setLatestSignal(null), 4500);
      }
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsub();
    };
  }, []);

  const authorizedModules = useMemo(() => {
    if (!user) return [];
    return getModulesForRole(user.role);
  }, [user]);

  const activeModule = useMemo(() => {
    if (authorizedModules.length === 0) return null;
    return authorizedModules.find((m) => m.id === activeMfeId) || authorizedModules[0];
  }, [authorizedModules, activeMfeId]);

  useEffect(() => {
    if (activeModule && user) {
      signalBus.emit(
        'MFE_MOUNTED',
        'shell',
        [activeModule.id],
        `Micro-frontend "${activeModule.title}" montado para ${user.role}`
      );
    }
  }, [activeModule?.id, user?.id]);

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setActiveMfeId('dashboard');
    setNavContext(null);
    setSearchOpen(false);
    refreshAuthStatus();
  }

  function handleNavigate(mfeId: string, context?: MfeNavigationContext) {
    const allowed = authorizedModules.some((m) => m.id === mfeId);
    if (allowed) {
      setActiveMfeId(mfeId);
      setNavContext(context || null);
      setMobileMenuOpen(false);
    }
  }

  if (bootError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-xl p-6 text-center">
          <p className="text-sm font-semibold text-red-700">{bootError}</p>
          <button
            type="button"
            onClick={() => {
              setBootError(null);
              refreshAuthStatus();
            }}
            className="mt-4 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
          >
            Reintentar conexión
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Inicializando AGM Server...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        authStatus={authStatus}
        onAuthenticated={(authenticatedUser) => {
          setUser(authenticatedUser);
          setActiveMfeId('dashboard');
          setNavContext(null);
        }}
        onStatusRefresh={refreshAuthStatus}
      />
    );
  }

  const isAdmin = user.role === 'admin';
  const ActiveComponent = activeModule?.component;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Shell Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r ${
          isAdmin ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-slate-900 border-slate-800 text-slate-100'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10">
          <div className="bg-white rounded-xl px-3 py-2 inline-flex items-center justify-center w-full">
            <img
              src="/assets/aistudio/image_4127f7ca.png"
              alt="AGM Server SAC"
              referrerPolicy="no-referrer"
              className="h-10 w-auto object-contain"
            />
          </div>
          <p className="mt-2.5 text-xs text-slate-400">
            {isAdmin ? 'Panel Administrador' : 'Panel Trabajador · Taller'}
          </p>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="mt-4 w-full px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-300 flex items-center justify-between transition-colors"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">Búsqueda rápida...</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400 shrink-0">Ctrl+K</span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <p className="px-3 pb-2 text-xs font-medium text-slate-400">
            Módulos ({authorizedModules.length})
          </p>
          {authorizedModules.map((mod) => {
            const Icon = MODULE_ICONS[mod.id] || ClipboardList;
            const isActive = activeModule?.id === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleNavigate(mod.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left whitespace-nowrap ${
                  isActive
                    ? isAdmin
                      ? 'bg-sky-700 text-white'
                      : 'bg-teal-700 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{mod.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-white truncate">{user.fullName}</p>
            <p className="text-slate-400 truncate mt-0.5">
              {isAdmin ? 'Administrador' : 'Trabajador'} · {user.specialty}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-full bg-slate-950 text-slate-100 flex flex-col z-10"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
                <div className="bg-white rounded-lg px-2.5 py-1.5 inline-flex items-center">
                  <img
                    src="/assets/aistudio/image_4127f7ca.png"
                    alt="AGM Server SAC"
                    referrerPolicy="no-referrer"
                    className="h-8 w-auto object-contain"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-slate-400 hover:text-white p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1">
                {authorizedModules.map((mod) => {
                  const Icon = MODULE_ICONS[mod.id] || ClipboardList;
                  const isActive = activeModule?.id === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => handleNavigate(mod.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-left ${
                        isActive
                          ? isAdmin
                            ? 'bg-sky-700 text-white'
                            : 'bg-teal-700 text-white'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{mod.shortLabel}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-2 rounded-lg bg-white/10 text-xs font-semibold text-white flex items-center justify-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cerrar Sesión</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Shell Viewport */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-slate-200 text-slate-700"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 flex items-center gap-2.5 truncate">
              <img
                src="/assets/aistudio/image_4127f7ca.png"
                alt="AGM Server SAC"
                referrerPolicy="no-referrer"
                className="h-7 w-auto object-contain shrink-0 lg:hidden"
              />
              <span className="hidden lg:inline font-semibold text-slate-900 whitespace-nowrap">
                AGM Server SAC
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate font-medium text-slate-700">{activeModule?.title}</span>
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Búsqueda Rápida</span>
            </button>
          </div>
        </header>

        {/* Cross-MFE Signal Notification */}
        <AnimatePresence>
          {latestSignal && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="bg-sky-50 border-b border-sky-200 px-6 py-2 text-xs text-sky-900 flex items-center justify-between gap-4"
            >
              <div className="truncate">
                <span className="font-medium">{latestSignal.summary}</span>
                <span className="mx-2 text-sky-400" aria-hidden="true">·</span>
                <span className="font-mono text-sky-700">{latestSignal.sourceMfe}</span>
              </div>
              <button
                type="button"
                onClick={() => setLatestSignal(null)}
                className="text-sky-700 hover:text-sky-900 font-semibold whitespace-nowrap"
              >
                Ocultar
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 p-5 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeModule && ActiveComponent && (
            <MfeErrorBoundary key={activeModule.id} mfeName={activeModule.title}>
              <Suspense
                fallback={
                  <div className="py-16 text-center text-sm text-slate-500">
                    Cargando módulo {activeModule.title}...
                  </div>
                }
              >
                <motion.div
                  key={activeModule.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  <ActiveComponent
                    user={user}
                    onNavigate={handleNavigate}
                    navigationContext={navContext}
                    onConsumeContext={() => setNavContext(null)}
                  />
                </motion.div>
              </Suspense>
            </MfeErrorBoundary>
          )}
        </main>
      </div>

      <QuickSearchPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        user={user}
        authorizedModules={authorizedModules}
        onNavigate={handleNavigate}
      />
    </div>
  );
}
