import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  DcaConfig,
  ExchangeConfig,
  MarketData,
  P2PPlatform,
  TickerKey,
  WebhookEventRecord,
} from '../types';
import { formatTimeHHMM } from '../utils/formatters';
import { ExchangeLogo, P2PLogo } from './ExchangeLogo';

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'student';
  status: 'active' | 'expired';
  planType: 'annual' | 'lifetime';
  expiresAt: string;
  source: 'manual' | 'hotmart' | 'kiwify' | 'greenn';
}

interface AdminPanelProps {
  exchanges: ExchangeConfig[];
  p2pPlatforms: P2PPlatform[];
  dcaConfig: DcaConfig;
  market: MarketData | null;
  onRefreshConfig: () => Promise<void>;
  onRefreshMarket: () => void;
}

type AdminTab = 'exchanges' | 'p2p' | 'dca' | 'students' | 'apis';

const TICKER_OPTIONS: { value: TickerKey; label: string }[] = [
  { value: 'binance', label: 'Binance (BTCBRL)' },
  { value: 'mercadobitcoin', label: 'Mercado Bitcoin' },
  { value: 'foxbit', label: 'Foxbit' },
  { value: 'bitso', label: 'Bitso' },
  { value: 'novadax', label: 'NovaDAX' },
  { value: 'coingecko', label: 'CoinGecko (Ref.)' },
];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  exchanges,
  p2pPlatforms,
  dcaConfig,
  market,
  onRefreshConfig,
  onRefreshMarket,
}) => {
  const [tab, setTab] = useState<AdminTab>('students');
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const [exchangeDrafts, setExchangeDrafts] = useState<ExchangeConfig[]>(exchanges);
  const [p2pDrafts, setP2pDrafts] = useState<P2PPlatform[]>(p2pPlatforms);
  const [dcaDraft, setDcaDraft] = useState<DcaConfig>(dcaConfig);

  const [students, setStudents] = useState<AdminUserRow[]>([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPlan, setNewPlan] = useState<'annual' | 'lifetime'>('annual');

  const [webhookEvents, setWebhookEvents] = useState<WebhookEventRecord[]>([]);
  const [webhookSecretConfigured, setWebhookSecretConfigured] = useState<boolean>(false);

  useEffect(() => setExchangeDrafts(exchanges), [exchanges]);
  useEffect(() => setP2pDrafts(p2pPlatforms), [p2pPlatforms]);
  useEffect(() => setDcaDraft(dcaConfig), [dcaConfig]);

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    window.setTimeout(() => setToast(null), 3200);
  };

  const loadStudents = useCallback(async () => {
    try {
      const res = await apiFetch('/api/admin/users');
      if (!res.ok) return;
      const json = await res.json();
      setStudents(Array.isArray(json.users) ? json.users : []);
      setStudentsLoaded(true);
    } catch {
      showToast('Erro ao carregar alunos.', true);
    }
  }, []);

  const loadWebhookQueue = useCallback(async () => {
    try {
      const res = await apiFetch('/api/admin/webhook-events');
      if (!res.ok) return;
      const json = await res.json();
      setWebhookEvents(Array.isArray(json.events) ? json.events : []);
      setWebhookSecretConfigured(Boolean(json.secretConfigured));
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    if (tab === 'students' && !studentsLoaded) {
      void loadStudents();
      void loadWebhookQueue();
    }
    if (tab === 'apis') {
      void loadWebhookQueue();
    }
  }, [tab, studentsLoaded, loadStudents, loadWebhookQueue]);

  // Tab 1: Exchanges Save All
  const saveExchanges = async (nextList: ExchangeConfig[]) => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/admin/exchanges', {
        method: 'PUT',
        body: JSON.stringify({ exchanges: nextList }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        showToast(j.error || 'Erro ao salvar corretoras.', true);
        return;
      }
      await onRefreshConfig();
      showToast('Corretoras salvas no servidor.');
    } finally {
      setBusy(false);
    }
  };

  // Tab 2: P2P Save All
  const saveP2PList = async (nextList: P2PPlatform[]) => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/admin/p2p', {
        method: 'PUT',
        body: JSON.stringify({ p2pPlatforms: nextList }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        showToast(j.error || 'Erro ao salvar plataformas P2P.', true);
        return;
      }
      await onRefreshConfig();
      showToast('Plataformas P2P salvas no servidor.');
    } finally {
      setBusy(false);
    }
  };

  const addNewP2PDraft = () => {
    setP2pDrafts((prev) => [
      ...prev,
      {
        id: `p2p_${Date.now()}`,
        name: 'Nova plataforma P2P',
        profileTag: 'P2P Direto · Sem KYC',
        privacyLevel: 4,
        spreadPct: 3.5,
        complexity: 'Médio',
        acceptsPix: true,
        noKyc: true,
        beginnerFriendly: false,
        paymentMethods: ['Pix'],
        steps: [
          'Confirme a reputação da contraparte.',
          'Realize um teste com valor reduzido.',
          'Receba diretamente na sua carteira própria.',
        ],
        officialUrl: 'https://',
        active: true,
        order: prev.length + 1,
      },
    ]);
  };

  // Tab 3: DCA Config Save
  const saveDcaConfig = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/admin/dca-config', {
        method: 'PUT',
        body: JSON.stringify({ dcaConfig: dcaDraft }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        showToast(j.error || 'Erro ao salvar configurações DCA.', true);
        return;
      }
      await onRefreshConfig();
      showToast('Configurações do DCA Turbo salvas.');
    } finally {
      setBusy(false);
    }
  };

  // Tab 4: Student Actions
  const addStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newEmail.trim().toLowerCase(),
          name: newName.trim(),
          password: newPassword,
          planType: newPlan,
          role: 'student',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'Erro ao cadastrar aluno.', true);
        return;
      }
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      await loadStudents();
      showToast(`Acesso liberado para ${json.user?.email}.`);
    } finally {
      setBusy(false);
    }
  };

  const toggleStudentStatus = async (u: AdminUserRow) => {
    setBusy(true);
    const nextStatus = u.status === 'active' ? 'expired' : 'active';
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        showToast('Erro ao atualizar status.', true);
        return;
      }
      await loadStudents();
      showToast(nextStatus === 'active' ? 'Acesso reativado.' : 'Acesso revogado.');
    } finally {
      setBusy(false);
    }
  };

  const extendStudentYear = async (u: AdminUserRow) => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ extendYear: true }),
      });
      if (!res.ok) {
        showToast('Erro ao estender acesso.', true);
        return;
      }
      await loadStudents();
      showToast('Validade estendida em +1 ano.');
    } finally {
      setBusy(false);
    }
  };

  const deleteStudent = async (u: AdminUserRow) => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'Não foi possível remover.', true);
        return;
      }
      await loadStudents();
      showToast('Usuário removido.');
    } finally {
      setBusy(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.email.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  const webhookUrl = `${window.location.origin}/api/webhook/purchase`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC]">
          Painel Administrativo
        </h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Gerencie alunos (com e-mail e senha), taxas das corretoras, P2P, DCA Turbo e saúde das APIs.
        </p>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2 text-xs font-medium rounded-lg px-4 py-2.5 border ${
            toast.isError
              ? 'text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/30'
              : 'text-[#10B981] bg-[#10B981]/10 border-[#10B981]/30'
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Admin Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#11141B] border border-[#1E2430] w-fit max-w-full">
        {(
          [
            { id: 'students', label: 'Alunos' },
            { id: 'exchanges', label: 'Corretoras' },
            { id: 'p2p', label: 'Fora do Radar' },
            { id: 'dca', label: 'DCA Turbo' },
            { id: 'apis', label: 'Status das APIs' },
          ] as { id: AdminTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#F7931A] text-[#090B0E]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB: STUDENTS */}
      {tab === 'students' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => void addStudent(e)}
            className="bg-[#11141B] border border-[#1E2430] rounded-xl p-5 space-y-4"
          >
            <div className="text-sm font-medium text-[#F8FAFC]">
              Cadastrar ou atualizar aluno (e-mail + senha)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <label className="space-y-1">
                <span className="text-xs text-[#94A3B8]">E-mail</span>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="aluno@exemplo.com"
                  className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#94A3B8]">Senha (mín. 6 caract.)</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#94A3B8]">Nome (opcional)</span>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nome do aluno / gestor"
                  className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </label>
              <div className="flex gap-2">
                <select
                  value={newPlan}
                  onChange={(e) => setNewPlan(e.target.value as 'annual' | 'lifetime')}
                  className="bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-2 text-sm text-[#F8FAFC]"
                >
                  <option value="annual">Anual</option>
                  <option value="lifetime">Vitalício</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#F7931A] text-[#090B0E] text-sm font-semibold hover:bg-[#FF9F2E] whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Liberar
                </button>
              </div>
            </div>
          </form>

          <div className="bg-[#11141B] border border-[#1E2430] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E2430] flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-medium text-[#F8FAFC]">
                Usuários cadastrados ({students.length})
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Buscar por e-mail ou nome"
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#090B0E] border border-[#1E2430] text-xs text-[#F8FAFC]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2430] text-[11px] text-[#94A3B8]">
                    <th className="py-3 pl-5 pr-3 font-medium">Usuário</th>
                    <th className="py-3 px-3 font-medium">Perfil</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-3 font-medium">Validade</th>
                    <th className="py-3 pl-3 pr-5 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2430] text-xs">
                  {filteredStudents.map((u) => (
                    <tr key={u.id} className="hover:bg-[#161A23]/60">
                      <td className="py-3 pl-5 pr-3">
                        <div className="font-mono text-[#F8FAFC]">{u.email}</div>
                        {u.name && <div className="text-[#94A3B8] mt-0.5">{u.name}</div>}
                      </td>
                      <td className="py-3 px-3 text-[#94A3B8]">
                        {u.role === 'admin' ? 'Admin' : 'Aluno'} · {u.planType === 'lifetime' ? 'Vitalício' : 'Anual'}
                      </td>
                      <td className="py-3 px-3">
                        <span className={u.status === 'active' ? 'text-[#10B981] font-medium' : 'text-[#F59E0B] font-medium'}>
                          {u.status === 'active' ? 'Ativo' : 'Expirado'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-[#94A3B8]">
                        {u.planType === 'lifetime' ? 'Vitalício' : u.expiresAt}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap space-x-2">
                        {u.role !== 'admin' && (
                          <>
                            {u.planType !== 'lifetime' && (
                              <button
                                onClick={() => void extendStudentYear(u)}
                                className="text-[#F7931A] hover:text-[#FF9F2E] font-medium"
                              >
                                +1 ano
                              </button>
                            )}
                            <button
                              onClick={() => void toggleStudentStatus(u)}
                              className="inline-flex items-center text-[#94A3B8] hover:text-[#F8FAFC]"
                              title={u.status === 'active' ? 'Revogar acesso' : 'Reativar acesso'}
                            >
                              {u.status === 'active' ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5 text-[#10B981]" />}
                            </button>
                            <button
                              onClick={() => void deleteStudent(u)}
                              className="inline-flex items-center text-[#94A3B8] hover:text-red-400"
                              title="Remover"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-[#11141B] border border-[#1E2430] rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                Webhook Hotmart / Kiwify / Greenn
              </h3>
              <span className={`text-xs font-medium ${webhookSecretConfigured ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                {webhookSecretConfigured ? 'WEBHOOK_SECRET configurado' : 'Configure WEBHOOK_SECRET nas variáveis do servidor'}
              </span>
            </div>
            <div className="text-xs font-mono text-[#94A3B8] bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-2 break-all">
              POST {webhookUrl}
            </div>
            {webhookEvents.length > 0 && (
              <div className="pt-2 border-t border-[#1E2430] divide-y divide-[#1E2430]">
                {webhookEvents.slice(0, 8).map((ev) => (
                  <div key={ev.id} className="py-2 flex items-center justify-between text-xs gap-2">
                    <span className="font-mono text-[#F8FAFC]">{ev.email} · {ev.platform} · {ev.rawEvent}</span>
                    <span className={ev.synced ? 'text-[#10B981]' : 'text-[#94A3B8]'}>
                      {ev.synced ? 'Aplicado' : 'Pendente'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: EXCHANGES */}
      {tab === 'exchanges' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => void saveExchanges(exchangeDrafts)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F7931A] text-[#090B0E] text-xs font-semibold hover:bg-[#FF9F2E] disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              Salvar todas as corretoras
            </button>
          </div>
          {exchangeDrafts.map((ex, idx) => (
            <div key={ex.id} className="glass-panel border border-[#1E2430] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ExchangeLogo tickerKey={ex.tickerKey} name={ex.name} size={32} />
                  <input
                    value={ex.name}
                    onChange={(e) =>
                      setExchangeDrafts((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))
                    }
                    className="bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-1.5 text-sm font-semibold text-[#F8FAFC]"
                  />
                  <select
                    value={ex.tickerKey}
                    onChange={(e) =>
                      setExchangeDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, tickerKey: e.target.value as TickerKey } : r))
                      )
                    }
                    className="bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 text-xs text-[#94A3B8]"
                  >
                    {TICKER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-3 text-xs text-[#94A3B8]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ex.active}
                      onChange={(e) =>
                        setExchangeDrafts((prev) => prev.map((r, i) => (i === idx ? { ...r, active: e.target.checked } : r)))
                      }
                      className="accent-[#10B981]"
                    />
                    Ativa
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ex.supportsLightning}
                      onChange={(e) =>
                        setExchangeDrafts((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, supportsLightning: e.target.checked } : r))
                        )
                      }
                      className="accent-[#F7931A]"
                    />
                    Lightning
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Taxa Compra (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={ex.takerFeePct}
                    onChange={(e) =>
                      setExchangeDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, takerFeePct: Number(e.target.value) } : r))
                      )
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Spread est. (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={ex.spreadEstimatePct}
                    onChange={(e) =>
                      setExchangeDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, spreadEstimatePct: Number(e.target.value) } : r))
                      )
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Saque On-Chain (BTC)</span>
                  <input
                    type="number"
                    step="0.00001"
                    value={ex.withdrawFeeBtc}
                    onChange={(e) =>
                      setExchangeDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, withdrawFeeBtc: Number(e.target.value) } : r))
                      )
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Saque Lightning (sats)</span>
                  <input
                    type="number"
                    step="10"
                    value={ex.lightningFeeSats}
                    onChange={(e) =>
                      setExchangeDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, lightningFeeSats: Number(e.target.value) } : r))
                      )
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Link (https://)</span>
                  <input
                    type="url"
                    value={ex.signupUrl}
                    onChange={(e) =>
                      setExchangeDrafts((prev) => prev.map((r, i) => (i === idx ? { ...r, signupUrl: e.target.value } : r)))
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB: P2P */}
      {tab === 'p2p' && (
        <div className="space-y-4">
          <div className="flex justify-end gap-2">
            <button
              onClick={addNewP2PDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161A23] border border-[#1E2430] text-xs font-medium text-[#F8FAFC]"
            >
              <Plus className="w-3.5 h-3.5 text-[#F7931A]" />
              Adicionar plataforma
            </button>
            <button
              onClick={() => void saveP2PList(p2pDrafts)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F7931A] text-[#090B0E] text-xs font-semibold hover:bg-[#FF9F2E]"
            >
              <Save className="w-3.5 h-3.5" />
              Salvar todas
            </button>
          </div>
          {p2pDrafts.map((p, idx) => (
            <div key={p.id} className="glass-panel border border-[#1E2430] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <P2PLogo id={p.id} name={p.name} size={32} />
                  <input
                    value={p.name}
                    onChange={(e) =>
                      setP2pDrafts((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))
                    }
                    className="bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-1.5 text-sm font-semibold text-[#F8FAFC]"
                  />
                  <input
                    value={p.profileTag}
                    onChange={(e) =>
                      setP2pDrafts((prev) => prev.map((r, i) => (i === idx ? { ...r, profileTag: e.target.value } : r)))
                    }
                    className="bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-1.5 text-xs text-[#94A3B8] w-60"
                  />
                </div>
                <button
                  onClick={() => setP2pDrafts((prev) => prev.filter((item) => item.id !== p.id))}
                  aria-label="Remover plataforma"
                  className="p-1.5 rounded-lg border border-[#1E2430] text-[#94A3B8] hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Spread / Ágio (%)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={p.spreadPct}
                    onChange={(e) =>
                      setP2pDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, spreadPct: Number(e.target.value) } : r))
                      )
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Privacidade (1-5)</span>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={p.privacyLevel}
                    onChange={(e) =>
                      setP2pDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, privacyLevel: Number(e.target.value) } : r))
                      )
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Complexidade</span>
                  <select
                    value={p.complexity}
                    onChange={(e) =>
                      setP2pDrafts((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, complexity: e.target.value as P2PPlatform['complexity'] } : r
                        )
                      )
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    <option value="Fácil">Fácil</option>
                    <option value="Médio">Médio</option>
                    <option value="Avançado">Avançado</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#94A3B8]">Site (https://)</span>
                  <input
                    type="url"
                    value={p.officialUrl}
                    onChange={(e) =>
                      setP2pDrafts((prev) => prev.map((r, i) => (i === idx ? { ...r, officialUrl: e.target.value } : r)))
                    }
                    className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                  />
                </label>
              </div>
              <textarea
                rows={2}
                value={p.steps.join('\n')}
                onChange={(e) =>
                  setP2pDrafts((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, steps: e.target.value.split('\n') } : r))
                  )
                }
                className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-2 text-xs text-[#F8FAFC]"
              />
            </div>
          ))}
        </div>
      )}

      {/* TAB: DCA CONFIG */}
      {tab === 'dca' && (
        <div className="bg-[#11141B] border border-[#1E2430] rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { key: 'weightMayer', label: 'Mayer Multiple' },
              { key: 'weightRsi', label: 'RSI (14 dias)' },
              { key: 'weightDrawdown', label: 'Queda do ATH' },
              { key: 'weightFearGreed', label: 'Fear & Greed' },
            ].map(({ key, label }) => (
              <label key={key} className="space-y-1">
                <span className="text-[11px] text-[#94A3B8]">{label}</span>
                <input
                  type="number"
                  value={dcaDraft[key as keyof DcaConfig] as number}
                  onChange={(e) => setDcaDraft((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                  className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-2 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
            ))}
          </div>
          <div className="space-y-2 pt-4 border-t border-[#1E2430]">
            <label htmlFor="weekly-msg" className="block text-sm font-semibold text-[#F8FAFC]">
              Mensagem semanal opcional no topo do app
            </label>
            <textarea
              id="weekly-msg"
              rows={2}
              value={dcaDraft.weeklyMessage}
              onChange={(e) => setDcaDraft((p) => ({ ...p, weeklyMessage: e.target.value }))}
              placeholder="Ex: Semana de aporte disciplinado! Priorize autocustódia."
              className="w-full bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-2 text-sm text-[#F8FAFC]"
            />
            <input
              value={dcaDraft.weeklyMessageAuthor}
              onChange={(e) => setDcaDraft((p) => ({ ...p, weeklyMessageAuthor: e.target.value }))}
              className="w-full sm:w-72 bg-[#090B0E] border border-[#1E2430] rounded-lg px-3 py-1.5 text-xs text-[#94A3B8]"
            />
          </div>
          <div className="flex justify-end">
            <button
              onClick={() => void saveDcaConfig()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#F7931A] text-[#090B0E] text-sm font-semibold hover:bg-[#FF9F2E]"
            >
              <Save className="w-4 h-4" />
              Salvar configurações DCA
            </button>
          </div>
        </div>
      )}

      {/* TAB: API LOG */}
      {tab === 'apis' && (
        <div className="bg-[#11141B] border border-[#1E2430] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#1E2430] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-[#F8FAFC]">
              <Activity className="w-4 h-4 text-[#F7931A]" />
              Log das APIs de mercado (cache 60s)
            </div>
            <button
              onClick={onRefreshMarket}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F7931A] hover:text-[#FF9F2E]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Testar agora
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E2430] text-[11px] text-[#94A3B8]">
                  <th className="py-3 pl-5 pr-3 font-medium">Provedor</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium text-right">Latência</th>
                  <th className="py-3 px-3 font-medium">Último sucesso</th>
                  <th className="py-3 pl-3 pr-5 font-medium">Detalhe / Erro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2430]">
                {(market?.diagnostics || []).map((diag) => (
                  <tr key={diag.id}>
                    <td className="py-3 pl-5 pr-3 font-medium text-[#F8FAFC]">{diag.label}</td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          diag.status === 'ok'
                            ? 'text-[#10B981]'
                            : diag.status === 'fallback'
                            ? 'text-[#F59E0B]'
                            : 'text-red-400'
                        }
                      >
                        {diag.status === 'ok' ? 'Ativa' : diag.status === 'fallback' ? 'Fallback' : 'Erro'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#94A3B8]">
                      {diag.latencyMs} ms
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[#94A3B8]">
                      {formatTimeHHMM(diag.lastSuccessAt)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-[#94A3B8]">{diag.lastError || 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
