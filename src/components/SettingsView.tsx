import { useEffect, useState } from 'react';
import { Loader2, LogOut, MapPin, Plus, Trash2 } from 'lucide-react';
import { captureCurrentLocation } from '../lib/geo';
import type { UserProfile, WorkLocation } from '../types';

export function SettingsView({
  profile,
  locations,
  userEmail,
  onSaveProfile,
  onAddLocation,
  onRemoveLocation,
  onLoadSample,
  onLogout,
}: {
  profile: UserProfile;
  locations: WorkLocation[];
  userEmail: string;
  onSaveProfile: (
    updates: Pick<
      UserProfile,
      | 'workerName'
      | 'companyName'
      | 'supervisorName'
      | 'supervisorPhone'
      | 'regularRate'
      | 'sundayRate'
      | 'doubleMultiplier'
    >
  ) => Promise<void>;
  onAddLocation: (data: {
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
  }) => Promise<void>;
  onRemoveLocation: (locationId: string) => Promise<void>;
  onLoadSample: () => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const [workerName, setWorkerName] = useState(profile.workerName);
  const [companyName, setCompanyName] = useState(profile.companyName);
  const [supervisorName, setSupervisorName] = useState(profile.supervisorName);
  const [supervisorPhone, setSupervisorPhone] = useState(profile.supervisorPhone);
  const [regularRate, setRegularRate] = useState(String(profile.regularRate));
  const [sundayRate, setSundayRate] = useState(String(profile.sundayRate));
  const [doubleMultiplier, setDoubleMultiplier] = useState(String(profile.doubleMultiplier));
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [locName, setLocName] = useState('');
  const [locRadius, setLocRadius] = useState('250');
  const [capturingLoc, setCapturingLoc] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);

  useEffect(() => {
    setWorkerName(profile.workerName);
    setCompanyName(profile.companyName);
    setSupervisorName(profile.supervisorName);
    setSupervisorPhone(profile.supervisorPhone);
    setRegularRate(String(profile.regularRate));
    setSundayRate(String(profile.sundayRate));
    setDoubleMultiplier(String(profile.doubleMultiplier));
  }, [
    profile.workerName,
    profile.companyName,
    profile.supervisorName,
    profile.supervisorPhone,
    profile.regularRate,
    profile.sundayRate,
    profile.doubleMultiplier,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile({
        workerName,
        companyName,
        supervisorName,
        supervisorPhone,
        regularRate: Number(regularRate) || 0,
        sundayRate: Number(sundayRate) || 0,
        doubleMultiplier: Number(doubleMultiplier) || 2,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleCaptureWorkLocation = async () => {
    setLocError(null);
    if (!locName.trim()) {
      setLocError('Digite um nome para o local antes de capturar o GPS.');
      return;
    }
    setCapturingLoc(true);
    try {
      const res = await captureCurrentLocation();
      if (!res.geo) {
        setLocError(res.error || 'Não foi possível capturar o GPS.');
        return;
      }
      await onAddLocation({
        name: locName.trim(),
        address: res.geo.address,
        latitude: res.geo.lat,
        longitude: res.geo.lng,
        radiusMeters: Number(locRadius) || 250,
      });
      setLocName('');
    } finally {
      setCapturingLoc(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-start">
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="pb-4 border-b border-[#e4e7ec]">
          <h2 className="font-display text-lg font-bold text-[#0f172a]">
            Dados do trabalhador e valores
          </h2>
          <p className="text-xs text-[#556070] mt-0.5">
            Usados para calcular diárias, dobras e preencher automaticamente o relatório do WhatsApp.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">
              Seu nome / crachá
            </label>
            <input
              type="text"
              required
              value={workerName}
              onChange={(e) => setWorkerName(e.target.value)}
              maxLength={100}
              placeholder="Ex: Bruno"
              className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">
              Cooperativa / empresa
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              maxLength={100}
              placeholder="Ex: Alfa Cooperativa"
              className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">
              Nome do supervisor / chefe
            </label>
            <input
              type="text"
              value={supervisorName}
              onChange={(e) => setSupervisorName(e.target.value)}
              maxLength={100}
              placeholder="Ex: Wildo Souza"
              className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">
              WhatsApp do supervisor (com DDD)
            </label>
            <input
              type="tel"
              value={supervisorPhone}
              onChange={(e) => setSupervisorPhone(e.target.value)}
              maxLength={30}
              placeholder="Ex: 11 99999-9999"
              className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm font-mono"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#e4e7ec]">
          <h3 className="text-sm font-bold text-[#0f172a] mb-3">Tabela de diárias</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Diária normal (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={regularRate}
                onChange={(e) => setRegularRate(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Domingo / Feriado (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={sundayRate}
                onChange={(e) => setSundayRate(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Fator dobra (×)
              </label>
              <input
                type="number"
                step="0.1"
                min={1}
                max={5}
                value={doubleMultiplier}
                onChange={(e) => setDoubleMultiplier(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] px-6 rounded-xl bg-[#0f2544] text-white text-sm font-bold hover:bg-[#17345e] cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </button>
          {savedNotice && (
            <span className="text-xs font-semibold text-[#15803d]">
              Configurações salvas!
            </span>
          )}
        </div>
      </form>

      <div className="lg:col-span-5 space-y-5">
        {/* Saved Work Locations */}
        <section className="bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-[#e4e7ec]">
            <h2 className="font-display text-base font-bold text-[#0f172a]">
              Locais de trabalho (GPS)
            </h2>
            <p className="text-xs text-[#556070] mt-0.5">
              Salve o local onde você trabalha para validar se o ponto foi batido dentro do raio.
            </p>
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              maxLength={100}
              placeholder="Nome do local (ex: Unidade Centro)"
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm"
            />
            <div className="flex gap-2">
              <div className="w-28 shrink-0">
                <input
                  type="number"
                  min={20}
                  max={5000}
                  value={locRadius}
                  onChange={(e) => setLocRadius(e.target.value)}
                  title="Raio em metros"
                  className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
                />
              </div>
              <button
                type="button"
                onClick={handleCaptureWorkLocation}
                disabled={capturingLoc}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#0f2544] text-white text-xs font-bold hover:bg-[#17345e] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {capturingLoc ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                Salvar local com GPS atual
              </button>
            </div>
            <p className="text-[11px] text-[#556070]">Raio padrão de conferência: {locRadius || 250} metros.</p>
            {locError && <p className="text-xs text-red-700 font-medium">{locError}</p>}
          </div>

          {locations.length > 0 && (
            <ul className="divide-y divide-[#e4e7ec] pt-2">
              {locations.map((loc) => (
                <li key={loc.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0f172a] inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0f2544] shrink-0" />
                      <span className="truncate">{loc.name}</span>
                    </p>
                    <p className="text-xs text-[#556070] mt-0.5 truncate">{loc.address}</p>
                    <p className="text-[11px] font-mono text-[#556070] mt-0.5">
                      Raio {loc.radiusMeters} m · {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveLocation(loc.id)}
                    aria-label="Remover local"
                    className="p-2 text-[#556070] hover:text-red-700 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Account & Demo helper */}
        <section className="bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6 space-y-3">
          <div>
            <p className="text-xs text-[#556070]">Conta conectada</p>
            <p className="text-sm font-semibold text-[#0f172a] truncate mt-0.5">{userEmail}</p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={async () => {
                setLoadingSample(true);
                try {
                  await onLoadSample();
                } finally {
                  setLoadingSample(false);
                }
              }}
              disabled={loadingSample}
              className="min-h-[42px] px-4 rounded-xl border border-[#e4e7ec] text-xs font-semibold text-[#0f172a] hover:bg-[#f6f7f9] cursor-pointer disabled:opacity-60"
            >
              {loadingSample ? 'Adicionando exemplo...' : 'Carregar semana exemplo (5 dias + domingo pago)'}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[42px] px-4 rounded-xl border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sair da conta
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
