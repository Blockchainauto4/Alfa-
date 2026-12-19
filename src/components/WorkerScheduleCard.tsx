import { useCallback, useEffect, useState } from 'react';
import { Loader2, LogOut, QrCode, ScanLine } from 'lucide-react';
import {
  fetchScheduleSlots,
  fetchWorkspaceById,
  joinWorkspaceByCode,
  verifySlotQrCode,
} from '../lib/coordinatorService';
import { formatDateShortBR, getWeekdayShort, toLocalDateKey } from '../lib/format';
import {
  SHIFT_TYPE_LABELS,
  SLOT_STATUS_LABELS,
  type ScheduleSlot,
  type Workspace,
} from '../types';
import { QrCodeDisplayModal, QrScannerModal } from './QrComponents';

const STORAGE_KEY = 'pontoalfa_linked_workspace_id';

export function WorkerScheduleCard({
  uid,
  workerName,
  onShowToast,
}: {
  uid: string;
  workerName: string;
  onShowToast: (msg: string) => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [joinInput, setJoinInput] = useState('');
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [qrDisplay, setQrDisplay] = useState<{ slot: ScheduleSlot; mode: 'IN' | 'OUT' } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const loadLinked = useCallback(async (wsId: string) => {
    if (!wsId) return;
    setLoading(true);
    setError(null);
    try {
      const ws = await fetchWorkspaceById(wsId);
      if (!ws) {
        setWorkspace(null);
        setSlots([]);
        return;
      }
      setWorkspace(ws);
      const list = await fetchScheduleSlots(ws.id);
      setSlots(list);
    } catch {
      setError('Não foi possível acessar a escala desta unidade.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (workspaceId) {
      void loadLinked(workspaceId);
    }
  }, [workspaceId, loadLinked]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await joinWorkspaceByCode(uid, workerName || 'Trabalhador', joinInput);
      if (res.error || !res.workspace) {
        setError(res.error || 'Código inválido.');
        return;
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, res.workspace.id);
      } catch {
        // ignore
      }
      setWorkspaceId(res.workspace.id);
      setWorkspace(res.workspace);
      setJoinInput('');
      const list = await fetchScheduleSlots(res.workspace.id);
      setSlots(list);
      onShowToast(`Conectado à escala de ${res.workspace.name}!`);
    } finally {
      setLoading(false);
    }
  };

  const handleLeave = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setWorkspaceId('');
    setWorkspace(null);
    setSlots([]);
  };

  const handleScan = async (rawPayload: string) => {
    if (!workspace) return { ok: false, message: 'Sem unidade vinculada.' };
    const res = await verifySlotQrCode({
      uid,
      workspaceId: workspace.id,
      slots,
      rawPayload,
      captureGps: true,
    });
    if (res.ok) {
      await loadLinked(workspace.id);
      onShowToast(res.message);
    }
    return { ok: res.ok, message: res.message };
  };

  const todayKey = toLocalDateKey();
  const upcomingSlots = slots.filter((s) => s.date >= todayKey || s.status === 'em_turno').slice(0, 4);

  return (
    <section className="bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e4e7ec]">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0f172a]">
            Escala do coordenador e QR Code
          </h2>
          <p className="text-xs text-[#556070] mt-0.5">
            {workspace
              ? `${workspace.name}${workspace.unitName ? ` · ${workspace.unitName}` : ''} · Código ${workspace.id}`
              : 'Digite o código da equipe para ver sua grade e confirmar turnos via QR Code.'}
          </p>
        </div>

        {workspace && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="min-h-[38px] px-3 rounded-lg bg-[#15803d] text-white text-xs font-bold hover:bg-[#166534] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Escanear QR
            </button>
            <button
              type="button"
              onClick={handleLeave}
              aria-label="Sair da equipe"
              className="min-h-[38px] min-w-[38px] rounded-lg border border-[#e4e7ec] text-[#556070] hover:text-red-700 inline-flex items-center justify-center cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {!workspace ? (
        <form onSubmit={handleJoin} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
            placeholder="Código da equipe (ex: ALFA-4K8P)"
            className="flex-1 h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm font-mono uppercase"
          />
          <button
            type="submit"
            disabled={loading || !joinInput.trim()}
            className="min-h-[44px] px-5 rounded-xl bg-[#0f2544] text-white text-xs font-bold hover:bg-[#17345e] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Conectar à grade
          </button>
        </form>
      ) : loading ? (
        <p className="py-4 text-xs text-[#556070] inline-flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Atualizando horários...
        </p>
      ) : upcomingSlots.length === 0 ? (
        <p className="py-4 text-xs text-[#556070]">
          Nenhum turno futuro programado nesta unidade ainda.
        </p>
      ) : (
        <ul className="divide-y divide-[#e4e7ec]">
          {upcomingSlots.map((slot) => (
            <li key={slot.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0f172a] truncate">
                  {formatDateShortBR(slot.date)} ({getWeekdayShort(slot.date)}) · {slot.startTime}–
                  {slot.endTime} · {slot.workerNames.join(' + ')}
                </p>
                <p className="text-xs text-[#556070]">
                  {slot.isPairShift ? 'Dupla' : 'Individual'} · {SHIFT_TYPE_LABELS[slot.shiftType]} ·{' '}
                  <span
                    className={
                      slot.status === 'concluido'
                        ? 'text-[#15803d] font-semibold'
                        : slot.status === 'em_turno'
                        ? 'text-[#b45309] font-semibold'
                        : ''
                    }
                  >
                    {SLOT_STATUS_LABELS[slot.status]}
                  </span>
                </p>
              </div>

              {slot.status !== 'concluido' && (
                <button
                  type="button"
                  onClick={() =>
                    setQrDisplay({
                      slot,
                      mode: slot.status === 'em_turno' ? 'OUT' : 'IN',
                    })
                  }
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    slot.status === 'em_turno'
                      ? 'bg-[#15803d] text-white hover:bg-[#166534]'
                      : 'bg-[#0f2544] text-white hover:bg-[#17345e]'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  {slot.status === 'em_turno' ? 'QR Fechamento' : 'QR Entrada'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {error && <p className="text-xs font-medium text-red-700">{error}</p>}

      {qrDisplay && (
        <QrCodeDisplayModal
          slot={qrDisplay.slot}
          initialMode={qrDisplay.mode}
          onClose={() => setQrDisplay(null)}
        />
      )}

      {scannerOpen && (
        <QrScannerModal
          title="Validar turno via QR Code"
          subtitle="Escaneie o QR de entrada ou fechamento do coordenador."
          onScanCode={handleScan}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </section>
  );
}
