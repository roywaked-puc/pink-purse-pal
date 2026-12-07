import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { useAtualizarPrecosEmLote } from '@/hooks/useServices';
import {
  calcularReajuste, contarGruposReajuste, formatarValorCelula, montarTabelaPrecos, separarPrincipais, temManutencao,
  type GruposReajuste,
} from '@/lib/tabelaPrecos';
import { cn } from '@/lib/utils';
import type { Service } from '@/types';

const brl = (v: number) => `R$ ${formatarValorCelula(v)}`;
const precos = (n: number) => `${n} ${n === 1 ? 'preço' : 'preços'}`;

interface Props { services: Service[]; onClose: () => void }

export function ReajustarPrecosDrawer({ services, onClose }: Props) {
  const { toast } = useToast();
  const salvarLote = useAtualizarPrecosEmLote();
  const [pctTexto, setPctTexto] = useState('');
  const [passo, setPasso] = useState<1 | 5>(5);
  const [grupos, setGrupos] = useState<GruposReajuste>({ colocacoes: true, faixas: true, avulsos: true });
  const [feito, setFeito] = useState<{ service: Service; antigo: number }[] | null>(null);

  const pctNum = parseFloat(pctTexto.replace(',', '.'));
  const pctValido = pctTexto.trim() !== '' && pctNum >= 0.1 && pctNum <= 100;
  const contagem = useMemo(() => contarGruposReajuste(services), [services]);
  const { tabela, avulsos } = useMemo(() => {
    const { principais } = separarPrincipais(services);
    return { tabela: montarTabelaPrecos(principais.filter(temManutencao)), avulsos: principais.filter(p => !temManutencao(p)).map(p => p.service) };
  }, [services]);
  const novos = useMemo(() => calcularReajuste(services, pctValido ? pctNum : null, passo, grupos),
    [services, pctValido, pctNum, passo, grupos]);
  const n = novos.size;

  const aplicar = async () => {
    const lista = [...novos.values()];
    try {
      await salvarLote.mutateAsync(lista.map(x => ({ service: x.service, amount: x.novo })));
      setFeito(lista.map(x => ({ service: x.service, antigo: x.antigo })));
    } catch (e) { toast({ title: 'Nada foi salvo', description: (e as Error).message, variant: 'destructive' }); }
  };
  const desfazer = async () => {
    if (!feito) return;
    try {
      await salvarLote.mutateAsync(feito.map(f => ({ service: f.service, amount: f.antigo })));
      toast({ title: 'Reajuste desfeito' }); onClose();
    } catch (e) { toast({ title: 'Não foi possível desfazer', description: (e as Error).message, variant: 'destructive' }); }
  };

  const Celula = ({ id, valor }: { id: string; valor: number }) => {
    const m = novos.get(id);
    return (
      <div className={cn('flex min-h-11 min-w-14 flex-col items-center justify-center rounded-md px-2', m && 'bg-primary/10')}>
        <span className={cn('font-semibold', m && 'text-primary')}>{formatarValorCelula(m ? m.novo : valor)}</span>
        {m && <span className="text-[11px] text-muted-foreground line-through">{formatarValorCelula(m.antigo)}</span>}
      </div>
    );
  };

  const opcoes: [keyof GruposReajuste, string][] = [
    ['colocacoes', `Colocações (${precos(contagem.colocacoes)})`],
    ['faixas', `Faixas de manutenção (${precos(contagem.faixas)})`],
    ['avulsos', `Serviços sem manutenção (${precos(contagem.avulsos)})`],
  ];

  return (
    <Drawer open onOpenChange={o => !o && onClose()} nested>
      <DrawerContent className="h-[92dvh]">
        <div className="mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col">
          {feito ? (
            <>
              <DrawerHeader className="text-left">
                <DrawerTitle className="flex items-center gap-2"><Check className="h-5 w-5 text-primary" />Reajuste aplicado em {precos(feito.length)}</DrawerTitle>
                <DrawerDescription>Agendamentos já marcados mantêm o valor combinado com a cliente.</DrawerDescription>
              </DrawerHeader>
              <div className="flex-1" />
              <DrawerFooter className="flex-row gap-2 border-t border-border">
                <Button variant="outline" className="h-11 flex-1" onClick={desfazer} disabled={salvarLote.isPending}>Desfazer</Button>
                <Button className="h-11 flex-1" onClick={onClose} disabled={salvarLote.isPending}>Voltar à tabela</Button>
              </DrawerFooter>
            </>
          ) : (
            <>
              <DrawerHeader className="text-left">
                <DrawerTitle>Reajustar preços</DrawerTitle>
                <DrawerDescription>Muda só o valor. A duração continua igual.</DrawerDescription>
              </DrawerHeader>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-2">
                <section className="space-y-2">
                  <Label htmlFor="rj-pct">Quanto reajustar (%)</Label>
                  <Input id="rj-pct" inputMode="decimal" placeholder="Ex.: 8" className="h-11" value={pctTexto} onChange={e => setPctTexto(e.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    {['5', '8', '10'].map(p => (
                      <Button key={p} type="button" variant={pctTexto === p ? 'default' : 'outline'} className="h-11 min-w-16" onClick={() => setPctTexto(p)}>{p}%</Button>
                    ))}
                  </div>
                  {pctTexto.trim() !== '' && !pctValido && <p className="text-xs text-destructive">Use um valor entre 0,1 e 100.</p>}
                </section>
                <section className="space-y-2">
                  <p className="text-sm font-medium">Arredondar para</p>
                  <div role="radiogroup" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                    {([1, 5] as const).map(v => (
                      <button key={v} type="button" role="radio" aria-checked={passo === v} onClick={() => setPasso(v)}
                        className={cn('min-h-11 rounded-md text-sm font-semibold', passo === v ? 'bg-primary text-primary-foreground' : 'text-foreground')}>R$ {v}</button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">Sempre para o valor mais próximo.</p>
                </section>
                <section className="space-y-1">
                  <p className="text-sm font-medium">O que entra</p>
                  {opcoes.map(([k, l]) => (
                    <label key={k} className="flex min-h-11 items-center gap-3 text-sm">
                      <Checkbox checked={grupos[k]} onCheckedChange={c => setGrupos(g => ({ ...g, [k]: c === true }))} />{l}
                    </label>
                  ))}
                </section>

                <section className="space-y-2">
                  <h3 className="font-semibold">Prévia · {n} {n === 1 ? 'preço muda' : 'preços mudam'}</h3>
                  {tabela.linhas.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <table className="w-full border-separate border-spacing-0 text-sm">
                        <thead><tr>
                          <th className="sticky left-0 z-10 bg-card px-3 py-2 text-left text-xs font-semibold text-muted-foreground border-b border-border min-w-[8.5rem]">Serviço</th>
                          <th className="px-2 py-2 text-center text-xs font-semibold text-muted-foreground border-b border-border">Coloc.</th>
                          {tabela.colunas.map((c, i) => <th key={i} className="px-2 py-2 text-center text-xs font-semibold text-muted-foreground border-b border-border whitespace-nowrap">{c.titulo}</th>)}
                        </tr></thead>
                        <tbody>
                          {tabela.linhas.map(l => (
                            <tr key={l.service.id}>
                              <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-1 text-left font-medium border-b border-border max-w-[10rem]"><span className="line-clamp-2 break-words">{l.service.description}</span></th>
                              <td className="p-1 border-b border-border"><Celula id={l.service.id} valor={l.service.amount} /></td>
                              {l.celulas.map((c, i) => (
                                <td key={i} className="p-1 border-b border-border">
                                  {c ? <Celula id={c.faixa.id} valor={c.faixa.amount} /> : <div className="flex min-h-11 min-w-14 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">—</div>}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {avulsos.length > 0 && (
                    <div className="divide-y divide-border rounded-lg border border-border">
                      {avulsos.map(s => {
                        const m = novos.get(s.id);
                        return (
                          <div key={s.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                            <p className="min-w-0 flex-1 break-words font-medium">{s.description}</p>
                            {m ? <span className="shrink-0"><span className="text-muted-foreground line-through">{brl(m.antigo)}</span> → <span className="font-semibold text-primary">{brl(m.novo)}</span></span>
                              : <span className="shrink-0 text-muted-foreground">{brl(s.amount)}</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">Agendamentos já marcados mantêm o valor combinado com a cliente. Só os próximos usam o preço novo.</p>
                </section>
              </div>
              <DrawerFooter className="flex-row gap-2 border-t border-border">
                <Button variant="outline" className="h-11 flex-1" onClick={onClose}>Cancelar</Button>
                <Button className="h-11 flex-1" onClick={aplicar} disabled={n === 0 || salvarLote.isPending}>Aplicar em {precos(n)}</Button>
              </DrawerFooter>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
