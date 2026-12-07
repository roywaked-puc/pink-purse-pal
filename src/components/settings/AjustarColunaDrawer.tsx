import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAtualizarPrecosEmLote } from '@/hooks/useServices';
import { ajustarValor, type ModoValor } from '@/lib/replicarFaixa';
import { formatarValorCelula, type ItemAjuste } from '@/lib/tabelaPrecos';
import { cn } from '@/lib/utils';
import type { Service } from '@/types';

const brl = (v: number) => `R$ ${formatarValorCelula(v)}`;
const num = (t: string) => parseFloat(t.replace(',', '.'));

interface Props { titulo: string; itens: ItemAjuste[]; fora: Service[]; onClose: () => void }

export function AjustarColunaDrawer({ titulo, itens, fora, onClose }: Props) {
  const { toast } = useToast();
  const salvarLote = useAtualizarPrecosEmLote();
  const [modo, setModo] = useState<ModoValor>('mais_reais');
  const [numero, setNumero] = useState('');
  const [manuais, setManuais] = useState<Record<string, string>>({});
  const [feito, setFeito] = useState<{ service: Service; antigo: number; novo: number }[] | null>(null);

  const baseRotulo = itens.find(i => i.baseRotulo)?.baseRotulo ?? null;
  const n = num(numero);
  const calculado = (i: ItemAjuste) => (numero.trim() && !isNaN(n) ? ajustarValor(modo, i.base, n) : i.atual);
  const valorDe = (i: ItemAjuste) => manuais[i.service.id] ?? String(calculado(i));
  const linhas = useMemo(() => itens.map(i => { const v = num(valorDe(i)); return { i, v, dif: isNaN(v) ? 0 : Math.round((v - i.atual) * 100) / 100 }; }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [itens, modo, numero, manuais]);
  const mudam = linhas.filter(l => l.dif !== 0);
  const invalido = linhas.some(l => !(l.v > 0));

  const recalcular = (m: ModoValor, t: string) => { setModo(m); setNumero(t); setManuais({}); };

  const rotuloCampo = modo === 'mesmo' ? 'Valor (R$)' : `${modo === 'mais_pct' ? 'Aumento (%)' : 'Aumento (R$)'} sobre ${baseRotulo ? `a faixa ${baseRotulo}` : 'o valor atual'}`;
  const baseTexto = baseRotulo ? `o valor da faixa ${baseRotulo} dele` : 'o valor atual dele';
  const explicacao = !numero.trim() || isNaN(n) ? 'Digite um número para calcular.'
    : modo === 'mesmo' ? `Todos recebem ${brl(n)}.`
      : modo === 'mais_reais' ? `Cada serviço recebe ${baseTexto} + ${brl(n)}.`
        : `Cada serviço recebe ${baseTexto} + ${formatarValorCelula(n)}%, arredondado para múltiplo de R$ 5.`;

  const salvar = async () => {
    const lote = mudam.map(l => ({ service: l.i.service, amount: l.v }));
    try {
      await salvarLote.mutateAsync(lote);
      setFeito(mudam.map(l => ({ service: l.i.service, antigo: l.i.atual, novo: l.v })));
    } catch (e) { toast({ title: 'Nada foi salvo', description: (e as Error).message, variant: 'destructive' }); }
  };
  const desfazer = async () => {
    if (!feito) return;
    try {
      await salvarLote.mutateAsync(feito.map(f => ({ service: f.service, amount: f.antigo })));
      toast({ title: 'Preços desfeitos' }); onClose();
    } catch (e) { toast({ title: 'Não foi possível desfazer', description: (e as Error).message, variant: 'destructive' }); }
  };
  const nomePai = (s: Service) => s.techniqueName || s.description;

  return (
    <Drawer open onOpenChange={o => !o && onClose()} nested>
      <DrawerContent className="max-h-[92dvh]">
        <div className="mx-auto flex w-full max-w-lg min-h-0 flex-1 flex-col">
          {feito ? (
            <>
              <DrawerHeader className="text-left">
                <DrawerTitle className="flex items-center gap-2"><Check className="h-5 w-5 text-primary" />{feito.length} {feito.length === 1 ? 'preço atualizado' : 'preços atualizados'}</DrawerTitle>
              </DrawerHeader>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4">
                {feito.map(f => <p key={f.service.id} className="rounded-lg border border-border p-3 text-sm break-words">{nomePai(f.service)} · {brl(f.antigo)} → {brl(f.novo)}</p>)}
              </div>
              <DrawerFooter className="flex-row gap-2 border-t border-border">
                <Button variant="outline" className="h-11 flex-1" onClick={desfazer} disabled={salvarLote.isPending}>Desfazer</Button>
                <Button className="h-11 flex-1" onClick={onClose} disabled={salvarLote.isPending}>Voltar à tabela</Button>
              </DrawerFooter>
            </>
          ) : (
            <>
              <DrawerHeader className="text-left">
                <DrawerTitle>{titulo === 'Coloc.' ? 'Colocação' : `Faixa ${titulo} dias`} em todos os serviços</DrawerTitle>
                <DrawerDescription>Muda só o valor. Confira cada um antes de salvar.</DrawerDescription>
              </DrawerHeader>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-2">
                <section className="space-y-2 rounded-lg border border-border p-3">
                  <p className="text-sm font-semibold">Como calcular</p>
                  <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                    {([['mais_reais', '+ R$'], ['mais_pct', '+ %'], ['mesmo', 'Valor igual']] as [ModoValor, string][]).map(([m, l]) => (
                      <button key={m} type="button" role="radio" aria-checked={modo === m} onClick={() => recalcular(m, numero)}
                        className={cn('min-h-11 rounded-md text-sm font-semibold', modo === m ? 'bg-primary text-primary-foreground' : 'text-foreground')}>{l}</button>
                    ))}
                  </div>
                  <Label htmlFor="aj-num" className="text-xs">{rotuloCampo}</Label>
                  <Input id="aj-num" inputMode="decimal" className="h-11" value={numero} onChange={e => recalcular(modo, e.target.value)} />
                  <p className="text-xs text-muted-foreground">{explicacao}</p>
                </section>
                {fora.length > 0 && <p className="text-xs text-muted-foreground">{fora.map(f => f.description).join(', ')} não {fora.length === 1 ? 'tem' : 'têm'} a faixa {titulo} e {fora.length === 1 ? 'fica como está' : 'ficam como estão'}.</p>}
                <p className="text-sm font-semibold">{mudam.length} {mudam.length === 1 ? 'muda' : 'mudam'}</p>
                {linhas.map(({ i, dif }) => (
                  <div key={i.service.id} className="space-y-2 rounded-lg border border-border p-3">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium break-words">{nomePai(i.service)}</p>
                        <p className="text-xs text-muted-foreground">{i.baseRotulo ? `${i.baseRotulo}: ${brl(i.base)} · ` : ''}hoje {brl(i.atual)}</p>
                      </div>
                      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        dif > 0 ? 'bg-primary/10 text-primary' : dif < 0 ? 'bg-warning/20 text-foreground' : 'bg-muted text-muted-foreground')}>
                        {dif > 0 ? `+ ${brl(dif)}` : dif < 0 ? `− ${brl(-dif)}` : 'Sem mudança'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`aj-${i.service.id}`} className="text-xs">Novo (R$)</Label>
                      <Input id={`aj-${i.service.id}`} inputMode="decimal" className="h-11" value={valorDe(i)}
                        onChange={e => setManuais(m => ({ ...m, [i.service.id]: e.target.value }))} />
                    </div>
                  </div>
                ))}
                {invalido && <p className="text-xs text-destructive">Todos os valores precisam ser maiores que zero.</p>}
                <p className="text-xs text-muted-foreground">Agendamentos já marcados mantêm o valor combinado. A duração das faixas não muda.</p>
              </div>
              <DrawerFooter className="flex-row gap-2 border-t border-border">
                <Button variant="outline" className="h-11 flex-1" onClick={onClose}>Cancelar</Button>
                <Button className="h-11 flex-1" onClick={salvar} disabled={mudam.length === 0 || invalido || salvarLote.isPending}>
                  {mudam.length === 0 ? 'Nada mudou' : `Salvar ${mudam.length} ${mudam.length === 1 ? 'preço' : 'preços'}`}
                </Button>
              </DrawerFooter>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
