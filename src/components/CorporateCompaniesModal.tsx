import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Plus, Pencil, Trash2, X, Loader2, Check, AlertCircle } from 'lucide-react';
import type { CorporateCompany, CorporateDiscRate } from '../types/finance';
import type { CorporateCompanyPayload } from '../lib/firestoreService';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import { getHolidayTitleFontClass } from '../lib/mascotAssets';
import { TikiMascotSvg } from './TikiMascotSvg';
import { MarqueeText } from './MarqueeText';
import { AppModal } from './AppModal';

interface CorporateCompaniesModalProps {
  open: boolean;
  onClose: () => void;
  companies: CorporateCompany[];
  isAdmin: boolean;
  onCreateCompany: (payload: CorporateCompanyPayload) => Promise<CorporateCompany>;
  onUpdateCompany: (companyId: string, payload: CorporateCompanyPayload) => Promise<void>;
  onDeleteCompany: (companyId: string) => Promise<void>;
  onSelectAfterCreate?: (company: CorporateCompany) => void;
  initialMode?: 'list' | 'new';
}

const EMPTY_FORM: CorporateCompanyPayload = {
  name: '',
  customerId: '',
  address: '',
  province: 'SULAWESI TENGAH',
  phone: '-',
  contractNo: '-',
  defaultDiscRate: 'none',
};

export function CorporateCompaniesModal({
  open,
  onClose,
  companies,
  isAdmin,
  onCreateCompany,
  onUpdateCompany,
  onDeleteCompany,
  onSelectAfterCreate,
  initialMode = 'list',
}: CorporateCompaniesModalProps) {
  const [form, setForm] = useState<CorporateCompanyPayload>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const holidayTheme = getActiveHolidayTheme();
  const titleFontClass = getHolidayTitleFontClass(holidayTheme);
  const isHoliday = holidayTheme.isHoliday !== false;

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setSuccessMsg(null);
      if (initialMode === 'new') {
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
    }
  }, [open, initialMode]);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setErrorMsg(null);
  };

  const handleEdit = (c: CorporateCompany) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      customerId: c.customerId,
      address: c.address,
      province: c.province || 'SULAWESI TENGAH',
      phone: c.phone || '-',
      contractNo: c.contractNo || '-',
      defaultDiscRate: c.defaultDiscRate || 'none',
    });
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Nama perusahaan wajib diisi minimal 2 karakter.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const payload: CorporateCompanyPayload = {
        name: cleanName.toUpperCase(),
        customerId: form.customerId.trim().toUpperCase(),
        address: form.address.trim().toUpperCase(),
        province: (form.province.trim() || 'SULAWESI TENGAH').toUpperCase(),
        phone: form.phone.trim() || '-',
        contractNo: form.contractNo.trim() || '-',
        defaultDiscRate: form.defaultDiscRate,
      };
      if (editingId) {
        await onUpdateCompany(editingId, payload);
        setSuccessMsg(`Data "${payload.name}" berhasil diperbarui.`);
        resetForm();
      } else {
        const created = await onCreateCompany(payload);
        setSuccessMsg(`Perusahaan "${created.name}" berhasil didaftarkan.`);
        resetForm();
        onSelectAfterCreate?.(created);
      }
    } catch {
      setErrorMsg('Gagal menyimpan data perusahaan. Silakan coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: CorporateCompany) => {
    setDeletingId(c.id);
    setErrorMsg(null);
    try {
      await onDeleteCompany(c.id);
      if (editingId === c.id) resetForm();
      setSuccessMsg(`Perusahaan "${c.name}" berhasil dihapus dari daftar.`);
    } catch {
      setErrorMsg('Gagal menghapus perusahaan. Hanya admin yang dapat menghapus.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppModal onClose={onClose} className="no-print">
      <div
        className={`bg-white rounded-2xl border border-slate-200/80 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden ${holidayTheme.loginCardBorderClass}`}
      >
        <div
          className="h-1.5 w-full shrink-0"
          style={{ background: holidayTheme.accentGradientStyle }}
        />
        {/* Header */}
        <div
          className={`px-6 py-4 border-b border-white/15 flex items-center justify-between gap-3 text-white ${
            isHoliday ? 'tiki-gradient-flow' : ''
          } ${holidayTheme.bannerBgClass}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/20 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`text-base font-bold min-w-0 ${titleFontClass}`}>
                  <MarqueeText>Daftar &amp; Registrasi Perusahaan Corporate</MarqueeText>
                </h3>
                <span className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${holidayTheme.badgeClass}`}>
                  {holidayTheme.sidebarChip}
                </span>
              </div>
              <p className={`text-[11px] ${holidayTheme.subtitleClass}`}>
                <MarqueeText>Data ini digunakan pada pilihan input harian, Surat Tagihan &amp; Invoice</MarqueeText>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <TikiMascotSvg
              theme={holidayTheme}
              route="corporate"
              slot="footer"
              size="xs"
              className="hidden sm:block w-10 h-10 -my-1 tiki-mascot-bob"
            />
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-white/85 hover:bg-white/15 cursor-pointer"
              aria-label="Tutup modal"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Register / Edit Form */}
          <form onSubmit={handleSubmit} className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[#002B7F]">
                {editingId ? 'Ubah Data Perusahaan' : 'Daftarkan Perusahaan Baru'}
              </h4>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Batal Ubah
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nama Perusahaan <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, name: e.target.value.toUpperCase() }))
                  }
                  placeholder="Contoh: PT. BANK BUKOPIN"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white uppercase focus:border-[#0040C0] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Customer ID / No. Pelanggan
                </label>
                <input
                  type="text"
                  value={form.customerId}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, customerId: e.target.value.toUpperCase() }))
                  }
                  placeholder="Contoh: PLW010606701"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono uppercase focus:border-[#0040C0] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Alamat Lengkap (Untuk Invoice)
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, address: e.target.value.toUpperCase() }))
                  }
                  placeholder="Contoh: JL. SULTAN HASANUDDIN NO.4"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white uppercase focus:border-[#0040C0] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Kota / Provinsi
                </label>
                <input
                  type="text"
                  value={form.province}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, province: e.target.value.toUpperCase() }))
                  }
                  placeholder="SULAWESI TENGAH"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white uppercase focus:border-[#0040C0] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  No. Telepon
                </label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, phone: e.target.value.toUpperCase() }))
                  }
                  placeholder="-"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white uppercase focus:border-[#0040C0] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  No. Kontrak
                </label>
                <input
                  type="text"
                  value={form.contractNo}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, contractNo: e.target.value.toUpperCase() }))
                  }
                  placeholder="-"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white uppercase focus:border-[#0040C0] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Diskon Default Corporate
                </label>
                <select
                  value={form.defaultDiscRate}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      defaultDiscRate: e.target.value as CorporateDiscRate,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none cursor-pointer"
                >
                  <option value="none">Tanpa Diskon (0%)</option>
                  <option value="5">Diskon 5%</option>
                  <option value="10">Diskon 10%</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg hover:brightness-110 text-white disabled:opacity-60 cursor-pointer ${holidayTheme.loginTabActiveClass}`}
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {editingId ? 'Simpan Perubahan' : 'Daftarkan Perusahaan'}
              </button>
            </div>
          </form>

          {/* Existing Registered Companies List */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-xs font-bold text-slate-800">
                Perusahaan Terdaftar ({companies.length})
              </h4>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-xs border-collapse">
                  <thead>
                    <tr className={`text-white font-semibold ${holidayTheme.bannerBgClass}`}>
                      <th className="text-left px-3 py-2 border-r border-white/15">Nama Perusahaan</th>
                      <th className="text-left px-3 py-2 border-r border-white/15 w-[130px]">Customer ID</th>
                      <th className="text-left px-3 py-2 border-r border-white/15">Alamat</th>
                      <th className="text-center px-2 py-2 border-r border-white/15 w-[90px]">Diskon</th>
                      <th className="text-center px-2 py-2 w-[84px]">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {companies.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-semibold text-slate-900 border-r border-slate-100">
                          {c.name}
                          {c.phone && c.phone !== '-' && (
                            <span className="block text-[10px] font-normal text-slate-500">
                              Telp: {c.phone}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 border-r border-slate-100">
                          {c.customerId || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600 border-r border-slate-100">
                          {c.address || '—'}
                          {c.province ? `, ${c.province}` : ''}
                        </td>
                        <td className="px-2 py-2.5 text-center border-r border-slate-100">
                          <span className="inline-flex px-2 py-0.5 rounded bg-blue-50 text-[#0040C0] font-semibold text-[11px]">
                            {c.defaultDiscRate === 'none' ? '0%' : `${c.defaultDiscRate}%`}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEdit(c)}
                              title="Ubah data perusahaan"
                              className="p-1.5 rounded-md text-slate-600 hover:bg-blue-50 hover:text-[#0040C0] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={deletingId === c.id}
                                onClick={() => void handleDelete(c)}
                                title="Hapus perusahaan"
                                className="p-1.5 rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                              >
                                {deletingId === c.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {companies.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          Belum ada perusahaan terdaftar. Gunakan formulir di atas untuk mendaftarkan perusahaan pertama.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between gap-3"
          style={{ background: `linear-gradient(90deg, ${holidayTheme.palette.light}80 0%, #F8FAFC 100%)` }}
        >
          <span className="text-[11px] text-slate-500">
            {holidayTheme.sidebarChip} · PT. TIKI IRHANA BERKAH
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 text-xs font-semibold rounded-lg hover:brightness-110 text-white cursor-pointer ${holidayTheme.loginTabActiveClass}`}
          >
            Selesai
          </button>
        </div>
      </div>
    </AppModal>
  );
}
