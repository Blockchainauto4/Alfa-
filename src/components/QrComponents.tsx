import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { QRCodeSVG } from 'qrcode.react';
import { Camera, Check, CheckCircle2, Copy, Keyboard, Loader2, X, AlertCircle } from 'lucide-react';
import { buildQrPayload } from '../lib/coordinatorService';
import { formatDateShortBR, getWeekdayShort } from '../lib/format';
import { SHIFT_TYPE_LABELS, type ScheduleSlot } from '../types';

export function QrCodeDisplayModal({
  slot,
  initialMode = 'IN',
  onClose,
}: {
  slot: ScheduleSlot;
  initialMode?: 'IN' | 'OUT';
  onClose: () => void;
}) {
  const [mode, setMode] = useState<'IN' | 'OUT'>(initialMode);
  const [copied, setCopied] = useState(false);

  const token = mode === 'IN' ? slot.checkinQrCode : slot.checkoutQrCode;
  const payload = buildQrPayload(mode, slot.workspaceId, slot.id, token);
  const isVerified =
    mode === 'IN' ? Boolean(slot.checkinVerifiedAt) : Boolean(slot.checkoutVerifiedAt);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#e4e7ec] p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0f172a]">
              {mode === 'IN' ? 'QR Code de Entrada' : 'QR Code de Fechamento'}
            </h2>
            <p className="text-xs text-[#556070] mt-0.5">
              {formatDateShortBR(slot.date)} ({getWeekdayShort(slot.date)}) · {slot.startTime}–
              {slot.endTime} · {SHIFT_TYPE_LABELS[slot.shiftType]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] -mr-2 rounded-lg text-[#556070] hover:bg-[#f6f7f9] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toggle Entrada / Fechamento */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#f6f7f9] rounded-xl">
          <button
            type="button"
            onClick={() => setMode('IN')}
            className={`min-h-[40px] text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              mode === 'IN' ? 'bg-[#0f2544] text-white' : 'text-[#556070] hover:text-[#0f172a]'
            }`}
          >
            Entrada
          </button>
          <button
            type="button"
            onClick={() => setMode('OUT')}
            className={`min-h-[40px] text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              mode === 'OUT' ? 'bg-[#15803d] text-white' : 'text-[#556070] hover:text-[#0f172a]'
            }`}
          >
            Fechamento
          </button>
        </div>

        <div className="text-center space-y-3">
          <div className="inline-flex p-4 bg-white border-2 border-[#0f2544] rounded-2xl">
            <QRCodeSVG value={payload} size={216} level="M" includeMargin={false} />
          </div>

          <div>
            <p className="text-sm font-bold text-[#0f172a]">
              {slot.workerNames.join(' + ')}
              {slot.isPairShift ? ' (Dupla)' : ''}
            </p>
            <p className="text-xs text-[#556070] mt-0.5">
              {mode === 'IN'
                ? 'Aponte o celular do coordenador para confirmar a entrada.'
                : 'Aponte o celular do coordenador para confirmar o fechamento do turno.'}
            </p>
          </div>

          {isVerified && (
            <p className="text-xs font-semibold text-[#15803d] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {mode === 'IN' ? 'Entrada já verificada!' : 'Fechamento já confirmado!'}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-[#e4e7ec] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-[#556070]">Código manual</p>
            <p className="font-mono tabular-nums text-sm font-bold text-[#0f172a]">{token}</p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[42px] px-4 rounded-xl border border-[#e4e7ec] text-xs font-semibold text-[#0f172a] hover:bg-[#f6f7f9] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-[#15803d]" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copiado!' : 'Copiar código'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function QrScannerModal({
  title = 'Ler QR Code do turno',
  subtitle = 'Aponte a câmera para o QR de entrada ou de fechamento de turno.',
  onScanCode,
  onClose,
}: {
  title?: string;
  subtitle?: string;
  onScanCode: (rawPayload: string) => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}) {
  const scannerRegionId = 'pontoalfa-qr-reader';
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyScanRef = useRef(false);

  const [tab, setTab] = useState<'camera' | 'manual'>('camera');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);
  const [manualCode, setManualCode] = useState('');
  const [processing, setProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        inst.clear();
      } catch {
        // ignore cleanup error
      }
    }
  };

  useEffect(() => {
    if (tab !== 'camera') {
      void stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setStarting(true);

    const start = async () => {
      try {
        const html5Qr = new Html5Qrcode(scannerRegionId);
        scannerRef.current = html5Qr;
        await html5Qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            if (busyScanRef.current || cancelled) return;
            busyScanRef.current = true;
            setProcessing(true);
            try {
              const res = await onScanCode(decodedText);
              setFeedback(res);
              if (res.ok) {
                await stopCamera();
              } else {
                window.setTimeout(() => {
                  busyScanRef.current = false;
                }, 1500);
              }
            } finally {
              setProcessing(false);
            }
          },
          () => {
            // ignore frame decode miss
          }
        );
        if (!cancelled) setStarting(false);
      } catch {
        if (!cancelled) {
          setStarting(false);
          setCameraError(
            'Não foi possível acessar a câmera. Libere a permissão do navegador ou use a aba "Digitar código".'
          );
        }
      }
    };

    const t = window.setTimeout(() => void start(), 80);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
      void stopCamera();
    };
  }, [tab]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    setProcessing(true);
    setFeedback(null);
    try {
      const res = await onScanCode(manualCode.trim());
      setFeedback(res);
      if (res.ok) {
        setManualCode('');
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        void stopCamera();
        onClose();
      }}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#e4e7ec] p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0f172a]">{title}</h2>
            <p className="text-xs text-[#556070] mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopCamera();
              onClose();
            }}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] -mr-2 rounded-lg text-[#556070] hover:bg-[#f6f7f9] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-[#f6f7f9] rounded-xl">
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setTab('camera');
            }}
            className={`min-h-[40px] text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'camera' ? 'bg-white text-[#0f172a] shadow-xs' : 'text-[#556070]'
            }`}
          >
            <Camera className="w-4 h-4" />
            Câmera
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setTab('manual');
            }}
            className={`min-h-[40px] text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'manual' ? 'bg-white text-[#0f172a] shadow-xs' : 'text-[#556070]'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            Digitar código
          </button>
        </div>

        {tab === 'camera' && !feedback?.ok && (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl bg-[#0f172a] min-h-[260px] flex items-center justify-center">
              <div id={scannerRegionId} className="w-full" />
              {starting && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-xs gap-2 bg-[#0f172a]">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Abrindo câmera...
                </div>
              )}
              {processing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-xs gap-2 bg-black/70">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Validando turno e localização...
                </div>
              )}
            </div>
            {cameraError && (
              <p className="text-xs text-red-700 font-medium leading-relaxed">{cameraError}</p>
            )}
          </div>
        )}

        {tab === 'manual' && !feedback?.ok && (
          <form onSubmit={handleManualSubmit} className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">
                Código do turno (ex: IN-8K2P ou OUT-9M3Q)
              </label>
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                placeholder="IN-XXXXX ou OUT-XXXXX"
                className="w-full h-12 px-3.5 rounded-xl border border-[#e4e7ec] text-sm font-mono uppercase focus:outline-none focus:border-[#0f2544]"
              />
            </div>
            <button
              type="submit"
              disabled={processing || !manualCode.trim()}
              className="w-full min-h-[48px] rounded-xl bg-[#0f2544] text-white text-sm font-bold hover:bg-[#17345e] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Verificar código
            </button>
          </form>
        )}

        {feedback && (
          <div
            className={`p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
              feedback.ok
                ? 'bg-green-50 border-green-200 text-[#166534]'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div className="space-y-2 flex-1">
              <p className="font-semibold leading-snug">{feedback.message}</p>
              {feedback.ok && (
                <button
                  type="button"
                  onClick={() => {
                    setFeedback(null);
                    busyScanRef.current = false;
                  }}
                  className="text-xs font-bold underline cursor-pointer"
                >
                  Ler outro QR Code
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
