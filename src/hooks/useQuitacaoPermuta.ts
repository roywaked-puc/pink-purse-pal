import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useApp } from '@/contexts/AppContext';
import { useUserSettings } from './useUserSettings';
import { useExtratoPermuta } from './usePermuta';
import { sanitizeDbError } from '@/lib/sanitizeError';
import { getAppointmentDescription } from '@/lib/maintenance';
import { calcularQuitacao, linhaDoExtrato, montarQuitacaoComSaldoAnterior, type AtendimentoAntigoReferencia, type TransacaoAntigaPermuta } from '@/lib/permutaQuitacao';

/** Quitação da ficha; a quebra legada é opcional para não alterar a lista geral de Permutas. */
export function useQuitacaoPermuta(clientId?: string, quebrarSaldoAnterior = false) {
  const { user } = useAuth();
  const { data: settings } = useUserSettings();
  const { appointments, getServiceById } = useApp();
  const extratoQuery = useExtratoPermuta(clientId);
  const ativo = Boolean(user && settings?.permuta_corte_em && clientId && quebrarSaldoAnterior);
  const saldosQuery = useQuery({
    queryKey: ['permuta-saldos-iniciais', user?.id, clientId],
    enabled: ativo,
    queryFn: async () => {
      const { data, error } = await supabase.from('permuta_lancamentos').select('id, conta_legada_id').eq('client_id', clientId!).eq('tipo', 'saldo_inicial');
      if (error) throw sanitizeDbError(error);
      return (data ?? []).map(s => ({ id: s.id, contaLegadaId: s.conta_legada_id }));
    },
  });
  const contaIds = useMemo(() => [...new Set((saldosQuery.data ?? []).map(s => s.contaLegadaId).filter((id): id is string => Boolean(id)))].sort(), [saldosQuery.data]);
  const antigasQueries = useQueries({
    queries: contaIds.map(contaId => ({
      queryKey: ['permuta-transacoes-legadas', user?.id, contaId],
      enabled: ativo,
      queryFn: async (): Promise<TransacaoAntigaPermuta[]> => {
        const { data, error } = await supabase.from('permuta_transacoes_legadas').select('transaction_id, date, description, appointment_id, valor_assinado_bruto').eq('conta_legada_id', contaId).order('date');
        if (error) throw sanitizeDbError(error);
        return (data ?? []).filter(t => t.transaction_id && t.date).map(t => ({ id: t.transaction_id!, data: t.date!, descricao: t.description, appointmentId: t.appointment_id, valor: Number(t.valor_assinado_bruto ?? 0) }));
      },
    })),
  });
  const atendimentos = useMemo(() => Object.fromEntries(appointments.map(a => [a.id, { data: a.date.toISOString(), descricao: getAppointmentDescription(a, a.serviceId ? getServiceById(a.serviceId) : undefined) }])) as Record<string, AtendimentoAntigoReferencia>, [appointments, getServiceById]);
  const erroAntigo = saldosQuery.error ?? antigasQueries.find(q => q.error)?.error;
  const carregandoAntigos = ativo && (saldosQuery.isLoading || antigasQueries.some(q => q.isLoading));
  const pronto = !ativo || (!carregandoAntigos && !erroAntigo);
  const calculado = useMemo(() => {
    const extrato = extratoQuery.data ?? [];
    if (!pronto || !ativo) return { linhas: extrato.map(linhaDoExtrato), quebras: [] };
    const transacoesPorConta = Object.fromEntries(contaIds.map((id, i) => [id, antigasQueries[i].data ?? []]));
    return montarQuitacaoComSaldoAnterior(extrato, saldosQuery.data ?? [], transacoesPorConta, atendimentos);
  }, [extratoQuery.data, pronto, ativo, saldosQuery.data, atendimentos, contaIds, antigasQueries]);
  const quitacao = useMemo(() => calcularQuitacao(calculado.linhas), [calculado.linhas]);
  return {
    extrato: extratoQuery.data ?? [],
    linhasQuitacao: calculado.linhas,
    quitacao,
    quebras: calculado.quebras,
    quebraAtiva: ativo && pronto && calculado.quebras.length > 0,
    isLoading: extratoQuery.isLoading || carregandoAntigos,
    isFetching: extratoQuery.isFetching || saldosQuery.isFetching || antigasQueries.some(q => q.isFetching),
    error: extratoQuery.error ?? erroAntigo,
    refetch: async () => { await Promise.all([extratoQuery.refetch(), saldosQuery.refetch(), ...antigasQueries.map(q => q.refetch())]); },
  };
}
