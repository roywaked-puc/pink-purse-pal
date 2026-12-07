import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { ClientList } from '@/components/settings/ClientList';
import { ServiceList } from '@/components/settings/ServiceList';
import { CategoryList } from '@/components/settings/CategoryList';
import { AccountList } from '@/components/settings/AccountList';
import { BackupDados } from '@/components/settings/BackupDados';
import { ChangePasswordDialog } from '@/components/settings/ChangePasswordDialog';
import { GoogleCalendarSettings } from '@/components/settings/GoogleCalendarSettings';
import { RetentionSettings } from '@/components/settings/RetentionSettings';
import { CrmSettings } from '@/components/settings/CrmSettings';
import { CaixaSettings } from '@/components/settings/CaixaSettings';
import { AnamneseTemplatesSettings } from '@/components/settings/AnamneseTemplatesSettings';
import { MinhaMarcaSettings } from '@/components/settings/MinhaMarcaSettings';
import { MeuPlano } from '@/components/assinatura/MeuPlano';
import { ExcluirConta } from '@/components/conta/ExcluirConta';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useApp } from '@/contexts/AppContext';
import { LogOut, Loader2, Users, Scissors, Tags, Landmark, Wallet, Download, Calendar, Repeat, Heart, ClipboardList, Palette } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BotaoAjuda } from '@/components/ajuda/BotaoAjuda';
import { SeloBelafy } from '@/components/ds/SeloBelafy';
import { HelpCircle, ChevronRight } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

const Configuracoes = () => {
  const { user, signOut } = useAuth();
  const { loading, clients, services, categories, accounts } = useApp();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const abrirParam = searchParams.get('abrir') ?? undefined;
  const secaoInicial = abrirParam === 'export' ? 'backup' : abrirParam === 'tabela-precos' ? 'services' : abrirParam;

  const handleLogout = async () => {
    await signOut();
    toast({
      title: 'Até logo!',
      description: 'Você saiu da sua conta.',
    });
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <PageHeader
        title="Configurações"
        subtitle="Personalize seu app"
        action={<BotaoAjuda secao="primeiros-passos" />}
      />

      <div className="space-y-4">
        <button type="button" onClick={() => navigate('/ajuda')} className="w-full flex items-center gap-3 p-4 border rounded-lg text-left hover:bg-muted/50 transition-colors">
          <HelpCircle className="w-5 h-5 text-primary shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold">Ajuda</p>
            <p className="text-sm text-muted-foreground">Manual do app e primeiros passos</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>

        {/* User Info */}
        <div className="p-4 bg-muted/50 rounded-lg">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Conectado como</p>
            <p className="font-medium truncate min-w-0">{user?.email}</p>
          </div>
          <div className="flex gap-2 mt-3">
            <div className="flex-1 min-w-0 [&_button]:w-full">
              <ChangePasswordDialog />
            </div>
            <Button variant="outline" size="sm" onClick={handleLogout} className="flex-1">
              <LogOut className="h-4 w-4 mr-2" />
              Sair
            </Button>
          </div>
        </div>

        <Accordion type="single" collapsible defaultValue={secaoInicial} className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <AccordionItem value="meu-plano" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4"><div className="flex items-center gap-3"><Wallet className="h-5 w-5 text-primary" /><div className="text-left"><p className="font-semibold">Meu Plano</p><p className="text-sm text-muted-foreground font-normal">Teste e assinatura Pro</p></div></div></AccordionTrigger>
            <AccordionContent><MeuPlano /></AccordionContent>
          </AccordionItem>
          <AccordionItem value="minha-marca" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Palette className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Minha Marca</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    Nome, logo e cor do seu negócio
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <MinhaMarcaSettings />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="clients" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Users className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Clientes</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    {clients.length} cadastrados
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <ClientList />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="services" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Scissors className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Serviços</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    {services.length} cadastrados
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <ServiceList />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="categories" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Tags className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Categorias</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    {categories.length} cadastradas
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <CategoryList />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="accounts" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Landmark className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Contas e Bancos</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    {accounts.length} cadastradas
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <AccountList />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="google-calendar" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Calendar className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Google Calendar</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    Sincronização automática
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <GoogleCalendarSettings />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="retention" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Repeat className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Retenção de Clientes</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    Intervalos, lembretes e cores dos retornos
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <RetentionSettings />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="crm" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Heart className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">CRM</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    Inativas, confirmação e VIPs
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <CrmSettings />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="anamnese" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <ClipboardList className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Modelos de Anamnese</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    Prontuário digital com assinatura
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <AnamneseTemplatesSettings />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="caixa" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Wallet className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Separação de Caixa</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    Reserva da empresa a cada atendimento
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <CaixaSettings />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="backup" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-3">
                <Download className="h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="font-semibold">Backup dos meus dados</p>
                  <p className="text-sm text-muted-foreground font-normal">
                    Clientes, agenda, financeiro, fichas e fotos
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <BackupDados />
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        <ExcluirConta />
        <nav aria-label="Documentos legais" className="flex flex-wrap justify-center gap-x-6">
          <Button variant="link" asChild className="min-h-11 px-0"><Link to="/termos">Termos de Uso</Link></Button>
          <Button variant="link" asChild className="min-h-11 px-0"><Link to="/privacidade">Política de Privacidade</Link></Button>
        </nav>
        <SeloBelafy />
      </div>
    </MainLayout>
  );
};

export default Configuracoes;
