import { ArrowRight, CheckCircle2, FileSpreadsheet, MapPin, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LogoMark } from './LogoMark';

export function LoginView() {
  const { loginWithGoogle, signingIn, authError } = useAuth();

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
        <LogoMark />
        <button
          type="button"
          onClick={loginWithGoogle}
          disabled={signingIn}
          className="h-10 px-5 rounded-xl bg-[#0f2544] text-white text-sm font-semibold hover:bg-[#17345e] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          Entrar
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-7">
          <h1
            className="font-display font-extrabold text-[#0f172a] tracking-tight leading-[1.08] mb-5 max-w-2xl"
            style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.35rem)', textWrap: 'balance' }}
          >
            Nunca mais perca a conta dos dias trabalhados, dobras e valores a receber.
          </h1>
          <p className="text-base sm:text-lg text-[#556070] leading-relaxed max-w-xl mb-8">
            Bata o ponto pelo celular com comprovante de geolocalização, separe exatamente o que já foi pago do que está pendente e envie relatórios prontos para o responsável pelo WhatsApp.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-4">
            <button
              type="button"
              onClick={loginWithGoogle}
              disabled={signingIn}
              className="h-13 px-7 rounded-xl bg-[#0f2544] text-white text-base font-semibold hover:bg-[#17345e] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
            >
              <span>{signingIn ? 'Conectando...' : 'Continuar com Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          {authError && (
            <p className="text-sm text-red-700 font-medium mt-2">{authError}</p>
          )}
          <p className="text-xs text-[#556070]">
            Seus registros ficam salvos na nuvem e acessíveis tanto no celular quanto no computador.
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-[#e4e7ec] rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0f172a]">
                Tudo conferido na ponta do lápis
              </h2>
              <p className="text-sm text-[#556070] mt-1">
                Feito para quem trabalha por diária, escala ou cooperativa.
              </p>
            </div>

            <div className="divide-y divide-[#e4e7ec]">
              <div className="py-4 flex items-start gap-3.5">
                <MapPin className="w-5 h-5 text-[#0f2544] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0f172a]">
                    Ponto com geolocalização real
                  </h3>
                  <p className="text-sm text-[#556070] mt-0.5 leading-relaxed">
                    Cada entrada e saída salva horário, coordenadas GPS, precisão e link direto no mapa para comprovação.
                  </p>
                </div>
              </div>

              <div className="py-4 flex items-start gap-3.5">
                <CheckCircle2 className="w-5 h-5 text-[#15803d] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0f172a]">
                    Dobras, domingos e pagamentos separados
                  </h3>
                  <p className="text-sm text-[#556070] mt-0.5 leading-relaxed">
                    Vincule cada Pix ou pagamento recebido ao dia certo e veja na hora o saldo que ainda falta receber.
                  </p>
                </div>
              </div>

              <div className="py-4 flex items-start gap-3.5">
                <FileSpreadsheet className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0f172a]">
                    Relatório automático para WhatsApp e PDF
                  </h3>
                  <p className="text-sm text-[#556070] mt-0.5 leading-relaxed">
                    Gere um resumo completo da semana ou quinzena e envie direto para o supervisor confirmar os valores.
                  </p>
                </div>
              </div>

              <div className="pt-4 flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-[#0f2544] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0f172a]">
                    Histórico privado e seguro
                  </h3>
                  <p className="text-sm text-[#556070] mt-0.5 leading-relaxed">
                    Somente a sua conta pode visualizar, lançar ou exportar seus turnos e comprovantes.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
