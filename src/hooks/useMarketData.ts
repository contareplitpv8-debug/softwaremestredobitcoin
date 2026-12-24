import { useCallback, useEffect, useState } from 'react';
import type { MarketData } from '../types';

const STORAGE_KEY = 'mestre_btc_last_market_v1';

function readCachedMarket(): MarketData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MarketData;
  } catch {
    return null;
  }
}

export function useMarketData() {
  const [data, setData] = useState<MarketData | null>(() => readCachedMarket());
  const [loading, setLoading] = useState<boolean>(() => !readCachedMarket());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const url = force ? '/api/market-data?refresh=1' : '/api/market-data';
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        throw new Error(`Falha ao consultar cotações (HTTP ${res.status})`);
      }
      const json = (await res.json()) as MarketData;
      setData(json);
      setError(null);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(json));
      } catch {
        // Ignore quota errors on local cache
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar dados de mercado.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    const interval = window.setInterval(() => {
      load(false);
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [load]);

  return { data, loading, refreshing, error, refresh: () => load(true) };
}
