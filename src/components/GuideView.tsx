import { useMemo, useState } from 'react';
import {
  Search,
  ChevronRight,
  ChevronDown,
  BookOpen,
  LayoutDashboard,
  FileSpreadsheet,
  Building2,
  HandCoins,
  MapPin,
  ShieldCheck,
  CalendarDays,
  Settings,
  ArrowRight,
  CheckCircle2,
  LogIn,
  Info,
  CloudSun,
} from 'lucide-react';
import type { ActiveRoute } from './Sidebar';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import { getHolidayTitleFontClass } from '../lib/mascotAssets';
import guideDashboardImg from '../assets/images/guide_dashboard_clean_1798618745791.jpg';
import guideLedgerImg from '../assets/images/guide_ledger_clean_1798618745760.jpg';
import guideCorporateImg from '../assets/images/guide_corporate_billing_1798618699157.jpg';
import guideDebtSubagentImg from '../assets/images/guide_debt_subagent_1798618700501.jpg';
import guideReportsImg from '../assets/images/guide_reports_recap_1798618699040.jpg';
import guideSettingsImg from '../assets/images/guide_settings_security_1798618699744.jpg';

interface GuideTopic {
  id: string;
  category: 'Dasar & Akses' | 'Operasional Harian' | 'Corporate & Utang' | 'Rekapitulasi' | 'Keamanan & Tampilan';
  title: string;
  summary: string;
  icon: typeof BookOpen;
  image: string;
  imageAlt: string;
  targetRoute?: ActiveRoute;
  targetLabel?: string;
  roleNote: string;
  details: Array<{
    heading: string;
    description: string;
    steps: string[];
  }>;
  tips: string[];
}

const GUIDE_TOPICS: GuideTopic[] = [
  {
    id: 'akses-akun',
    category: 'Dasar & Akses',
    title: 'Masuk Akun, Pendaftaran, Persetujuan Direktur & Lupa Kata Sandi',
    summary:
      'Tata cara mengakses aplikasi menggunakan akun resmi, pengajuan akun karyawan baru, mekanisme persetujuan pimpinan, serta pemulihan kata sandi.',
    icon: LogIn,
    image: guideSettingsImg,
    imageAlt: 'Ilustrasi keamanan akun dan verifikasi email',
    roleNote: 'Seluruh Pengguna',
    details: [
      {
        heading: 'Masuk ke Aplikasi & Batas Sesi',
        description:
          'Setiap pengguna wajib masuk menggunakan nama pengguna (username) dan kata sandi yang telah terdaftar serta disetujui. Untuk menjaga keamanan data cabang, sistem akan mengakhiri sesi apabila aplikasi tidak digunakan lebih dari 6 jam.',
        steps: [
          'Masukkan username resmi cabang (contoh: plw.nama) dan kata sandi pada halaman Masuk Akun.',
          'Gunakan ikon mata di sisi kanan kolom kata sandi untuk memastikan ketepatan karakter yang diketik.',
          'Tekan tombol Masuk untuk membuka ruang kerja sesuai hak akses masing-masing jabatan.',
        ],
      },
      {
        heading: 'Pendaftaran Akun Karyawan Baru',
        description:
          'Pegawai baru wajib melakukan verifikasi alamat Gmail melalui Google sebelum mengajukan pembuatan akun. Akun yang baru diajukan berstatus menunggu hingga disetujui oleh Direktur TIKI PLW atau Admin.',
        steps: [
          'Pilih tab Daftar Karyawan, kemudian tekan tombol verifikasi akun Google.',
          'Lengkapi nama tampilan, username yang diinginkan, serta kata sandi minimal 6 karakter.',
          'Tunggu persetujuan pimpinan melalui menu Izin Akun & Menu sebelum akun dapat digunakan.',
        ],
      },
      {
        heading: 'Pemulihan Kata Sandi (Lupa Password)',
        description:
          'Apabila pengguna lupa kata sandi, pemulihan dapat dilakukan secara mandiri melalui tautan Lupa Password? pada halaman masuk.',
        steps: [
          'Tekan tautan Lupa Password? tepat di bawah kolom kata sandi pada formulir masuk.',
          'Pilih metode verifikasi: Kode OTP ke Gmail terdaftar (apabila SMTP server aktif) atau Verifikasi Cepat dengan Akun Google yang telah terhubung.',
          'Masukkan kata sandi baru minimal 6 karakter, lalu masuk kembali menggunakan kata sandi tersebut.',
        ],
      },
    ],
    tips: [
      'Pastikan akun Gmail Anda telah terhubung pada menu Pengaturan agar pemulihan kata sandi berjalan lancar.',
      'Jangan pernah membagikan kata sandi kepada pihak yang tidak berwenang.',
    ],
  },
  {
    id: 'dasbor',
    category: 'Dasar & Akses',
    title: 'Dasbor Keuangan & Pemantauan Kartu KPI Utama',
    summary:
      'Ikhtisar performa finansial Agen Utama Kota Palu secara ringkas meliputi pemasukan usaha, total pengeluaran, saldo tunai, non-tunai, piutang (Corporate & COD), dan saldo utang.',
    icon: LayoutDashboard,
    image: guideDashboardImg,
    imageAlt: 'Ilustrasi dasbor keuangan dan grafik KPI logistik',
    targetRoute: 'dashboard',
    targetLabel: 'Buka Dasbor Keuangan',
    roleNote: 'Direktur, Admin & Karyawan Berizin',
    details: [
      {
        heading: 'Kartu Ringkasan Keuangan (KPI)',
        description:
          'Seluruh indikator utama disajikan berdampingan secara seragam agar perbandingan arus kas dapat dibaca dengan cepat dalam satu pandangan.',
        steps: [
          'Amati Pemasukan Usaha dan Total Pengeluaran untuk mengetahui selisih operasional periode terpilih.',
          'Periksa Saldo Tunai dan Saldo Non-Tunai guna memastikan kecocokan uang fisik di laci serta saldo rekening/QRIS.',
          'Pantau kartu Piutang (Corporate & COD) yang dipisahkan sepenuhnya dari Pemasukan Usaha, Saldo Tunai, dan Saldo Non-Tunai hingga berstatus Lunas.',
        ],
      },
      {
        heading: 'Pemilih Tahun, Grafik Interaktif & Navigasi Cepat',
        description:
          'Pengguna dapat berpindah tahun laporan melalui pemilih tahun pada bilah atas, menekan kartu saldo, maupun mengklik irisan diagram bulat atau baris kategori untuk membuka rincian lengkap dalam jendela pop-up terpusat.',
        steps: [
          'Gunakan panah kiri/kanan atau daftar tahun di pojok kanan atas untuk mengganti periode tahun.',
          'Klik kartu Saldo Utang untuk langsung membuka pengelolaan utang dan cicilan.',
          'Klik grafik/diagram bulat atau baris kategori untuk membuka jendela rincian lengkap yang dilengkapi tombol Unduh JPG HD.',
        ],
      },
    ],
    tips: [
      'Apabila akun karyawan belum memiliki akses ke Dasbor Keuangan, ajukan izin melalui kartu permintaan akses yang tampil pada halaman tersebut.',
    ],
  },
  {
    id: 'laporan-harian',
    category: 'Operasional Harian',
    title: 'Laporan Keuangan Harian, Subtotal Kategori & Catatan Harian',
    summary:
      'Panduan lengkap pengisian transaksi harian, baris tetap (pin), penambahan baris dinamis, pembacaan subtotal kategori berwarna khusus, ekspor JPG, cetak, dan Catatan Harian.',
    icon: FileSpreadsheet,
    image: guideLedgerImg,
    imageAlt: 'Ilustrasi tabel laporan harian dan catatan tempel',
    targetRoute: 'daily',
    targetLabel: 'Buka Laporan Harian',
    roleNote: 'Seluruh Pengguna',
    details: [
      {
        heading: 'Baris Tetap (Pin) & Transaksi Tambahan',
        description:
          'Baris utama operasional cabang tersedia secara tetap agar pencatatan seragam setiap hari. Transaksi lain dapat ditambahkan dengan memilih kategori, metode pembayaran, nominal, serta keterangan singkat.',
        steps: [
          'Pilih tanggal laporan yang ingin dikerjakan melalui kontrol tanggal di bagian atas halaman.',
          'Isi nominal pemasukan/pengeluaran pada baris tetap maupun melalui formulir Tambah Baris Transaksi Lain.',
          'Untuk pos TIKIKU, rincian pembayaran Tunai, Transfer, dan QRIS dapat diisikan secara terpisah agar perhitungan non-tunai tetap akurat.',
        ],
      },
      {
        heading: 'Pengelompokan Kategori & Unduhan JPG HD',
        description:
          'Pada tampilan web, transaksi tambahan dikelompokkan berdasarkan kategori dengan warna khusus agar mudah dibedakan. Hasil unduhan JPG menggunakan ukuran huruf besar yang jelas dan resolusi tinggi (HD) sehingga tabel tetap mudah dibaca tanpa harus diperbesar berlebihan.',
        steps: [
          'Buka fitur Cetak atau Unduh JPG pada Laporan Keuangan Harian.',
          'Pastikan seluruh Piutang Corporate maupun COD yang belum berstatus Lunas tidak ikut masuk ke Pemasukan Usaha, Saldo Tunai, ataupun Saldo Non-Tunai.',
          'Periksa bagian kanan bawah hasil JPG untuk memastikan waktu cetak dan informasi resmi PT. TIKI IRHANA BERKAH · Agen Utama Kota Palu.',
        ],
      },
      {
        heading: 'Catatan / Notes Harian & Sinkronisasi Corporate / COD',
        description:
          'Panel Catatan / Notes Harian digunakan sebagai rincian pendukung di luar hitungan rekapitulasi utama. Seluruh kiriman dari menu Pengiriman Corporate dan Pengiriman COD pada tanggal yang sama tercantum otomatis dalam kondisi terkunci.',
        steps: [
          'Tuliskan catatan tambahan secara manual (misalnya rincian transfer atau QRIS) lalu tekan Simpan Notes.',
          'Kiriman Corporate terkunci di baris atas dengan format Pengiriman Corporate Perusahaan ... Resi ... sebesar Rp ... sesuai urutan input.',
          'Kiriman COD terkunci dengan format Pengiriman COD Tujuan ... Resi ... sebesar Rp ... dan tidak menimpa catatan manual Anda.',
        ],
      },
    ],
    tips: [
      'Seluruh perubahan transaksi dan catatan tersinkronisasi secara langsung (live) ke seluruh perangkat akun yang sedang membuka aplikasi.',
    ],
  },
  {
    id: 'corporate',
    category: 'Corporate & Utang',
    title: 'Pengiriman Corporate, Nomor Resi, Invoice & Sinkronisasi Catatan',
    summary:
      'Pengelolaan pelanggan perusahaan (B2B), pencatatan resi dan biaya pengiriman, potongan diskon, status lunas/tempo, pembuatan dokumen tagihan, dan sinkronisasi ke Catatan Harian.',
    icon: Building2,
    image: guideCorporateImg,
    imageAlt: 'Ilustrasi alur pengiriman corporate, invoice, dan sinkronisasi catatan harian',
    targetRoute: 'corporate',
    targetLabel: 'Buka Pengiriman Corporate',
    roleNote: 'Seluruh Pengguna',
    details: [
      {
        heading: 'Pendaftaran Perusahaan & Pencatatan Resi',
        description:
          'Daftarkan data mitra corporate beserta alamat, kontak, dan tarif diskon bawaan. Setelah itu, setiap pengiriman dapat diinput beserta nomor resi, penerima, tujuan, berat, koli, biaya tambahan, dan nominal bersih.',
        steps: [
          'Tambahkan perusahaan mitra baru melalui tombol kelola perusahaan apabila belum terdaftar.',
          'Pilih tanggal pengiriman, masukkan nomor resi, biaya pengiriman, serta pilih status Lunas atau Tempo.',
          'Simpan baris pengiriman; data akan langsung terhitung pada ringkasan tagihan corporate harian dan bulanan.',
        ],
      },
      {
        heading: 'Sinkronisasi ke Catatan / Notes Harian',
        description:
          'Setiap kali pengiriman corporate ditambahkan, diperbarui, atau dihapus, sistem server menyelaraskan daftar kiriman pada hari tersebut ke baris atas Catatan / Notes Harian dalam kondisi terkunci dengan format Pengiriman Corporate Perusahaan ... Resi ... sebesar Rp ...',
        steps: [
          'Input dua atau lebih kiriman corporate pada tanggal yang sama melalui menu Pengiriman Corporate.',
          'Buka menu Laporan Keuangan Harian pada tanggal tersebut dan gulir ke panel Catatan / Notes Harian.',
          'Periksa bahwa seluruh nomor resi beserta nominal masing-masing telah tertulis rapi tanpa menimpa catatan manual Anda.',
        ],
      },
      {
        heading: 'Pengiriman COD (1 Kolom Biaya COD)',
        description:
          'Pencatatan kiriman COD cukup mengisi Tujuan, Nomor Resi, dan satu kolom nominal Biaya COD. Nilai COD yang belum berstatus Lunas otomatis tersimpan sebagai Piutang COD dan baru masuk ke Pemasukan serta Saldo setelah ditandai Lunas melalui jendela konfirmasi metode bayar.',
        steps: [
          'Buka menu Pengiriman COD dari bilah sisi atau baris tetap di Laporan Keuangan Harian.',
          'Masukkan Tujuan, Nomor Resi, dan nominal pada kolom Biaya COD lalu simpan.',
          'Saat paket sudah dibayar di tujuan, klik tombol status untuk membuka jendela pelunasan di tengah layar dan pilih metode pembayaran (Tunai / Transfer / QRIS).',
        ],
      },
      {
        heading: 'Dokumen Tagihan, Invoice & Label Barcode',
        description:
          'Modul corporate menyediakan pencetakan rekap invoice dan surat tagihan resmi perusahaan untuk mempermudah penagihan berkala kepada mitra B2B.',
        steps: [
          'Pilih nama perusahaan dan rentang tanggal penagihan yang diperlukan.',
          'Gunakan tombol unduh dokumen/cetak untuk memperoleh rincian siap kirim.',
          'Perbarui status menjadi Lunas setelah pembayaran diterima agar masuk ke Pemasukan & Saldo.',
        ],
      },
    ],
    tips: [
      'Apabila tanggal pengiriman corporate atau COD diubah, sistem memindahkan baris terkunci tersebut dari tanggal lama ke tanggal baru.',
    ],
  },
  {
    id: 'utang-subagen',
    category: 'Corporate & Utang',
    title: 'Pengelolaan Utang, Cicilan & Rekapitulasi Sub Agen',
    summary:
      'Pencatatan pinjaman dan pelunasan bertahap secara transparan untuk pos harian maupun khusus, serta pemantauan biaya operasional jaringan Sub Agen.',
    icon: HandCoins,
    image: guideDebtSubagentImg,
    imageAlt: 'Ilustrasi jaringan sub agen dan kartu kendali utang/cicilan',
    targetRoute: 'utang',
    targetLabel: 'Buka Menu Utang',
    roleNote: 'Utang: Seluruh Pengguna · Sub Agen: Sesuai Izin',
    details: [
      {
        heading: 'Menu Utang & Pembayaran Cicilan',
        description:
          'Setiap pinjaman dicatat terpisah dari pendapatan usaha sehingga angka omzet tetap jujur. Karyawan dapat mengakses menu Utang dengan tampilan standar sesuai ruang lingkup akses harian yang ditentukan pimpinan.',
        steps: [
          'Catat pinjaman baru dari panel terkait pada Laporan Keuangan Harian atau Keuangan Khusus.',
          'Buka menu Utang untuk melihat daftar pinjaman yang belum lunas, terbayar sebagian, maupun sudah lunas.',
          'Gunakan fitur tambah cicilan untuk mencatat pembayaran bertahap; saldo kas akan berkurang sesuai nominal cicilan.',
        ],
      },
      {
        heading: 'Rekap Sub Agen',
        description:
          'Menu Rekap Sub Agen mengumpulkan transaksi berdasarkan wilayah atau mitra sub agen serta menyajikan diagram distribusi untuk evaluasi efisiensi distribusi.',
        steps: [
          'Pilih tahun dan bulan yang ingin dievaluasi pada halaman Rekap Sub Agen.',
          'Tambahkan nama sub agen baru apabila ada mitra wilayah yang belum terdaftar.',
          'Klik irisan diagram bulat atau baris nama sub agen untuk membuka jendela rincian lengkap yang dapat diunduh sebagai JPG HD.',
        ],
      },
    ],
    tips: [
      'Pembatalan riwayat cicilan mengembalikan sisa utang dan menghapus baris pengeluaran pembayaran terkait.',
    ],
  },
  {
    id: 'rekap-khusus',
    category: 'Rekapitulasi',
    title: 'Keuangan Khusus, Rekapitulasi Bulanan & Rekapitulasi Tahunan',
    summary:
      'Pengelolaan pos manajemen khusus, penggabungan laporan bulanan dan tahunan selama 12 bulan penuh, serta ekspor laporan dalam format gambar JPG maupun cetak.',
    icon: CalendarDays,
    image: guideReportsImg,
    imageAlt: 'Ilustrasi rekapitulasi bulanan, tahunan, grafik, dan unduhan JPG',
    targetRoute: 'monthly',
    targetLabel: 'Buka Rekap Bulanan',
    roleNote: 'Direktur, Admin & Karyawan Berizin',
    details: [
      {
        heading: 'Keuangan Khusus',
        description:
          'Digunakan untuk mencatat transaksi manajemen yang bersifat terbatas dan tidak tercampur dengan input harian umum. Seluruh data di modul ini hanya dapat dilihat oleh akun yang memiliki izin akses Keuangan Khusus.',
        steps: [
          'Buka menu Keuangan Khusus (memerlukan hak akses dari Direktur/Admin).',
          'Tambahkan kategori khusus bila diperlukan dan input transaksi pemasukan maupun pengeluaran.',
          'Pantau keterkaitannya pada ringkasan gabungan di Rekapitulasi Bulanan dan Tahunan.',
        ],
      },
      {
        heading: 'Rekapitulasi Bulanan & Tahunan',
        description:
          'Menyajikan konsolidasi laporan dari Januari hingga Desember, lengkap dengan grafik perbandingan arus kas, diagram komposisi kategori, dan fasilitas ekspor laporan JPG sesuai standar tampilan cabang.',
        steps: [
          'Pilih bulan pada Rekapitulasi Bulanan atau tinjau seluruh bulan sekaligus pada Rekapitulasi Tahunan.',
          'Klik irisan diagram bulat atau baris kategori untuk membuka jendela rincian yang otomatis tampil tepat di tengah layar beserta tombol Unduh JPG HD.',
          'Gunakan tombol Unduh JPG atau Cetak untuk mengarsipkan laporan resmi Agen Utama Kota Palu.',
        ],
      },
    ],
    tips: [
      'Gunakan tombol info atau navigasi cepat antar bulan untuk menemukan hari dengan lonjakan biaya maupun pemasukan tertinggi.',
    ],
  },
  {
    id: 'tema-pengaturan',
    category: 'Keamanan & Tampilan',
    title: 'Pengaturan Akun, Verifikasi Gmail, Jam Lokasi & Tema Cuaca Dinamis',
    summary:
      'Panduan lengkap pengelolaan profil pribadi, penggantian username dan password dengan verifikasi Gmail, preferensi kerja, serta cara kerja tema cuaca dan hari besar.',
    icon: Settings,
    image: guideSettingsImg,
    imageAlt: 'Ilustrasi menu pengaturan, keamanan, dan preferensi pengguna',
    targetRoute: 'settings',
    targetLabel: 'Buka Pengaturan',
    roleNote: 'Seluruh Pengguna',
    details: [
      {
        heading: 'Kelola Profil & Tautan Gmail',
        description:
          'Di menu Pengaturan tab Profil, pengguna dapat memperbarui nama lengkap, cabang, departemen, foto profil, serta menautkan alamat Gmail resmi untuk kebutuhan verifikasi keamanan.',
        steps: [
          'Klik tombol Pengaturan pada bagian bawah bilah sisi (sidebar).',
          'Perbarui informasi profil dan unggah foto sesuai kebutuhan lalu tekan Simpan Profil.',
          'Hubungkan akun Gmail apabila belum terhubung agar fitur verifikasi OTP maupun Google Popup aktif.',
        ],
      },
      {
        heading: 'Ganti Username & Kata Sandi',
        description:
          'Penggantian username wajib dikonfirmasi dengan kata sandi aktif. Sementara itu, penggantian kata sandi menyediakan tiga pilihan verifikasi: kata sandi lama, kode OTP ke Gmail (melalui SMTP server), atau verifikasi langsung menggunakan jendela Akun Google.',
        steps: [
          'Buka tab Akun & Keamanan pada menu Pengaturan.',
          'Pilih metode verifikasi yang diinginkan, lalu masukkan kata sandi baru minimal 6 karakter.',
          'Setelah berhasil, sesi pada perangkat lain akan dikeluarkan demi keamanan akun.',
        ],
      },
      {
        heading: 'Jam Langsung, Lokasi, Cuaca & Tema Hari Besar',
        description:
          'Pojok kanan atas bilah header selalu menampilkan jam langsung (jam:menit:detik), hari, tanggal, bulan, tahun, kota/provinsi, serta suhu dan kondisi cuaca aktual. Tampilan warna dan efek atmosfer aplikasi akan menyesuaikan cuaca dan momentum hari besar nasional/keagamaan.',
        steps: [
          'Amati widget jam dan cuaca di pojok kanan atas yang tetap terlihat meskipun halaman digulir.',
          'Perhatikan kalimat inspiratif pada spanduk atas yang berganti setiap 10 detik dan berbeda di setiap menu.',
          'Sesuaikan preferensi tema cuaca pada tab Preferensi di menu Pengaturan.',
        ],
      },
    ],
    tips: [
      'Direktur dan Admin dapat membuka pengelolaan izin akun karyawan kapan saja dari tab Info & Akses atau tombol Izin Akun & Menu.',
    ],
  },
];

const CATEGORIES = [
  'Semua',
  'Dasar & Akses',
  'Operasional Harian',
  'Corporate & Utang',
  'Rekapitulasi',
  'Keamanan & Tampilan',
] as const;

interface GuideViewProps {
  onNavigate: (route: ActiveRoute) => void;
  canAccessRoute: (route: ActiveRoute) => boolean;
}

export function GuideView({ onNavigate, canAccessRoute }: GuideViewProps) {
  const holidayTheme = getActiveHolidayTheme();
  const titleFontClass = getHolidayTitleFontClass(holidayTheme);
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTopicId, setActiveTopicId] = useState<string>(GUIDE_TOPICS[0].id);
  const [expandedDetailKey, setExpandedDetailKey] = useState<string>(`${GUIDE_TOPICS[0].id}:0`);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GUIDE_TOPICS.filter((topic) => {
      if (selectedCategory !== 'Semua' && topic.category !== selectedCategory) return false;
      if (!q) return true;
      const hay = [
        topic.title,
        topic.summary,
        topic.category,
        ...topic.details.flatMap((d) => [d.heading, d.description, ...d.steps]),
        ...topic.tips,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [selectedCategory, searchQuery]);

  const activeTopic =
    filteredTopics.find((t) => t.id === activeTopicId) ||
    filteredTopics[0] ||
    GUIDE_TOPICS[0];

  const handleSelectTopic = (topic: GuideTopic) => {
    setActiveTopicId(topic.id);
    setExpandedDetailKey(`${topic.id}:0`);
  };

  const canJumpToTarget =
    activeTopic.targetRoute &&
    (activeTopic.targetRoute === 'settings' ||
      activeTopic.targetRoute === 'guide' ||
      activeTopic.targetRoute === 'daily' ||
      activeTopic.targetRoute === 'corporate' ||
      activeTopic.targetRoute === 'utang' ||
      canAccessRoute(activeTopic.targetRoute));

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Intro Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[#002B7F]">
            <BookOpen className="w-5 h-5 shrink-0" />
            <h2 className={`text-base sm:text-lg font-extrabold tracking-tight text-slate-900 ${titleFontClass}`}>
              Panduan Resmi Penggunaan Aplikasi
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
              Tema Aktif: {holidayTheme.sidebarChip}
            </span>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Pilih modul di panel sebelah kiri atau gunakan kolom pencarian untuk menampilkan petunjuk resmi dan langkah kerja terbaru dari setiap fitur PT. TIKI IRHANA BERKAH · Agen Utama Kota Palu.
          </p>
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari fitur (mis. corporate, OTP)..."
            className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-slate-300 bg-slate-50/70 focus:bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#002B7F] border-[#002B7F] text-white shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-[#0040C0]/50 hover:text-[#0040C0]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {filteredTopics.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Info className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">Materi panduan tidak ditemukan</p>
          <p className="text-xs text-slate-500">
            Silakan coba kata kunci pencarian lain atau pilih kategori &ldquo;Semua&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Interactive Topic Selector Buttons */}
          <div className="lg:col-span-4 space-y-2">
            {filteredTopics.map((topic) => {
              const Icon = topic.icon;
              const isSelected = activeTopic.id === topic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => handleSelectTopic(topic)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-[#002B7F] border-[#002B7F] text-white shadow-md'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-[#0040C0]/50 hover:bg-blue-50/30'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected ? 'bg-white/15 text-white' : 'bg-blue-50 text-[#0040C0]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[10px] font-semibold uppercase tracking-wider ${
                        isSelected ? 'text-blue-200' : 'text-slate-500'
                      }`}
                    >
                      {topic.category}
                    </p>
                    <p className="text-xs font-bold leading-snug mt-0.5">
                      {topic.title}
                    </p>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 mt-2 ${
                      isSelected ? 'text-white' : 'text-slate-400'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Interactive Detail Panel */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            {/* Visual Banner Image */}
            <div className="relative aspect-[16/8.2] w-full bg-slate-100 border-b border-slate-200 overflow-hidden">
              <img
                src={activeTopic.image}
                alt={activeTopic.imageAlt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-900/35 to-transparent p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-blue-200 tracking-wide">
                    {activeTopic.category} · {activeTopic.roleNote}
                  </p>
                  <h3 className="text-base sm:text-lg font-extrabold text-white leading-snug mt-0.5">
                    {activeTopic.title}
                  </h3>
                </div>
                {activeTopic.targetRoute && canJumpToTarget && (
                  <button
                    type="button"
                    onClick={() => onNavigate(activeTopic.targetRoute!)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-blue-50 text-[#002B7F] text-xs font-bold shadow-sm cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span>{activeTopic.targetLabel || 'Buka Menu'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                {activeTopic.summary}
              </p>

              {/* Click-to-reveal Interactive Sections */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Klik sub-bagian berikut untuk menampilkan penjelasan rinci
                </p>
                {activeTopic.details.map((detail, idx) => {
                  const key = `${activeTopic.id}:${idx}`;
                  const isOpen = expandedDetailKey === key;
                  return (
                    <div
                      key={key}
                      className={`border rounded-xl overflow-hidden transition-colors ${
                        isOpen ? 'border-[#0040C0]/40 bg-blue-50/25' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedDetailKey(isOpen ? '' : key)}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50/80 transition-colors"
                        aria-expanded={isOpen}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-md text-[11px] font-extrabold flex items-center justify-center shrink-0 tabular-nums ${
                              isOpen
                                ? 'bg-[#0040C0] text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span className="text-xs sm:text-[13px] font-bold text-slate-900">
                            {detail.heading}
                          </span>
                        </span>
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-[#0040C0] shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-4 pt-1 border-t border-slate-200/70 space-y-3 text-xs text-slate-700">
                          <p className="leading-relaxed">{detail.description}</p>
                          <ol className="space-y-2 pl-1">
                            {detail.steps.map((step, sIdx) => (
                              <li key={sIdx} className="flex items-start gap-2.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                                <span className="leading-relaxed">{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Practical Formal Notes */}
              {activeTopic.tips.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                    <CloudSun className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Catatan Penting Operasional</span>
                  </div>
                  <ul className="space-y-1 text-xs text-amber-900/90 list-disc pl-5">
                    {activeTopic.tips.map((tip, tIdx) => (
                      <li key={tIdx} className="leading-relaxed">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Quick icon legend row (no fluff) */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> PT. TIKI IRHANA BERKAH · Agen Utama Kota Palu
                </span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Akses terlindungi otorisasi akun
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
