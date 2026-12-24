import React, { useCallback, useEffect, useState } from 'react';
import {
  Gauge,
  HelpCircle,
  LogOut,
  Radar,
  Settings,
  Shield,
  WifiOff,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './lib/api';
import {
  DEFAULT_DCA_CONFIG,
  DEFAULT_EXCHANGES,
  DEFAULT_P2P_PLATFORMS,
} from './data/defaults';
import { useMarketData } from './hooks/useMarketData';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type { DcaConfig, ExchangeConfig, P2PPlatform, ToolTab, UnitMode } from './types';
import { formatBrl, formatPct, formatTimeHHMM } from './utils/formatters';
import { BrandMark } from './components/BrandMark';
import { PWAInstallButton } from './components/PWAInstallButton';
import { HelpModal } from './components/HelpModal';
import { LoginView, type SessionUser } from './components/LoginView';
import { RadarTool } from './components/RadarTool';
import { ForaDoRadarTool } from './components/ForaDoRadarTool';
import { DcaTurboTool } from './components/DcaTurboTool';
import { AdminPanel } from './components/AdminPanel';
import { AmbientParticles } from './components/AmbientParticles';

const UNIT_STORAGE_KEY = 'mestre_btc_unit_pref';

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [suggestedEmail, setSuggestedEmail] = useState('atlasfxoperacional2026@gmail.com');
  const [user, setUser] = useState<SessionUser | null>(null);

  const [activeTab, setActiveTab] = useState<ToolTab>('radar');
  const [helpOpen, setHelpOpen] = useState(false);

  const [unit, setUnit] = useState<UnitMode>(() => {
    try {
      return localStorage.getItem(UNIT_STORAGE_KEY) === 'btc' ? 'btc' : 'sats';
    } catch {
      return 'sats';
    }
  });

  const [exchanges, setExchanges] = useState<ExchangeConfig[]>(DEFAULT_EXCHANGES);
  const [p2pPlatforms, setP2pPlatforms] = useState<P2PPlatform[]>(DEFAULT_P2P_PLATFORMS);
  const [dcaConfig, setDcaConfig] = useState<DcaConfig>(DEFAULT_DCA_CONFIG);

  const isOnline = useOnlineStatus();
  const { data: market, loading: marketLoading, refreshing, error: marketError, refresh: refreshMarket } = useMarketData();

  const isAdmin = user?.role === 'admin';

  const toggleUnit = (next: UnitMode) => {
    setUnit(next);
    try {
      localStorage.setItem(UNIT_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota errors
    }
  };

  const loadAppConfigs = useCallback(async () => {
    try {
      const res = await apiFetch('/api/app-config');
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.exchanges)) setExchanges(json.exchanges);
      if (Array.isArray(json.p2pPlatforms)) setP2pPlatforms(json.p2pPlatforms);
      if (json.dcaConfig) setDcaConfig(json.dcaConfig);
    } catch {
      // Keep current config in memory
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (res.ok) {
          const json = await res.json();
          if (active) {
            setNeedsSetup(Boolean(json.needsSetup));
            if (json.suggestedEmail) setSuggestedEmail(String(json.suggestedEmail));
          }
        }
      } catch {
        // Proceed with login view
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = (sessionUser: SessionUser) => {
    setUser(sessionUser);
    setNeedsSetup(false);
    void loadAppConfigs();
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setActiveTab('radar');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#090B0E] text-[#F8FAFC] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <BrandMark size={40} />
          <div className="text-xs text-[#94A3B8]">Carregando...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        market={market}
        needsSetup={needsSetup}
        suggestedEmail={suggestedEmail}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const navItems: { id: ToolTab; label: string; shortLabel: string; Icon: React.FC<{ className?: string }> }[] = [
    { id: 'radar', label: 'Radar das Corretora$', shortLabel: 'Radar', Icon: Radar },
    { id: 'p2p', label: 'Fora do Radar', shortLabel: 'P2P', Icon: Shield },
    { id: 'dca', label: 'DCA Turbo', shortLabel: 'DCA Turbo', Icon: Gauge },
    ...(isAdmin ? [{ id: 'admin' as ToolTab, label: 'Painel Admin', shortLabel: 'Admin', Icon: Settings }] : []),
  ];

  const activeFallbackCount = (market?.diagnostics || []).filter((d) => d.status !== 'ok').length;

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F8FAFC] flex relative">
      <AmbientParticles density={38} />
      {/* Desktop Discrete Fixed Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-[#1E2430] bg-[#090B0E]/85 backdrop-blur-md sticky top-0 h-screen z-20">
        <div className="p-5 flex items-center gap-3 border-b border-[#1E2430]">
          <BrandMark size={32} />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F8FAFC] truncate">
              Mestre do Bitcoin
            </div>
            <div className="text-[11px] text-[#94A3B8] truncate">Discípulo de Satoshi</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#11141B]/90 text-[#F8FAFC] border border-[#F7931A]/40 shadow-[0_0_16px_-6px_rgba(247,147,26,0.45)]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#11141B]/50 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F7931A]' : ''}`} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1E2430] space-y-3">
          <div className="text-[11px] text-[#94A3B8] truncate font-mono">
            {user.email}
          </div>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#11141B] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair da conta
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-[#1E2430] bg-[#090B0E]/80 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <BrandMark size={28} />
            </div>
            <div className="flex items-center gap-2.5 font-mono tabular-nums text-xs min-w-0">
              <span className="text-[#F8FAFC] font-medium whitespace-nowrap">
                BTC {formatBrl(market?.spotBrl, 0)}
              </span>
              {market?.change24hPct != null && (
                <span
                  className={`hidden sm:inline whitespace-nowrap ${
                    market.change24hPct >= 0 ? 'text-[#10B981]' : 'text-[#94A3B8]'
                  }`}
                >
                  {formatPct(market.change24hPct, 2, true)}
                </span>
              )}
              {market?.fetchedAt && (
                <span className="hidden md:inline text-[#64748B] whitespace-nowrap">
                  · Atualizado {formatTimeHHMM(market.fetchedAt)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex items-center p-0.5 rounded-lg bg-[#11141B] border border-[#1E2430]"
              role="group"
              aria-label="Unidade de exibição"
            >
              <button
                onClick={() => toggleUnit('sats')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-colors whitespace-nowrap ${
                  unit === 'sats'
                    ? 'bg-[#F7931A] text-[#090B0E]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Sats
              </button>
              <button
                onClick={() => toggleUnit('btc')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-colors whitespace-nowrap ${
                  unit === 'btc'
                    ? 'bg-[#F7931A] text-[#090B0E]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                BTC
              </button>
            </div>

            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>

            <button
              onClick={() => setHelpOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#1E2430] bg-[#11141B] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
              aria-label="Como usar e suporte"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Como usar</span>
            </button>
          </div>
        </header>

        {dcaConfig.weeklyMessage && (
          <div className="border-b border-[#1E2430] bg-[#11141B] px-4 sm:px-6 py-2.5">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-[#F8FAFC] leading-relaxed">{dcaConfig.weeklyMessage}</p>
              <span className="text-[#F7931A] whitespace-nowrap font-medium">
                {dcaConfig.weeklyMessageAuthor}
              </span>
            </div>
          </div>
        )}

        {(!isOnline || marketError) && (
          <div className="border-b border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 sm:px-6 py-2 text-xs text-[#F59E0B] flex items-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>
              {!isOnline
                ? 'Modo offline — exibindo última cotação salva no dispositivo.'
                : `${marketError} Exibindo última leitura disponível.`}
            </span>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 lg:pb-10">
          {activeTab === 'radar' && (
            <RadarTool
              market={market}
              loading={marketLoading}
              refreshing={refreshing}
              onRefresh={refreshMarket}
              exchanges={exchanges}
              unit={unit}
            />
          )}

          {activeTab === 'p2p' && (
            <ForaDoRadarTool
              market={market}
              platforms={p2pPlatforms}
              unit={unit}
            />
          )}

          {activeTab === 'dca' && (
            <DcaTurboTool
              market={market}
              loading={marketLoading}
              refreshing={refreshing}
              onRefresh={refreshMarket}
              config={dcaConfig}
              unit={unit}
            />
          )}

          {activeTab === 'admin' && isAdmin && (
            <AdminPanel
              exchanges={exchanges}
              p2pPlatforms={p2pPlatforms}
              dcaConfig={dcaConfig}
              market={market}
              onRefreshConfig={loadAppConfigs}
              onRefreshMarket={refreshMarket}
            />
          )}

          {isAdmin && activeFallbackCount > 0 && activeTab !== 'admin' && (
            <div className="mt-6 text-[11px] text-[#94A3B8]">
              Nota admin: {activeFallbackCount} fonte(s) de mercado em fallback no momento.{' '}
              <button
                onClick={() => setActiveTab('admin')}
                className="text-[#F7931A] underline underline-offset-2"
              >
                Ver log
              </button>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#1E2430] bg-[#090B0E]/95 backdrop-blur px-2 pt-1.5 pb-safe"
        aria-label="Navegação principal"
      >
        <div className={`grid ${navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'} gap-1`}>
          {navItems.map(({ id, shortLabel, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[11px] font-medium transition-colors ${
                  active ? 'text-[#F7931A]' : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-full">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
