import { situacaoPagamento } from '@/lib/permuta';
import { useUserSettings } from '@/hooks/useUserSettings';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { format, addDays, isAfter, differenceInCalendarDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ArrowLeft,
  Phone,
  FileText,
  Repeat,
  Calendar,
  DollarSign,
  MessageCircle,
  CalendarPlus,
  User,
  TrendingUp,
  Hash,
  Images,
  ClipboardList,
  ChevronRight,
  Clock,
  Camera,
  Wallet,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/ds/EmptyState';
import { StatusBadge, SeloAgendaFicha } from '@/components/ds/StatusBadge';
import { useQuitacaoPermuta } from '@/hooks/useQuitacaoPermuta';
import { situacaoPermutaAtendimento } from '@/lib/permutaQuitacao';
import { dinheiroPermuta } from '@/lib/permutaExtrato';
import { PermutaFormSheet } from '@/components/clients/PermutaFormSheet';
import { AppointmentChips } from '@/components/ds/AppointmentChips';
import { diasDesdeAtendimentoConcluido, diasDesdeUltimoAtendimento } from '@/lib/diasDesdeUltimoAtendimento';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ClientPhotosTab } from '@/components/clients/ClientPhotosTab';
import { ClienteCrmTab } from '@/components/crm/ClienteCrmTab';
import { ClienteAnamneseTab } from '@/components/anamnese/ClienteAnamneseTab';
import { useApp } from '@/contexts/AppContext';
import type { Appointment, Transaction } from '@/types';
import { getCorServico } from '@/lib/corServico';
import { selecionarAgendaFutura } from '@/lib/agendaWhatsapp';
import { EnviarAgendaSheet } from '@/components/clients/EnviarAgendaSheet';
import { CardPermuta } from '@/components/clients/CardPermuta';
import { AppointmentDetailSheet } from '@/components/clients/AppointmentDetailSheet';

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);


export default function ClienteFicha() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { appointments, transactions, services, getClientById, getServiceById } = useApp();
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [enviarAgendaAberto, setEnviarAgendaAberto] = useState(false);

  const client = id ? getClientById(id) : undefined;

  const clientAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.clientId === id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [appointments, id],
  );

  const clientTransactions = useMemo(() => {
    const apptIds = new Set(clientAppointments.map((a) => a.id));
    return transactions.filter((t) => t.appointmentId && apptIds.has(t.appointmentId));
  }, [transactions, clientAppointments]);

  const { data: fichaSettings } = useUserSettings();
  const permutaCorteEm = fichaSettings?.permuta_corte_em;
  const { extrato: extratoPermuta, quitacao } = useQuitacaoPermuta(permutaCorteEm ? id : undefined, true);
  const historicoRef = useRef<HTMLElement>(null);
  const saldoInicialEmAberto = extratoPermuta.find((l) => l.tipo === 'saldo_inicial' && (quitacao.resultados.get(l.permuta_lancamento_id ?? '')?.valorEmAberto ?? 0) > 0);
  const saldoInicialAberto = extratoPermuta.filter((l) => l.tipo === 'saldo_inicial' && l.valor > 0)
    .reduce((s, l) => s + (quitacao.resultados.get(l.permuta_lancamento_id ?? '')?.valorEmAberto ?? 0), 0);
  const [filtroPermuta, setFiltroPermuta] = useState<'todos' | 'em_aberto' | 'quitados'>('todos');
  const [fuiAtendidaValor, setFuiAtendidaValor] = useState<number | null>(null);
  const situacaoPermuta = (a: Appointment) => situacaoPermutaAtendimento(a, permutaCorteEm, quitacao.resultados);
  const temAgendaFutura = selecionarAgendaFutura(clientAppointments).length > 0;

  const stats = useMemo(() => {
    const totalReceived = clientTransactions
      .filter((t) => t.type === 'entrada')
      .reduce((sum, t) => sum + t.amount, 0);
    const totalAppointments = clientAppointments.length;
    const attended = clientAppointments.filter((a) => a.confirmationStatus === 'atendido').length;
    const lastAttended = clientAppointments.find((a) => a.confirmationStatus === 'atendido');
    const ticketMedio = attended > 0 ? totalReceived / attended : 0;
    return { totalReceived, totalAppointments, attended, lastAttended, ticketMedio };
  }, [clientAppointments, clientTransactions]);

  const nextSuggestedDate = useMemo(() => {
    if (!client?.recurrenceDays || !stats.lastAttended) return null;
    const next = addDays(new Date(stats.lastAttended.date), client.recurrenceDays);
    return next;
  }, [client, stats.lastAttended]);

  if (!client) {
    return (
      <MainLayout>
        <EmptyState
          icon={User}
          title="Cliente não encontrado"
          description="Esse cliente pode ter sido removido."
          action={
            <Button onClick={() => navigate('/configuracoes')} variant="outline" size="sm">
              Voltar para configurações
            </Button>
          }
        />
      </MainLayout>
    );
  }

  const cleanPhone = client.phone?.replace(/\D/g, '') || '';
  const hasPhone = cleanPhone.length > 0;
  const whatsappLink = hasPhone
    ? `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(
        `Olá ${client.name}! Tudo bem? Passando para combinar seu próximo atendimento ✨`,
      )}`
    : null;

  const scheduleNextUrl = nextSuggestedDate
    ? `/agendamentos?clientId=${client.id}&date=${nextSuggestedDate.toISOString()}`
    : `/agendamentos?clientId=${client.id}`;

  return (
    <MainLayout>
      <PageHeader
        title={client.name}
        subtitle="Ficha do cliente"
        action={
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-4 h-4 mr-1" />
            Voltar
          </Button>
        }
      />

      <Tabs defaultValue="dados" className="w-full">
        <TabsList className="grid grid-cols-4 w-full max-w-md mb-4">
          <TabsTrigger value="dados">Dados</TabsTrigger>
          <TabsTrigger value="crm">CRM</TabsTrigger>
          <TabsTrigger value="fotos">
            <Images className="w-4 h-4 mr-1" />
            Fotos
          </TabsTrigger>
          <TabsTrigger value="anamnese">
            <ClipboardList className="w-4 h-4 mr-1" />
            Anamneses
          </TabsTrigger>
        </TabsList>

        <TabsContent value="dados" className="space-y-6">
          <CardPermuta cliente={client} onAppointment={setSelectedAppointment} quebrarSaldoAnterior onSaldoAnteriorClick={() => {
            setFiltroPermuta('em_aberto');
            requestAnimationFrame(() => historicoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          }} />
          {/* Info */}
          <section className="p-4 rounded-xl bg-card border border-border shadow-soft space-y-2">
            {client.phone && (
              <div className="flex items-center gap-2 text-sm">
                <Phone className="w-4 h-4 text-muted-foreground" />
                <span>{client.phone}</span>
              </div>
            )}
            {client.recurrenceDays && (
              <div className="flex items-center gap-2 text-sm">
                <Repeat className="w-4 h-4 text-muted-foreground" />
                <span>Retorno sugerido a cada {client.recurrenceDays} dias</span>
              </div>
            )}
            {client.notes && (
              <div className="flex items-start gap-2 text-sm">
                <FileText className="w-4 h-4 text-muted-foreground mt-0.5" />
                <span className="italic text-muted-foreground">{client.notes}</span>
              </div>
            )}
            {!client.phone && !client.notes && !client.recurrenceDays && (
              <p className="text-sm text-muted-foreground">
                Nenhuma informação adicional cadastrada.
              </p>
            )}
          </section>

          {/* Próxima sugestão */}
          {nextSuggestedDate && (
            <section className="p-4 rounded-xl bg-primary/10 border border-primary/30">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-xs text-primary font-medium uppercase tracking-wide">
                    Próximo retorno sugerido
                  </p>
                  <p className="text-lg font-semibold mt-1">
                    {format(nextSuggestedDate, "dd 'de' MMMM yyyy", { locale: ptBR })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isAfter(nextSuggestedDate, new Date())
                      ? 'Agende com antecedência'
                      : 'Já passou — convide para retornar'}
                  </p>
                </div>
                <div className="flex gap-2">
                  {whatsappLink && (
                    <Button asChild variant="outline" size="sm" className="text-green-600">
                      <a href={whatsappLink} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="w-4 h-4 mr-1" />
                        WhatsApp
                      </a>
                    </Button>
                  )}
                  <Button asChild size="sm">
                    <Link to={scheduleNextUrl}>
                      <CalendarPlus className="w-4 h-4 mr-1" />
                      Agendar
                    </Link>
                  </Button>
                </div>
              </div>
            </section>
          )}

          {/* Métricas */}
          <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard icon={Calendar} label="Atendimentos" value={String(stats.attended)} />
            <StatCard icon={Hash} label="Total agendados" value={String(stats.totalAppointments)} />
            <StatCard
              icon={DollarSign}
              label="Total recebido"
              value={formatCurrency(stats.totalReceived)}
            />
            <StatCard
              icon={TrendingUp}
              label="Ticket médio"
              value={formatCurrency(stats.ticketMedio)}
            />
          </section>

          {/* Histórico */}
          <section ref={historicoRef} className="scroll-mt-20">
            {temAgendaFutura && (
              <Button variant="outline" className="mb-3" onClick={() => setEnviarAgendaAberto(true)}>
                <MessageCircle className="w-4 h-4 mr-2" />Enviar agenda
              </Button>
            )}
            <h2 className="font-semibold mb-3">Histórico de atendimentos</h2>
            {permutaCorteEm && (client.pagaPermuta || extratoPermuta.length > 0) && (() => {
              const abertos = clientAppointments.filter((a) => ['em_aberto', 'parcial'].includes(situacaoPermuta(a)?.estado ?? '')).length;
              return (<>
                <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Filtrar histórico">
                  {([['todos', 'Todos'], ['em_aberto', `Em aberto (${abertos})`], ['quitados', 'Quitados']] as const).map(([v, r]) => (
                    <Button key={v} size="sm" variant={filtroPermuta === v ? 'default' : 'outline'} className="min-h-11 rounded-full" aria-pressed={filtroPermuta === v} onClick={() => setFiltroPermuta(v)}>{r}</Button>
                  ))}
                </div>
                {filtroPermuta === 'em_aberto' && saldoInicialAberto > 0 && (
                  <p className="text-sm text-muted-foreground mb-3">Os {dinheiroPermuta(saldoInicialAberto)} do saldo anterior são quitados primeiro.</p>
                )}
              </>);
            })()}
            {clientAppointments.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="Nenhum agendamento ainda"
                description="Quando este cliente tiver um agendamento, aparecerá aqui."
              />
            ) : (
              <div className="space-y-2">
                {(() => {
                  const completedIds = clientAppointments
                    .filter((a) => a.confirmationStatus === 'atendido')
                    .map((a) => a.id);
                  const today = new Date();
                  return clientAppointments.filter((a) => {
                    if (filtroPermuta === 'todos') return true;
                    const e = situacaoPermuta(a)?.estado;
                    return filtroPermuta === 'em_aberto' ? e === 'em_aberto' || e === 'parcial' : e === 'quitada' || e === 'paga_em_dinheiro';
                  }).map((a) => {
                    const sp = situacaoPermuta(a);
                    const service = a.serviceId ? getServiceById(a.serviceId) : undefined;
                    const serviceColor = getCorServico(service);
                    let daysLabel: string | null = null;
                    if (a.confirmationStatus === 'atendido') {
                      const idx = completedIds.indexOf(a.id);
                      const parts: string[] = [];
                      if (idx === 0) {
                        const diff = differenceInCalendarDays(new Date(a.date), today);
                        if (diff === 0) parts.push('Hoje');
                        else if (diff > 0) parts.push(`Em ${diff} ${diff === 1 ? 'dia' : 'dias'}`);
                        else parts.push(`Há ${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'dia' : 'dias'}`);
                      }
                      const diff = diasDesdeAtendimentoConcluido(a, clientAppointments);
                      if (diff != null) {
                        parts.push(`${diff} ${diff === 1 ? 'dia' : 'dias'} desde o anterior`);
                      }
                      if (parts.length) daysLabel = parts.join(' · ');
                    } else if (a.confirmationStatus !== 'cancelado' && new Date(a.date) > today) {
                      const diff = diasDesdeUltimoAtendimento(a, clientAppointments);
                      if (diff != null) daysLabel = `${diff} ${diff === 1 ? 'dia' : 'dias'} desde o anterior`;
                    }

                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedAppointment(a)}
                        style={serviceColor ? {
                          backgroundColor: `${serviceColor}20`,
                          borderLeftColor: serviceColor,
                          borderLeftWidth: '4px',
                        } : undefined}
                        className="w-full text-left p-3 rounded-lg bg-card border border-border flex items-center justify-between gap-3 transition-colors hover:bg-muted/50 hover:border-primary/40 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {format(new Date(a.date), "dd 'de' MMM yyyy 'às' HH:mm", { locale: ptBR })}
                          </p>
                           <AppointmentChips
                             appointment={a}
                             service={service}
                             compact
                             className="mt-0.5"
                           />
                          {daysLabel && (
                            <p className="text-[11px] text-muted-foreground mt-0.5">{daysLabel}</p>
                          )}
                          <SeloAgendaFicha status={a.confirmationStatus} className="mt-1" />
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {sp ? (
                            <span className="flex flex-col items-end gap-1">
                              <StatusBadge status={sp.estado} />
                              {sp.estado !== 'paga_em_dinheiro' && (
                                <span className="text-sm text-muted-foreground whitespace-nowrap">
                                  {sp.estado === 'quitada' ? (sp.quitadaEm ? `em ${format(new Date(sp.quitadaEm), 'dd/MM')}` : '')
                                    : sp.estado === 'parcial' ? <><span className="font-semibold">{formatCurrency(sp.aberto)}</span> <span className="text-xs">de {formatCurrency(sp.total)} em aberto</span></>
                                    : <><span className="font-semibold">{formatCurrency(sp.total)}</span> <span className="text-xs">em permuta</span></>}
                                </span>
                              )}
                            </span>
                          ) : situacaoPagamento(a, permutaCorteEm) === 'permuta' ? (
                            <span className="flex flex-col items-end gap-1">
                              <StatusBadge status="permuta" />
                              <span className="text-sm text-muted-foreground whitespace-nowrap">
                                <span className="font-semibold">{formatCurrency(a.amount)}</span> <span className="text-xs">em permuta</span>
                              </span>
                            </span>
                          ) : (
                            <span className="text-sm font-semibold text-primary">
                              {formatCurrency(a.amount)}
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-muted-foreground" />
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>

            )}
          </section>
        </TabsContent>

        <TabsContent value="crm">
          <ClienteCrmTab clientId={client.id} />
        </TabsContent>

        <TabsContent value="fotos">
          <ClientPhotosTab clientId={client.id} />
        </TabsContent>

        <TabsContent value="anamnese">
          <ClienteAnamneseTab clientId={client.id} />
        </TabsContent>
      </Tabs>

      {enviarAgendaAberto && (
        <EnviarAgendaSheet cliente={client} agendamentos={clientAppointments} servicos={services}
          onOpenChange={setEnviarAgendaAberto} />
      )}
      <AppointmentDetailSheet
        appointment={selectedAppointment}
        onOpenChange={(open) => !open && setSelectedAppointment(null)}
        transactions={clientTransactions.filter(
          (t) => t.appointmentId === selectedAppointment?.id,
        )}
        clientId={client.id}
        permuta={selectedAppointment ? situacaoPermuta(selectedAppointment) : null}
        saldoAnteriorData={saldoInicialEmAberto?.date}
        onRegistrarFuiAtendida={(valor) => setFuiAtendidaValor(valor)}
      />
      {fuiAtendidaValor != null && (
        <PermutaFormSheet cliente={client} saldo={quitacao.saldo} tipo="fui_atendida" valorInicial={fuiAtendidaValor} quebrarSaldoAnterior
          onClose={() => setFuiAtendidaValor(null)} onSalvo={() => setSelectedAppointment(null)} />
      )}
    </MainLayout>
  );
}


function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
}) {
  return (
    <div className="p-3 rounded-xl bg-card border border-border shadow-soft">
      <div className="flex items-center gap-1.5 text-muted-foreground text-xs mb-1">
        <Icon className="w-3.5 h-3.5" />
        {label}
      </div>
      <p className="font-semibold text-sm">{value}</p>
    </div>
  );
}

