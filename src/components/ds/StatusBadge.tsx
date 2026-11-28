import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ConfirmationStatus, PaymentStatus } from '@/types';

type Status = ConfirmationStatus | PaymentStatus | 'enviado' | 'permuta' | 'agendada' | 'em_aberto' | 'parcial' | 'quitada' | 'paga_em_dinheiro';

interface StatusBadgeProps {
  status: Status;
  className?: string;
  /** Mostra uma setinha indicando que o selo pode ser tocado. */
  withChevron?: boolean;
}

export const STATUS_LABELS: Record<Status, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  atendido: 'Atendido',
  cancelado: 'Cancelado',
  retorno_previsto: 'Retorno previsto',
  pago: 'Pago',
  nao_pago: 'Não pago',
  sinal: 'Sinal',
  enviado: 'Enviado ✓',
  permuta: 'Permuta',
  agendada: 'Agendada',
  em_aberto: 'Em aberto',
  parcial: 'Parcial',
  quitada: 'Quitada',
  paga_em_dinheiro: 'Paga em dinheiro',
};

const STYLES: Record<Status, string> = {
  pendente: 'bg-amber-100 text-amber-800 border-amber-200',
  confirmado: 'bg-blue-100 text-blue-800 border-blue-200',
  atendido: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  cancelado: 'bg-muted text-muted-foreground border-border',
  retorno_previsto: 'bg-orange-100 text-orange-800 border-orange-200',
  pago: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  nao_pago: 'bg-rose-100 text-rose-800 border-rose-200',
  sinal: 'bg-amber-100 text-amber-800 border-amber-200',
  enviado: 'bg-primary/10 text-primary border-primary/20',
  permuta: 'bg-violet-100 text-violet-800 border-violet-200',
  agendada: 'bg-violet-100 text-violet-800 border-violet-200',
  em_aberto: 'bg-warning/15 text-warning border-warning/20',
  parcial: 'bg-warning/15 text-warning border-warning/20',
  quitada: 'bg-success/15 text-success border-success/20',
  paga_em_dinheiro: 'bg-success/15 text-success border-success/20',
};

export function StatusBadge({ status, className, withChevron }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
        STYLES[status],
        className,
      )}
    >
      {status === 'quitada' && <Check className="w-3 h-3 mr-0.5" aria-hidden="true" />}
      {STATUS_LABELS[status]}
      {withChevron && <ChevronDown className="w-3 h-3 ml-0.5 -mr-0.5" aria-hidden="true" />}
    </span>
  );
}

/** Rótulos de agenda usados só na ficha da cliente e no detalhe do atendimento. */
const ROTULOS_AGENDA_FICHA: Record<ConfirmationStatus, string> = {
  pendente: 'A confirmar',
  confirmado: 'Confirmada',
  atendido: 'Atendida',
  cancelado: 'Cancelada',
  retorno_previsto: STATUS_LABELS.retorno_previsto,
};
export function SeloAgendaFicha({ status, className }: { status: ConfirmationStatus; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground', className)}>{ROTULOS_AGENDA_FICHA[status]}</span>;
}
