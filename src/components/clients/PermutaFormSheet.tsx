import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { simularQuitacao, textoMudancaQuitacao } from '@/lib/permutaQuitacao';
import { toast } from 'sonner';
import { FormSheet } from '@/components/ds/FormSheet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ConfirmarPermutaDialog } from './ConfirmarPermutaDialog';
import { useApp } from '@/contexts/AppContext';
import { useMutacoesPermuta } from '@/hooks/usePermuta';
import { useQuitacaoPermuta } from '@/hooks/useQuitacaoPermuta';
import { dinheiroPermuta, contasAcertoPermuta, categoriasAcertoPermuta, rotuloSaldoAnterior, avisoFilaSaldoAnterior, type LinhaPermuta } from '@/lib/permutaExtrato';
import type { Client } from '@/types';

const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export function PermutaFormSheet({ cliente, saldo = 0, tipo, linha, valorInicial, quebrarSaldoAnterior = false, onClose, onSalvo }: { cliente?: Client; saldo?: number; tipo: 'fui_atendida' | 'ajuste' | 'acerto'; linha?: LinhaPermuta; valorInicial?: number; quebrarSaldoAnterior?: boolean; onClose: () => void; onSalvo?: () => void }) {
  const { clients, accounts, categories } = useApp();
  const { salvar, acerto } = useMutacoesPermuta();
  const [clientId, setClientId] = useState(cliente?.id ?? '');
  const { extrato, linhasQuitacao, isFetching } = useQuitacaoPermuta(cliente ? cliente.id : clientId || undefined, quebrarSaldoAnterior);
  const [descricao, setDescricao] = useState(linha?.descricao ?? '');
  const [valor, setValor] = useState(valorInicial ? String(valorInicial) : linha ? String(tipo === 'fui_atendida' ? Math.abs(linha.valor) : linha.valor) : tipo === 'acerto' && saldo ? String(Math.abs(saldo)) : '');
  const [data, setData] = useState(linha ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(linha.date)) : hoje());
  const [direcao, setDirecao] = useState<'recebido' | 'pago'>(saldo < 0 ? 'pago' : 'recebido');
  const [scope, setScope] = useState<'empresa' | 'pessoal'>('empresa');
  const [conta, setConta] = useState('');
  const [categoria, setCategoria] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const numero = Number(valor.replace(',', '.'));
  const valorAssinado = tipo === 'fui_atendida' || (tipo === 'acerto' && direcao === 'recebido') ? -Math.abs(numero) : numero;
  const saldoAtual = cliente ? saldo : extrato.filter(l => l.client_id === clientId).reduce((s, l) => s + l.valor, 0);
  const saldoApos = saldoAtual - (linha?.valor ?? 0) + valorAssinado;
  const primeiro = (cliente?.name ?? clients.find(c => c.id === clientId)?.name ?? 'cliente').trim().split(/\s+/)[0];
  const dataIso = data ? new Date(`${data}T12:00:00-03:00`).toISOString() : '';
  const simulacao = useMemo(() => {
    if (tipo === 'ajuste' || !clientId || !dataIso || !Number.isFinite(numero) || numero <= 0) return null;
    return simularQuitacao(linhasQuitacao, { id: '__novo__', origem: 'lancamento', tipo: tipo === 'acerto' ? (direcao === 'recebido' ? 'acerto_recebido' : 'acerto_pago') : 'fui_atendida', data: dataIso, createdAt: new Date().toISOString(), valor: valorAssinado }, linha?.permuta_lancamento_id);
  }, [tipo, clientId, dataIso, numero, linhasQuitacao, direcao, valorAssinado, linha?.permuta_lancamento_id]);
  const ddmm = (d: string) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
  const frasesSaldo = (v: number) => v > 0 ? `${primeiro} te deve ${dinheiroPermuta(v)}` : v < 0 ? `você vai dever ${dinheiroPermuta(-v)} à ${primeiro}` : 'saldo zerado';
  const categorias = categoriasAcertoPermuta(categories, direcao, scope);
  const pendente = salvar.isPending || acerto.isPending;
  const valido = clientId && data && !isFetching && Number.isFinite(numero) && numero !== 0 && Math.abs(numero * 100 - Math.round(numero * 100)) < 0.000001 && (tipo === 'ajuste' || numero > 0) && (tipo === 'acerto' ? Boolean(conta && categorias.some(c => c.id === categoria)) : descricao.trim());
  const enviar = async () => {
    if (!valido || pendente) return;
    try {
      const date = linha && data === new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(linha.date)) ? linha.date : new Date(`${data}T12:00:00-03:00`).toISOString();
      if (tipo === 'acerto') await acerto.mutateAsync({ clientId, date, valor: numero, direcao, accountId: conta, categoryId: categoria, scope, descricao });
      else await salvar.mutateAsync({ id: linha?.permuta_lancamento_id ?? undefined, clientId, tipo, date, valor: valorAssinado, descricao });
      const quitados = simulacao?.mudancas.filter(m => m.depois.estado === 'quitada' && m.linha.origem === 'atendimento').length ?? 0;
      toast.success(`${dinheiroPermuta(Math.abs(numero))} registrados${quitados ? ` · ${quitados} ${quitados === 1 ? 'atendimento quitado' : 'atendimentos quitados'}` : ''}`);
      onSalvo?.();
      onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.'); }
    setConfirmar(false);
  };
  return <>
    <FormSheet side="bottom" open onOpenChange={o => { if (!o && !pendente) onClose(); }} title={tipo === 'acerto' ? 'Acertar em dinheiro' : tipo === 'ajuste' ? (linha ? 'Editar ajuste' : 'Ajuste') : (linha ? 'Editar: Fui atendida' : 'Fui atendida')} description={cliente?.name} onSubmit={() => linha ? setConfirmar(true) : enviar()} submitting={pendente} submitDisabled={!valido}>
      <div className="mx-auto max-w-lg space-y-4">
        {!cliente && <div className="space-y-2"><Label>Cliente *</Label><Select value={clientId} onValueChange={setClientId}><SelectTrigger aria-label="Cliente da permuta"><SelectValue placeholder="Escolher cliente" /></SelectTrigger><SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>}
        {tipo === 'acerto' && <>
          <div className="space-y-2"><Label>Quem pagou?</Label><Select value={direcao} onValueChange={v => { setDirecao(v as 'recebido' | 'pago'); setCategoria(''); }}><SelectTrigger aria-label="Direção do acerto"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="recebido">{cliente?.name ?? 'A cliente'} me pagou</SelectItem><SelectItem value="pago">Eu paguei {cliente?.name ?? 'a cliente'}</SelectItem></SelectContent></Select></div>
          <div className="space-y-2"><Label>Caixa</Label><Select value={scope} onValueChange={v => { setScope(v as 'empresa' | 'pessoal'); setCategoria(''); }}><SelectTrigger aria-label="Caixa do acerto"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="empresa">Empresa</SelectItem><SelectItem value="pessoal">Pessoal</SelectItem></SelectContent></Select></div>
          <div className="space-y-2"><Label>Conta / Banco *</Label><Select value={conta} onValueChange={setConta}><SelectTrigger aria-label="Conta do acerto"><SelectValue placeholder="Escolher conta" /></SelectTrigger><SelectContent>{contasAcertoPermuta(accounts).map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label>Categoria *</Label><Select value={categoria} onValueChange={setCategoria}><SelectTrigger aria-label="Categoria do acerto"><SelectValue placeholder="Escolher categoria" /></SelectTrigger><SelectContent>{categorias.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
        </>}
        <div className="space-y-2"><Label htmlFor="permuta-descricao">{tipo === 'acerto' ? 'Descrição' : 'Descrição do serviço *'}</Label><Textarea id="permuta-descricao" value={descricao} onChange={e => setDescricao(e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label htmlFor="permuta-valor">Valor (R$) *</Label><Input id="permuta-valor" inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="permuta-data">Data *</Label><Input id="permuta-data" type="date" value={data} onChange={e => setData(e.target.value)} /></div></div>
        {!simulacao && Number.isFinite(numero) && <p className="text-sm font-medium">Saldo após este lançamento: {dinheiroPermuta(saldoApos)}</p>}
        {simulacao && (simulacao.mudancas.some(m => m.aplicado > 0) ? <div className="space-y-2" aria-label="Isso quita">
          <p className="text-sm font-semibold">Isso quita</p>
          {simulacao.mudancas.filter(m => m.aplicado > 0).map(m => { const fecha = m.depois.estado === 'quitada'; const rotulo = m.linha.tipo === 'saldo_inicial' ? rotuloSaldoAnterior(m.linha.data) : m.linha.tipo === 'saida_antiga' ? `Saída antiga · ${ddmm(m.linha.data)}` : `${ddmm(m.linha.data)} · ${m.linha.descricao || 'Atendimento'}`; return <div key={m.linha.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm ${fecha ? 'border-success/20 bg-success/10' : 'border-warning/20 bg-warning/10'}`}><span className="flex min-w-0 items-center gap-1.5">{fecha && <Check className="h-4 w-4 shrink-0 text-success" />}<span className="truncate">{rotulo}</span></span><span className="ml-auto text-right font-medium">{textoMudancaQuitacao(m)}</span></div>; })}
          {simulacao.mudancas.filter(m => m.linha.tipo === 'saldo_inicial' && m.depois.valorEmAberto > 0).map(m => <p key={`aviso-${m.linha.id}`} className="text-sm text-muted-foreground">{avisoFilaSaldoAnterior(m.linha.data)}</p>)}
          <p className="text-sm text-muted-foreground">Depois disso: {frasesSaldo(simulacao.saldo)}</p>
        </div> : <p className="text-sm text-muted-foreground">{simulacao.saldo < 0 ? `Nada em aberto para quitar — você vai ficar devendo ${dinheiroPermuta(-simulacao.saldo)} à ${primeiro}.` : `Depois disso: ${frasesSaldo(simulacao.saldo)}.`}</p>)}
      </div>
    </FormSheet>
    <ConfirmarPermutaDialog open={confirmar} onOpenChange={setConfirmar} title="Confirmar edição" description="Salvar as alterações deste lançamento de permuta?" label="Salvar alterações" pending={pendente} onConfirm={enviar} />
  </>;
}