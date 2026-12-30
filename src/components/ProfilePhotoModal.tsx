import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { X, Camera, Upload, RotateCcw, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { InitialsAvatar } from './UserAvatarChip';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import { getHolidayTitleFontClass } from '../lib/mascotAssets';
import { TikiMascotSvg } from './TikiMascotSvg';
import { MarqueeText } from './MarqueeText';
import { AppModal } from './AppModal';

interface ProfilePhotoModalProps {
  open: boolean;
  onClose: () => void;
  fallbackAvatarSrc?: string;
  onSaved?: (msg: string) => void;
}

const MAX_OUTPUT_PX = 256;
const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB raw file before client resize

function resizeImageToJpegDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        // Center-crop square into 256x256 JPEG for crisp circular avatar
        const canvas = document.createElement('canvas');
        canvas.width = MAX_OUTPUT_PX;
        canvas.height = MAX_OUTPUT_PX;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, MAX_OUTPUT_PX, MAX_OUTPUT_PX);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, MAX_OUTPUT_PX, MAX_OUTPUT_PX);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function ProfilePhotoModal({
  open,
  onClose,
  fallbackAvatarSrc,
  onSaved,
}: ProfilePhotoModalProps) {
  const { sessionUser, profile, updateProfileAvatar } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [resetRequested, setResetRequested] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const holidayTheme = getActiveHolidayTheme();
  const titleFontClass = getHolidayTitleFontClass(holidayTheme);
  const isHoliday = holidayTheme.isHoliday !== false;

  useEffect(() => {
    if (open) {
      setPreviewUrl(null);
      setResetRequested(false);
      setErrorMsg(null);
    }
  }, [open]);

  if (!open || !sessionUser) return null;

  const hasCustomAvatar = Boolean(sessionUser.avatarUrl);
  const displayedAvatar = resetRequested
    ? sessionUser.googleAvatarUrl || fallbackAvatarSrc || ''
    : previewUrl || profile?.avatarUrl || fallbackAvatarSrc || '';

  const hasChanges = Boolean(previewUrl) || (resetRequested && hasCustomAvatar);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);

    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setErrorMsg('Pilih file gambar berformat JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setErrorMsg('Ukuran file terlalu besar (maksimal 8 MB).');
      return;
    }

    try {
      const dataUrl = await resizeImageToJpegDataUrl(file);
      if (dataUrl.length > 350_000) {
        setErrorMsg('Ukuran hasil foto masih terlalu besar. Coba pilih foto lain.');
        return;
      }
      setPreviewUrl(dataUrl);
      setResetRequested(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleSave = async () => {
    if (!hasChanges) {
      onClose();
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = resetRequested ? null : previewUrl;
      const res = await updateProfileAvatar(payload);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyimpan foto profil.');
        return;
      }
      onSaved?.(
        resetRequested
          ? 'Foto profil dikembalikan ke avatar inisial default.'
          : 'Foto profil berhasil diperbarui.'
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppModal onClose={onClose} className="no-print">
      <div
        className={`bg-white rounded-2xl border border-slate-200/80 shadow-2xl w-full max-w-md overflow-hidden ${holidayTheme.loginCardBorderClass}`}
      >
        <div
          className="h-1.5 w-full"
          style={{ background: holidayTheme.accentGradientStyle }}
        />
        {/* Header */}
        <div
          className={`px-5 py-4 text-white flex items-center justify-between gap-3 ${
            isHoliday ? 'tiki-gradient-flow' : ''
          } ${holidayTheme.bannerBgClass}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className={`text-sm font-bold ${titleFontClass}`}>
                <MarqueeText>Edit Foto Profil</MarqueeText>
              </h3>
              <p className={`text-[11px] ${holidayTheme.subtitleClass}`}>
                <MarqueeText>{holidayTheme.sidebarChip} · Ubah foto profil akun Anda</MarqueeText>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <TikiMascotSvg
              theme={holidayTheme}
              route="dashboard"
              slot="footer"
              size="xs"
              className="w-9 h-9 -my-1 tiki-mascot-bob"
            />
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-white/85 hover:bg-white/15 cursor-pointer"
              aria-label="Tutup modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Avatar Preview */}
          <div className="flex flex-col items-center text-center gap-3">
            <div className="relative">
              {displayedAvatar ? (
                <img
                  src={displayedAvatar}
                  alt={sessionUser.displayName}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 rounded-full object-cover border-4 border-slate-100 shadow-md bg-slate-100"
                />
              ) : (
                <InitialsAvatar
                  name={sessionUser.displayName || sessionUser.username}
                  seed={sessionUser.username || sessionUser.displayName}
                  className="w-28 h-28 text-3xl border-4 border-slate-100 shadow-md"
                />
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`absolute bottom-0 right-0 w-9 h-9 rounded-full hover:brightness-110 text-white border-2 border-white shadow flex items-center justify-center cursor-pointer ${holidayTheme.loginTabActiveClass}`}
                title="Pilih foto baru"
                aria-label="Pilih foto baru"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div>
              <p className="text-sm font-bold text-slate-900">{sessionUser.displayName}</p>
              <p className="text-xs text-slate-500 font-mono">@{sessionUser.username}</p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#0040C0]" />
              Pilih Foto dari Perangkat
            </button>

            {(hasCustomAvatar || previewUrl) && !resetRequested && (
              <button
                type="button"
                onClick={() => {
                  setPreviewUrl(null);
                  setResetRequested(true);
                  setErrorMsg(null);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Gunakan Foto Default
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-400 text-center">
            Format JPG, PNG, atau WebP. Foto disesuaikan menjadi persegi.
          </p>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2"
          style={{ background: `linear-gradient(90deg, ${holidayTheme.palette.light}80 0%, #F8FAFC 100%)` }}
        >
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving || !hasChanges}
            onClick={() => void handleSave()}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg hover:brightness-110 text-white cursor-pointer disabled:opacity-50 ${holidayTheme.loginTabActiveClass}`}
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {saving ? 'Menyimpan...' : 'Simpan Foto'}
          </button>
        </div>
      </div>
    </AppModal>
  );
}
