import { useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { AjustarColunaDrawer } from './AjustarColunaDrawer';
import { ReajustarPrecosDrawer } from './ReajustarPrecosDrawer';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useUpdateService } from '@/hooks/useServices';
import { cn } from '@/lib/utils';
import {
  formatarValorCelula, indiceColuna, itensDoAjuste, montarTabelaPrecos, separarPrincipais, temManutencao,
} from '@/lib/tabelaPrecos';
import type { Service } from '@/types';

export interface DestaqueFaixa { de: number; ate: number; n: number }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  services: Service[];
  destaque?: DestaqueFaixa | null;
  onEditarServico: (s: Service) => void;
}

interface Edicao { service: Service; subtitulo: string; faixa: boolean; pai: Service }

export function TabelaPrecosDrawer({ open, onOpenChange, services, destaque, onEditarServico }: Props) {
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [avisoFechado, setAvisoFechado] = useState(false);
  const [ajuste, setAjuste] = useState<number | null>(null);
  const [reajustar, setReajustar] = useState(false);

  const { comManut, semManut, revisarN, tabela } = useMemo(() => {
    const { principais, revisar } = separarPrincipais(services);
    const comManut = principais.filter(temManutencao);
    return {
      comManut, semManut: principais.filter(p => !temManutencao(p)),
      revisarN: revisar.length, tabela: montarTabelaPrecos(comManut),
    };
  }, [services]);
  const colDestaque = destaque ? indiceColuna(tabela, destaque) : -1;
  const porId = (id?: string) => services.find(s => s.id === id);

  const abrir = (service: Service, subtitulo: string, pai: Service, faixa: boolean) =>
    setEdicao({ service, subtitulo, pai, faixa });

  const titulo = destaque ? `${destaque.de}–${destaque.ate}` : '';

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="h-[94dvh]">
        <div className="relative mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col">
          <Button size="icon" variant="ghost" className="absolute right-2 top-1 z-10 h-11 w-11" aria-label="Fechar" onClick={() => onOpenChange(false)}>
            <X className="h-4 w-4" />
          </Button>
          <DrawerHeader className="pr-14 text-left">
            <DrawerTitle>Tabela de preços</DrawerTitle>
            <DrawerDescription>Todos os preços numa tela só. Toque num valor para mudar só aquele serviço.</DrawerDescription>
          </DrawerHeader>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-6">
            {destaque && !avisoFechado && (
              <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/10 p-3 text-sm">
                <p className="flex-1">Faixa {titulo} dias criada em {destaque.n} {destaque.n === 1 ? 'serviço' : 'serviços'}. Para revisar o preço dela em todos de uma vez, toque no título da coluna {titulo}.</p>
                <Button size="icon" variant="ghost" className="h-11 w-11 -m-2 shrink-0" aria-label="Fechar aviso" onClick={() => setAvisoFechado(true)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}

            {comManut.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">Com manutenção</h3>
                  <span className="text-xs text-muted-foreground">Valores em R$</span>
                </div>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full border-separate border-spacing-0 text-sm">
                    <thead>
                      <tr>
                        <th className="sticky left-0 z-10 bg-card px-3 py-2 text-left text-xs font-semibold text-muted-foreground border-b border-border min-w-[8.5rem]">Serviço</th>
                        <th className="p-1 text-center text-xs font-semibold text-muted-foreground border-b border-border">
                          <BotaoColuna titulo="Coloc." onClick={() => setAjuste(-1)} />
                        </th>
                        {tabela.colunas.map((c, i) => (
                          <th key={i} className={cn('px-2 py-2 text-center text-xs font-semibold border-b border-border whitespace-nowrap',
                            i === colDestaque ? 'bg-primary/10 text-primary' : 'text-muted-foreground', c.padrao ? 'p-1' : '')}>
                            {c.padrao ? <BotaoColuna titulo={c.titulo} onClick={() => setAjuste(i)} /> : c.titulo}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tabela.linhas.map(l => (
                        <tr key={l.service.id}>
                          <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-1 text-left font-medium border-b border-border max-w-[10rem]">
                            <span className="line-clamp-2 break-words">{l.service.description}</span>
                          </th>
                          <td className="p-1 border-b border-border">
                            <button type="button" onClick={() => abrir(l.service, 'Colocação', l.service, false)}
                              className="min-h-11 w-full min-w-14 rounded-md px-2 font-semibold hover:bg-muted">
                              {formatarValorCelula(l.service.amount)}
                            </button>
                          </td>
                          {l.celulas.map((c, i) => (
                            <td key={i} className={cn('p-1 border-b border-border', i === colDestaque && 'bg-primary/10')}>
                              {c ? (
                                <button type="button"
                                  onClick={() => { const s = porId(c.faixa.id); if (s) abrir(s, `Faixa ${c.dias} dias`, l.service, true); }}
                                  className={cn('flex min-h-11 w-full min-w-14 flex-col items-center justify-center rounded-md px-2 font-semibold',
                                    c.foraDoPadrao ? 'bg-warning/20 hover:bg-warning/30' : 'hover:bg-muted')}>
                                  {formatarValorCelula(c.faixa.amount)}
                                  {c.foraDoPadrao && <span className="text-[10px] font-normal text-muted-foreground">{c.dias}</span>}
                                </button>
                              ) : (
                                <div aria-label="Não tem essa faixa" className="flex min-h-11 min-w-14 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">—</div>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-warning/30" />Dias fora do padrão</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-dashed border-muted-foreground" />Não tem essa faixa</span>
                </div>
                <p className="text-xs text-muted-foreground">Incluir, excluir ou mudar os dias das faixas continua em Editar serviço.</p>
                {revisarN > 0 && <p className="text-xs text-muted-foreground">{revisarN} {revisarN === 1 ? 'serviço em Revisar não aparece' : 'serviços em Revisar não aparecem'} aqui</p>}
              </section>
            )}

            {semManut.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-semibold">Sem manutenção</h3>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {semManut.map(({ service }) => (
                    <div key={service.id} className="flex items-center gap-2 px-3 py-1">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium break-words text-sm">{service.description}</p>
                        <p className="text-xs text-muted-foreground">{service.duration} min</p>
                      </div>
                      <Button variant="ghost" className="h-11 font-semibold" onClick={() => abrir(service, 'Serviço avulso', service, false)}>
                        R$ {formatarValorCelula(service.amount)}
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
          <DrawerFooter className="border-t border-border">
            <Button className="h-11 w-full" onClick={() => setReajustar(true)}>Reajustar preços</Button>
          </DrawerFooter>
        </div>
        {reajustar && <ReajustarPrecosDrawer services={services} onClose={() => setReajustar(false)} />}
        {ajuste !== null && (() => {
          const { itens, fora } = itensDoAjuste(tabela, services, ajuste);
          return <AjustarColunaDrawer key={ajuste} titulo={ajuste < 0 ? 'Coloc.' : tabela.colunas[ajuste].titulo} itens={itens} fora={fora} onClose={() => setAjuste(null)} />;
        })()}
        {edicao && (
          <EditarPreco key={edicao.service.id} edicao={edicao} onClose={() => setEdicao(null)}
            onEditarServico={() => { setEdicao(null); onEditarServico(edicao.pai); }} />
        )}
      </DrawerContent>
    </Drawer>
  );
}

function BotaoColuna({ titulo, onClick }: { titulo: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Ajustar ${titulo} em todos os serviços`}
      className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-md px-2 whitespace-nowrap hover:bg-muted">
      {titulo}<SlidersHorizontal className="h-3 w-3 opacity-60" />
    </button>
  );
}

function EditarPreco({ edicao, onClose, onEditarServico }: { edicao: Edicao; onClose: () => void; onEditarServico: () => void }) {
  const { service, subtitulo, faixa } = edicao;
  const { toast } = useToast();
  const update = useUpdateService();
  const [valor, setValor] = useState(String(service.amount));
  const [duracao, setDuracao] = useState(String(service.duration));
  const v = parseFloat(valor.replace(',', '.'));
  const d = parseInt(duracao, 10);
  const invalido = !(v > 0) || !(d > 0);

  const salvar = async () => {
    if (invalido) return;
    const { id: _id, ...resto } = service;
    try {
      await update.mutateAsync({ id: service.id, service: { ...resto, amount: v, duration: d } });
      toast({ title: 'Preço atualizado' });
      onClose();
    } catch (e) {
      toast({ title: 'Não foi possível salvar', description: (e as Error).message, variant: 'destructive' });
    }
  };

  return (
    <Drawer open onOpenChange={o => !o && onClose()} nested>
      <DrawerContent>
        <div className="mx-auto w-full max-w-lg">
          <DrawerHeader className="text-left">
            <DrawerTitle className="break-words">{edicao.pai.description}</DrawerTitle>
            <DrawerDescription>{subtitulo}</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-3 px-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="tp-valor">Valor (R$)</Label>
                <Input id="tp-valor" inputMode="decimal" className="h-11" value={valor} onChange={e => setValor(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tp-duracao">Duração (min)</Label>
                <Input id="tp-duracao" inputMode="numeric" className="h-11" value={duracao} onChange={e => setDuracao(e.target.value)} />
              </div>
            </div>
            {invalido && <p className="text-xs text-destructive">Valor e duração precisam ser maiores que zero.</p>}
            {faixa && <p className="text-xs text-muted-foreground">Muda só neste serviço. Para mudar a faixa em todos os serviços, toque no título da coluna na tabela.</p>}
            {faixa && (
              <button type="button" onClick={onEditarServico} className="min-h-11 text-left text-sm font-semibold text-primary underline-offset-2 hover:underline">
                Mudar os dias desta faixa em Editar serviço
              </button>
            )}
            <p className="text-xs text-muted-foreground">Agendamentos já marcados mantêm o valor combinado.</p>
          </div>
          <DrawerFooter className="flex-row gap-2">
            <Button variant="outline" className="h-11 flex-1" onClick={onClose}>Cancelar</Button>
            <Button className="h-11 flex-1" onClick={salvar} disabled={invalido || update.isPending}>Salvar</Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
