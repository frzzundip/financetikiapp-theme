import type { HolidayMotif, HolidayRouteKey, HolidayTheme } from './holidayTheme';

interface MotifFlavor {
  /** Short natural Indonesian event/theme name used inside sentences. */
  event: string;
  /** Core value / mood of the theme (noun phrase). */
  spirit: string;
  /** Action phrase matching the celebration / observance. */
  verb: string;
  /** Visual/cultural motif accent (noun phrase). */
  accent: string;
  /** Short warm wish / closing phrase. */
  wish: string;
}

const MOTIF_FLAVORS: Record<HolidayMotif, MotifFlavor> = {
  newyear: {
    event: 'Tahun Baru',
    spirit: 'semangat baru dan harapan segar',
    verb: 'melangkah menuju lembaran baru',
    accent: 'kilau kembang api dan resolusi positif',
    wish: 'semoga kinerja cabang semakin cemerlang sepanjang tahun',
  },
  natal: {
    event: 'Hari Raya Natal',
    spirit: 'damai, kasih, dan sukacita',
    verb: 'menebarkan kehangatan dan kedamaian',
    accent: 'cahaya bintang dan nuansa Natal yang hangat',
    wish: 'semoga kedamaian dan berkah senantiasa menyertai seluruh tim',
  },
  lebaran: {
    event: 'Idul Fitri',
    spirit: 'keikhlasan dan silaturahmi',
    verb: 'merayakan kemenangan dengan hati yang bersih',
    accent: 'hangatnya maaf dan tradisi ketupat Lebaran',
    wish: 'semoga keberkahan dan kelancaran selalu hadir untuk kita semua',
  },
  ramadhan: {
    event: 'Bulan Ramadhan',
    spirit: 'keberkahan, kesabaran, dan amanah',
    verb: 'menjalankan ibadah sembari melayani sepenuh hati',
    accent: 'tenangnya cahaya lentera Ramadhan',
    wish: 'semoga setiap ikhtiar bernilai ibadah dan membawa berkah',
  },
  hutri: {
    event: 'HUT Kemerdekaan RI',
    spirit: 'jiwa merdeka dan gotong royong',
    verb: 'mengobarkan semangat juang untuk kemajuan bersama',
    accent: 'berkibarnya Merah Putih di seluruh Nusantara',
    wish: 'semoga layanan cabang semakin tangguh dan membanggakan negeri',
  },
  imlek: {
    event: 'Tahun Baru Imlek',
    spirit: 'keberuntungan, harmoni, dan kemakmuran',
    verb: 'menyambut musim penuh harapan baik',
    accent: 'semarak lampion merah dan nuansa emas Imlek',
    wish: 'semoga kesehatan dan rezeki berlimpah menyertai setiap langkah',
  },
  nyepi: {
    event: 'Hari Raya Nyepi',
    spirit: 'hening, refleksi, dan keseimbangan',
    verb: 'menjaga ketenangan serta kejernihan pikiran',
    accent: 'damainya semesta dalam hening Catur Brata',
    wish: 'semoga harmoni dan kebijaksanaan terus menuntun kerja kita',
  },
  waisak: {
    event: 'Hari Raya Waisak',
    spirit: 'kebijaksanaan, welas asih, dan ketenangan',
    verb: 'menebar cahaya kebaikan bagi sesama',
    accent: 'indahnya lampion kedamaian Waisak',
    wish: 'semoga hati yang tenang melahirkan keputusan yang tepat',
  },
  iduladha: {
    event: 'Idul Adha',
    spirit: 'keikhlasan, kepedulian, dan pengorbanan',
    verb: 'meneladani semangat berbagi dengan tulus',
    accent: 'khidmatnya momen kurban dan kebersamaan',
    wish: 'semoga setiap kebaikan dibalas dengan kelancaran dan keberkahan',
  },
  pahlawan: {
    event: 'Hari Pahlawan',
    spirit: 'keberanian, pengabdian, dan keteladanan',
    verb: 'meneruskan perjuangan melalui karya nyata',
    accent: 'nyala api semangat kepahlawanan',
    wish: 'semoga dedikasi kita menjadi manfaat bagi banyak orang',
  },
  sumpahpemuda: {
    event: 'Sumpah Pemuda',
    spirit: 'persatuan dan energi generasi muda',
    verb: 'menyatukan langkah untuk berkarya lebih tinggi',
    accent: 'tekad Satu Nusa, Satu Bangsa, Satu Bahasa',
    wish: 'semoga kolaborasi tim makin solid dan penuh terobosan',
  },
  hariibu: {
    event: 'Hari Ibu',
    spirit: 'kasih sayang, doa, dan ketulusan',
    verb: 'menghargai dedikasi tanpa batas para ibu hebat',
    accent: 'lembutnya mawar dan hangatnya restu ibu',
    wish: 'semoga ketulusan selalu mewarnai setiap pelayanan kita',
  },
  paskah: {
    event: 'Hari Raya Paskah',
    spirit: 'harapan baru dan pembaruan semangat',
    verb: 'menyambut terang harapan dengan sukacita',
    accent: 'hangatnya fajar Paskah yang menenangkan',
    wish: 'semoga semangat pembaruan membawa kemajuan yang berarti',
  },
  islami: {
    event: 'Tahun Baru Islam',
    spirit: 'hijrah menuju kebaikan dan keistiqamahan',
    verb: 'memperbaiki niat dan meningkatkan kualitas karya',
    accent: 'teduhnya cahaya 1 Muharram',
    wish: 'semoga langkah ke depan makin berkah dan terarah',
  },
  tritura: {
    event: 'Hari Tritura',
    spirit: 'keteguhan sikap dan semangat perjuangan',
    verb: 'menjaga integritas dalam setiap tanggung jawab',
    accent: 'nilai historis dan ketegasan tekad bangsa',
    wish: 'semoga cabang tetap kokoh dan penuh komitmen melayani',
  },
  darmasamudra: {
    event: 'Hari Darma Samudra',
    spirit: 'ketangguhan bahari dan jiwa pantang menyerah',
    verb: 'mengarungi tantangan dengan penuh keberanian',
    accent: 'gagahnya samudra biru Nusantara',
    wish: 'semoga setiap pengiriman dan rencana melaju mulus tanpa hambatan',
  },
  gizi: {
    event: 'Hari Gizi Nasional',
    spirit: 'energi sehat dan keseimbangan hidup',
    verb: 'menjaga stamina tim agar layanan tetap prima',
    accent: 'kesegaran gaya hidup aktif dan sehat',
    wish: 'semoga tim selalu bugar dan produktif setiap hari',
  },
  pers: {
    event: 'Hari Pers Nasional',
    spirit: 'transparansi, fakta, dan akurasi',
    verb: 'menyajikan informasi yang jujur dan terpercaya',
    accent: 'ketajaman catatan dan semangat literasi',
    wish: 'semoga setiap laporan selalu jernih dan dapat diandalkan',
  },
  valentine: {
    event: 'Hari Kasih Sayang',
    spirit: 'ketulusan, perhatian, dan kehangatan',
    verb: 'menghadirkan layanan penuh kepedulian bagi pelanggan',
    accent: 'sentuhan hangat dan rasa saling menghargai',
    wish: 'semoga hubungan baik dengan tim dan mitra makin erat',
  },
  pekerja: {
    event: 'Hari Pekerja Nasional',
    spirit: 'profesionalisme, kerja keras, dan kolaborasi',
    verb: 'mengapresiasi kontribusi setiap insan kerja',
    accent: 'kompaknya beragam profesi dalam satu tujuan',
    wish: 'semoga dedikasi tim berbuah hasil terbaik',
  },
  kartini: {
    event: 'Hari Kartini',
    spirit: 'emansipasi, kecerdasan, dan ketangguhan',
    verb: 'menyalakan inspirasi melalui kerja yang gemilang',
    accent: 'anggunnya motif batik dan melati nusantara',
    wish: 'semoga cahaya inspirasi terus mendorong prestasi cabang',
  },
  buruh: {
    event: 'Hari Buruh',
    spirit: 'solidaritas, ketekunan, dan martabat kerja',
    verb: 'menguatkan kebersamaan seluruh tim operasional',
    accent: 'semangat bahu-membahu tanpa kenal lelah',
    wish: 'semoga kerja keras bersama selalu membawa kesejahteraan',
  },
  buku: {
    event: 'Hari Buku Nasional',
    spirit: 'wawasan luas dan budaya belajar',
    verb: 'merawat kerapian catatan serta terus meningkatkan ilmu',
    accent: 'hangatnya lembaran buku dan catatan yang tertata',
    wish: 'semoga setiap evaluasi melahirkan langkah yang lebih cerdas',
  },
  kebangkitan: {
    event: 'Hari Kebangkitan Nasional',
    spirit: 'optimisme dan semangat bangkit bersama',
    verb: 'membangun kemajuan dengan disiplin dan inovasi',
    accent: 'fajar kebangkitan di seluruh penjuru negeri',
    wish: 'semoga pertumbuhan usaha cabang melesat lebih tinggi',
  },
  lansia: {
    event: 'Hari Lanjut Usia',
    spirit: 'penghormatan, kesabaran, dan kepedulian',
    verb: 'melayani dengan penuh rasa hormat dan keramahan',
    accent: 'teduhnya teladan dari generasi terdahulu',
    wish: 'semoga kebijaksanaan selalu menyertai keputusan cabang',
  },
  pancasila: {
    event: 'Hari Lahir Pancasila',
    spirit: 'persatuan, keadilan, dan amanah',
    verb: 'menegakkan nilai jujur dan adil dalam bekerja',
    accent: 'kokohnya pilar kebhinekaan Indonesia',
    wish: 'semoga keberagaman tim menjadi kekuatan utama cabang',
  },
  pasarmodal: {
    event: 'Hari Pasar Modal',
    spirit: 'disiplin finansial dan visi jangka panjang',
    verb: 'mengelola aset dan arus kas secara terukur',
    accent: 'grafik pertumbuhan yang sehat dan stabil',
    wish: 'semoga performa keuangan cabang terus bertumbuh positif',
  },
  bidan: {
    event: 'Hari Bidan Nasional',
    spirit: 'ketelitian, kesigapan, dan kepedulian tulus',
    verb: 'mengawal setiap proses dengan hati-hati dan cermat',
    accent: 'lembutnya pengabdian untuk keselamatan sesama',
    wish: 'semoga ketelitian dan kepedulian menjadi ciri khas layanan kita',
  },
  keluarga: {
    event: 'Hari Keluarga Nasional',
    spirit: 'kebersamaan, dukungan, dan kehangatan',
    verb: 'membangun lingkungan kerja yang kompak layaknya keluarga',
    accent: 'hangatnya rasa saling menjaga antar sesama',
    wish: 'semoga kebahagiaan keluarga menyemangati karya setiap hari',
  },
  kejaksaan: {
    event: 'Hari Bhakti Adhyaksa',
    spirit: 'integritas, kejujuran, dan ketertiban',
    verb: 'menjaga kepatuhan dan akurasi pada setiap catatan',
    accent: 'ketegasan nilai kebenaran dan keadilan',
    wish: 'semoga pembukuan cabang senantiasa tertib dan akuntabel',
  },
  veteran: {
    event: 'Hari Veteran Nasional',
    spirit: 'penghargaan, ketabahan, dan pengabdian',
    verb: 'meneladani keteguhan hati dalam menjalankan tugas',
    accent: 'jejak luhur jasa para pejuang bangsa',
    wish: 'semoga semangat pantang menyerah terus hidup dalam tim kita',
  },
  pramuka: {
    event: 'Hari Pramuka',
    spirit: 'kemandirian, sigap, dan siap sedia',
    verb: 'bergerak cepat dan disiplin menghadapi setiap situasi',
    accent: 'jiwa kepanduan yang tangkas dan bersahaja',
    wish: 'semoga tim selalu tanggap dan dapat diandalkan kapan saja',
  },
  pmi: {
    event: 'Hari Palang Merah',
    spirit: 'kemanusiaan, empati, dan saling membantu',
    verb: 'mengutamakan ketulusan dalam melayani sesama',
    accent: 'semangat solidaritas tanpa memandang jarak',
    wish: 'semoga setiap kebaikan cabang membawa manfaat luas',
  },
  tani: {
    event: 'Hari Tani Nasional',
    spirit: 'ketekunan, syukur, dan hasil kerja nyata',
    verb: 'merawat usaha dari benih harian hingga panen terbaik',
    accent: 'suburnya kerja keras yang dilakukan konsisten',
    wish: 'semoga usaha cabang membuahkan hasil yang melimpah',
  },
  kesaktian: {
    event: 'Hari Kesaktian Pancasila',
    spirit: 'persatuan yang kokoh dan kewaspadaan',
    verb: 'menjaga kekompakan serta ketertiban bersama',
    accent: 'keteguhan fondasi bangsa yang tak tergoyahkan',
    wish: 'semoga pondasi usaha cabang makin kuat dan berkelanjutan',
  },
  batik: {
    event: 'Hari Batik Nasional',
    spirit: 'kebanggaan budaya, detail, dan ketekunan',
    verb: 'merangkai setiap detail dengan rapi dan penuh seni',
    accent: 'indah dan presisinya corak batik warisan negeri',
    wish: 'semoga kualitas kerja kita seindah detail karya nusantara',
  },
  tni: {
    event: 'HUT TNI',
    spirit: 'disiplin baja, sigap, dan loyalitas',
    verb: 'menjalankan tugas operasional secara tangguh dan tepat',
    accent: 'gagahnya pengabdian menjaga Nusantara',
    wish: 'semoga koordinasi tim tetap solid dan penuh kedisiplinan',
  },
  dokter: {
    event: 'Hari Dokter Nasional',
    spirit: 'ketepatan diagnosa, kepedulian, dan kesehatan',
    verb: 'menjaga kondisi finansial cabang tetap sehat dan prima',
    accent: 'presisi detak dan perhatian penuh tanggung jawab',
    wish: 'semoga seluruh tim selalu sehat dan arus kas tetap bugar',
  },
  guru: {
    event: 'Hari Guru Nasional',
    spirit: 'keteladanan, kesabaran, dan ilmu yang bermanfaat',
    verb: 'terus belajar dan berbagi praktik kerja terbaik',
    accent: 'lentera ilmu yang menerangi setiap langkah',
    wish: 'semoga setiap pelajaran hari ini menumbuhkan keunggulan esok',
  },
  maulid: {
    event: 'Maulid Nabi',
    spirit: 'akhlak mulia, jujur, dan amanah',
    verb: 'meneladani sifat jujur dan dapat dipercaya dalam bekerja',
    accent: 'teduhnya cahaya keteladanan penuh rahmat',
    wish: 'semoga keberkahan dan kejujuran selalu memayungi cabang',
  },
  isramikraj: {
    event: 'Isra Miraj',
    spirit: 'keimanan, kedisiplinan, dan refleksi diri',
    verb: 'menegakkan amanah dengan hati yang bersih dan tenang',
    accent: 'agung dan damainya perjalanan spiritual malam mulia',
    wish: 'semoga ketenangan batin mengiringi setiap keputusan kita',
  },
  jumatagung: {
    event: 'Jumat Agung',
    spirit: 'ketulusan, kerendahan hati, dan pengorbanan',
    verb: 'merenung dengan tenang serta bekerja dengan penuh hormat',
    accent: 'teduh dan khidmatnya momen perenungan',
    wish: 'semoga kedamaian dan ketulusan senantiasa menyertai',
  },
  kenaikan: {
    event: 'Kenaikan Isa Almasih',
    spirit: 'harapan luhur dan keteguhan langkah',
    verb: 'melangkah naik dengan penuh keyakinan dan ketulusan',
    accent: 'cerahnya langit penuh pengharapan baik',
    wish: 'semoga cita-cita besar cabang tercapai satu per satu',
  },
  hut_tiki: {
    event: 'HUT TIKI',
    spirit: 'kebanggaan layanan, kecepatan, dan kepercayaan',
    verb: 'terus mengantarkan paket dan kebahagiaan tanpa henti',
    accent: 'semangat biru merah TIKI di seluruh penjuru negeri',
    wish: 'semoga PT. TIKI IRHANA BERKAH terus jaya dan dipercaya pelanggan',
  },
  jan_newstart: {
    event: 'Awal Tahun',
    spirit: 'semangat segar dan fokus baru',
    verb: 'memulai ritme kerja yang tertata rapi sejak hari pertama',
    accent: 'cerahnya pagi awal tahun yang penuh peluang',
    wish: 'semoga target cabang tahun ini terbuka lebar dan tercapai',
  },
  feb_connect: {
    event: 'Bulan Koneksi Nusantara',
    spirit: 'keterhubungan, hangatnya layanan, dan kepercayaan',
    verb: 'menghubungkan cerita pelanggan dari Palu ke seluruh negeri',
    accent: 'hangatnya jembatan komunikasi antar kota',
    wish: 'semoga setiap kiriman dan catatan tiba tepat waktu',
  },
  mar_nusantara: {
    event: 'Harmoni Nusantara',
    spirit: 'keseimbangan dan jangkauan luas',
    verb: 'melayani darat, laut, dan udara dengan rapi dan konsisten',
    accent: 'indahnya gugusan kepulauan Indonesia',
    wish: 'semoga operasional cabang makin lancar dan selaras',
  },
  apr_pelosok: {
    event: 'Langkah ke Pelosok',
    spirit: 'ketekunan dan kepedulian tanpa batas jarak',
    verb: 'menjangkau kota besar hingga sudut daerah terpencil',
    accent: 'luasnya jejak layanan di seluruh pelosok negeri',
    wish: 'semoga semangat melayani tak pernah surut oleh jarak',
  },
  may_express: {
    event: 'Ritme Ekspres',
    spirit: 'ketepatan waktu dan ketelitian',
    verb: 'menjaga kecepatan kerja tanpa mengorbankan akurasi',
    accent: 'gesitnya arus kiriman yang terkoordinasi rapi',
    wish: 'semoga setiap tugas harian tuntas cepat dan bebas selisih',
  },
  jun_midyear: {
    event: 'Evaluasi Tengah Tahun',
    spirit: 'refleksi cerdas dan langkah terukur',
    verb: 'menata ulang strategi agar paruh kedua makin gemilang',
    accent: 'seimbangnya catatan antara target dan realisasi',
    wish: 'semoga capaian semester berikutnya melampaui harapan',
  },
  jul_maritime: {
    event: 'Jalur Bahari',
    spirit: 'ketangguhan dan konsistensi',
    verb: 'menyeberangkan amanah pelanggan dengan penuh tanggung jawab',
    accent: 'birunya selat dan rute kepulauan Indonesia',
    wish: 'semoga arus kas dan layanan cabang terus mengalir stabil',
  },
  aug_archipelago: {
    event: 'Semangat Kepulauan',
    spirit: 'kebanggaan bangsa dan persatuan',
    verb: 'menjadi penghubung ekonomi antar kota dan daerah',
    accent: 'meriahnya semangat Merah Putih bulan Agustus',
    wish: 'semoga prestasi cabang semakin bersinar di tingkat daerah',
  },
  sep_harvest: {
    event: 'Bulan Apresiasi & Hasil',
    spirit: 'amanah, ketulusan, dan buah kerja keras',
    verb: 'merawat kepercayaan pelanggan lewat catatan yang jujur',
    accent: 'hangatnya rasa syukur atas pencapaian bersama',
    wish: 'semoga setiap ikhtiar tim memanen keberhasilan terbaik',
  },
  oct_global: {
    event: 'Koneksi Lintas Negeri',
    spirit: 'kolaborasi modern dan wawasan luas',
    verb: 'melangkah dari Kota Palu menuju jaringan yang lebih luas',
    accent: 'dinamisnya rute regional hingga mancanegara',
    wish: 'semoga kualitas layanan cabang selalu berstandar tinggi',
  },
  nov_mountain: {
    event: 'Tangguh & Konsisten',
    spirit: 'keteguhan, kesabaran, dan fokus',
    verb: 'menuntaskan setiap laporan meski menghadapi tantangan',
    accent: 'kokohnya semangat mendaki puncak target cabang',
    wish: 'semoga ketangguhan tim selalu berbuah hasil memuaskan',
  },
  dec_yearend: {
    event: 'Tutup Tahun Penuh Syukur',
    spirit: 'ketelitian, syukur, dan kesiapan baru',
    verb: 'merapikan pembukuan setahun dengan penuh kebanggaan',
    accent: 'hangatnya penutup tahun menuju lembaran baru',
    wish: 'semoga akhir tahun ditutup manis dan siap melompat lebih tinggi',
  },
};

const FALLBACK_FLAVOR: MotifFlavor = MOTIF_FLAVORS.jan_newstart;

function cleanEventName(theme: HolidayTheme): string {
  // Prefer the readable theme event label; keep years when it's explicitly a new-year title
  const raw = theme.title.replace(/^Menyambut\s+/i, '').trim();
  const base = MOTIF_FLAVORS[theme.motif]?.event;
  if (raw && raw.length <= 36 && !raw.includes('—')) {
    return raw;
  }
  return base || FALLBACK_FLAVOR.event;
}

/**
 * Generates 15 DISTINCT, natural Indonesian sentences tailored to BOTH:
 *  - the exact menu (`route`)
 *  - the active holiday / theme (`theme`)
 * Index 0 always starts with the theme's signature copy subtitle for that route
 * so the loop opens smoothly and cycles endlessly every 10 seconds.
 */
export function buildRouteQuotePool(
  theme: HolidayTheme,
  route: HolidayRouteKey
): string[] {
  const f = MOTIF_FLAVORS[theme.motif] ?? FALLBACK_FLAVOR;
  const ev = cleanEventName(theme);
  const opening = theme.routeCopy[route]?.subtitle || theme.subtitle;

  let generated: string[];

  switch (route) {
    case 'dashboard':
      generated = [
        opening,
        `Di momen ${ev}, pantau ringkasan keuangan cabang utama dengan ${f.spirit}.`,
        `Dasbor hari ini merangkum seluruh denyut usaha PT. TIKI IRHANA BERKAH — ${f.wish}.`,
        `Jadikan ${f.accent} sebagai pengingat untuk selalu menjaga saldo kas tetap sehat.`,
        `Satu layar dasbor jernih membantu kita ${f.verb} dengan langkah yang terukur.`,
        `Dalam suasana ${ev}, setiap angka pemasukan dan pengeluaran terpantau rapi secara langsung.`,
        `Awali hari dengan meninjau performa cabang agar keputusan selalu berpijak pada data.`,
        `Selaras dengan nilai ${f.spirit}, mari kawal keseimbangan tunai dan non-tunai hari ini.`,
        `Dari catatan harian hingga piutang corporate, semuanya tersaji utuh dalam semarak ${ev}.`,
        `Semakin rapi pantauan dasbor, semakin mantap arah pertumbuhan PT. TIKI IRHANA BERKAH.`,
        `Bawa energi ${ev} ke setiap evaluasi singkat pagi ini — kecil tapi berdampak besar.`,
        `Di bawah naungan ${f.accent}, transparansi data menjaga kepercayaan seluruh tim cabang.`,
        `Pastikan setiap pos utama terlihat jelas agar ritme kerja tetap tenang sepanjang hari.`,
        `Momen ${ev} mengingatkan kita bahwa kerja kompak melahirkan kinerja finansial terbaik.`,
        `Terus pantau grafik dan ringkasan usaha dengan optimisme — ${f.wish}.`,
      ];
      break;

    case 'daily':
      generated = [
        opening,
        `Sambut ${ev} dengan laporan harian yang tertib, akurat, dan tepat waktu.`,
        `Setiap nominal yang dicatat hari ini adalah wujud ${f.spirit} dalam bertugas.`,
        `Di tengah nuansa ${f.accent}, pastikan tunai, transfer, dan QRIS tercatat tanpa selisih.`,
        `Rapikan bukti transaksi sebelum tutup buku harian — ${f.wish}.`,
        `Mengisi catatan harian dengan teliti membantu kita ${f.verb} tanpa beban tunggakan.`,
        `Momen ${ev} jadi saat tepat untuk memperkuat disiplin verifikasi di setiap baris transaksi.`,
        `Cermat mencatat pemasukan dan pengeluaran adalah fondasi kepercayaan cabang utama.`,
        `Tetap fokus melayani pelanggan sembari menjaga buku harian tetap bersih di suasana ${ev}.`,
        `Satu catatan rapi hari ini memudahkan rekapitulasi bulanan dan tahunan di kemudian hari.`,
        `Tuliskan keterangan singkat yang jelas agar seluruh tim memahami alur kas di momen ${ev}.`,
        `Jadikan ${f.spirit} sebagai budaya kerja saat menutup saldo fisik dan non-tunai.`,
        `Di balik layar ${f.accent}, ketepatan input harian menjaga kesehatan keuangan cabang.`,
        `Selesaikan setiap pencatatan di hari yang sama agar esok dimulai lebih ringan.`,
        `Terima kasih atas ketelitian Anda hari ini — di momen ${ev}, ${f.wish}.`,
      ];
      break;

    case 'utang':
      generated = [
        opening,
        `Dalam semangat ${ev}, kelola setiap pinjaman dan cicilan dengan jujur serta tertib.`,
        `Catatan utang yang jelas adalah cerminan ${f.spirit} demi menjaga arus kas cabang.`,
        `Di momen ${f.accent}, pantau jatuh tempo dan sisa pinjaman agar tidak ada yang terlewat.`,
        `Setiap cicilan yang dilunasi tepat waktu membantu kita ${f.verb} lebih tenang.`,
        `Transparansi saldo utang harian menjaga hubungan baik dan kepercayaan semua pihak.`,
        `Selaras dengan ${ev}, prioritaskan pelunasan terencana agar beban kas makin ringan.`,
        `Catat setiap pembayaran bertahap secara rapi supaya riwayat selalu mudah ditelusuri.`,
        `Disiplin memisahkan uang pinjaman dari omzet adalah kunci kesehatan keuangan cabang.`,
        `Nuansa ${ev} mengajak kita bijak mengambil keputusan dan amanah melunasinya.`,
        `Pantau terus perkembangan sisa utang berjalan — langkah kecil konsisten pasti lunas.`,
        `Dengan ${f.spirit}, setiap kewajiban terkelola dengan terhormat dan tanpa rasa cemas.`,
        `Pastikan setiap nominal cicilan langsung memotong saldo berjalan secara akurat.`,
        `Jadikan ${f.accent} sebagai penyemangat untuk menjaga neraca cabang tetap stabil.`,
        `Ketertiban mengelola utang hari ini membuka ruang lega bagi masa depan — ${f.wish}.`,
      ];
      break;

    case 'corporate':
      generated = [
        opening,
        `Rayakan ${ev} dengan layanan pengiriman corporate yang sigap, rapi, dan terpercaya.`,
        `Setiap invoice dan surat tagihan tepat waktu mencerminkan ${f.spirit} cabang kita.`,
        `Di suasana ${f.accent}, jaga akurasi berat, resi, dan tarif untuk seluruh mitra perusahaan.`,
        `Kolaborasi solid bersama klien corporate membantu kita ${f.verb} lebih jauh.`,
        `Pastikan status lunas dan piutang perusahaan terpantau jelas di momen ${ev}.`,
        `Kepercayaan mitra lahir dari catatan pengiriman yang transparan dan komunikasi yang hangat.`,
        `Selaras dengan nilai ${ev}, siapkan dokumen penagihan bulanan dengan teliti dan elegan.`,
        `Setiap paket corporate membawa nama baik PT. TIKI IRHANA BERKAH ke seluruh tujuan.`,
        `Pelunasan invoice yang lancar langsung menguatkan pemasukan bulanan dan tahunan cabang.`,
        `Di bawah semarak ${f.accent}, pererat relasi dengan perusahaan mitra melalui respons cepat.`,
        `Periksa kembali nomor faktur dan rincian kiriman agar penagihan berjalan tanpa kendala.`,
        `Bawa ${f.spirit} dalam melayani kebutuhan pengiriman instansi maupun swasta.`,
        `Mitra yang puas adalah aset jangka panjang yang terus tumbuh bersama cabang kita.`,
        `Terus rawat standar terbaik untuk seluruh klien corporate di momen ${ev} — ${f.wish}.`,
      ];
      break;

    case 'cod':
      generated = [
        opening,
        `Jaga kelancaran arus kas COD di momen ${ev} — catat setiap paket hingga dibayar lunas di tujuan.`,
        `Setiap resi COD yang terkirim tepat waktu membawa kepercayaan pelanggan dan ${f.spirit} cabang kita.`,
        `Pantau terus paket dalam perjalanan agar tagihan COD segera masuk ke kas cabang.`,
        `Ketelitian pencatatan penerima, resi, dan nominal COD memastikan cashflow tetap sehat.`,
        `Di suasana ${f.accent}, terus tingkatkan layanan antar-bayar TIKI untuk pelanggan setia.`,
        `Setiap pelunasan COD yang masuk langsung memperkuat pemasukan bulanan dan tahunan cabang.`,
        `Bersama kita ${f.verb} melalui pelayanan COD yang cepat, ramah, dan transparan — ${f.wish}.`,
      ];
      break;

    case 'sub_agen':
      generated = [
        opening,
        `Dalam suasana ${ev}, perkuat koordinasi dengan seluruh sub agen dari kota hingga pelosok.`,
        `Pencatatan biaya sub agen yang rapi adalah wujud ${f.spirit} bagi jaringan kita.`,
        `Di momen ${f.accent}, pastikan setiap pengiriman antar daerah terdata dengan jelas.`,
        `Sinergi erat bersama seluruh sub agen memudahkan kita ${f.verb} menjangkau pelanggan.`,
        `Evaluasi pengeluaran tiap rute sub agen secara berkala agar operasional tetap efisien.`,
        `Dari Donggala hingga wilayah terjauh, semangat ${ev} menyatukan langkah kita semua.`,
        `Kenali rute sub agen paling aktif untuk merencanakan dukungan operasional yang tepat.`,
        `Selaras dengan ${f.spirit}, jaga komunikasi hangat agar arus paket selalu lancar.`,
        `Data sub agen yang terpusat membantu cabang memetakan beban biaya bulanan.`,
        `Di bawah nuansa ${f.accent}, apresiasi kontribusi setiap mitra sub agen di lapangan.`,
        `Transparansi rincian transaksi memperkuat rasa saling percaya antar cabang dan agen.`,
        `Pantau terus distribusi paket dan biaya sub agen agar tidak ada pos yang terlewat.`,
        `Semangat ${ev} membuktikan bahwa jarak bukan penghalang bagi layanan yang kompak.`,
        `Bersama jaringan sub agen yang kuat, ${f.wish}.`,
      ];
      break;

    case 'khusus':
      generated = [
        opening,
        `Di momen ${ev}, kawal pos keuangan khusus dengan ketelitian ekstra dan amanah penuh.`,
        `Pengelolaan anggaran khusus yang terukur mencerminkan ${f.spirit} pimpinan cabang.`,
        `Dalam nuansa ${f.accent}, pastikan setiap alokasi besar tercatat rapi dan terlindungi.`,
        `Kejelasan pos khusus membantu manajemen ${f.verb} secara tenang dan terarah.`,
        `Pisahkan catatan operasional harian dan pos khusus demi akurasi evaluasi pimpinan.`,
        `Selaras dengan semangat ${ev}, jaga kerahasiaan serta integritas setiap transaksi penting.`,
        `Arsip catatan khusus yang tertata rapi memudahkan peninjauan strategis kapan saja.`,
        `Bawa ${f.spirit} saat menimbang prioritas belanja dan cadangan dana cabang.`,
        `Setiap keputusan bijak pada pos khusus memperkuat ketahanan jangka panjang usaha.`,
        `Di bawah teduhnya ${f.accent}, kehati-hatian dan kejujuran tetap menjadi kompas utama.`,
        `Pastikan seluruh pos pengeluaran khusus selaras dengan rencana kerja periode berjalan.`,
        `Pengawasan yang rapi di momen ${ev} melahirkan rasa aman bagi seluruh pemangku kepentingan.`,
        `Jadikan catatan keuangan khusus sebagai fondasi keputusan besar cabang utama.`,
        `Semoga pengelolaan yang amanah ini terus membawa berkah — ${f.wish}.`,
      ];
      break;

    case 'monthly':
      generated = [
        opening,
        `Di momen ${ev}, susun rekapitulasi bulanan yang jernih dari catatan harian terbaik kita.`,
        `Tren bulanan yang terbaca rapi adalah buah dari ${f.spirit} sepanjang hari kerja.`,
        `Dalam semarak ${f.accent}, bandingkan capaian pemasukan dan pengeluaran bulan ini.`,
        `Evaluasi akhir bulan membantu tim ${f.verb} dengan strategi yang lebih tajam.`,
        `Lihat kategori pengeluaran terbesar di momen ${ev} agar efisiensi makin optimal.`,
        `Setiap hari disiplin menyumbang satu warna indah pada grafik rekapitulasi bulanan.`,
        `Pastikan pelunasan corporate bulan ini ikut mempercantik performa kas usaha.`,
        `Selaras dengan ${f.spirit}, rayakan setiap peningkatan kecil sebagai bekal bulan depan.`,
        `Peta performa bulanan memudahkan pimpinan membaca peluang sekaligus menjaga risiko.`,
        `Di bawah naungan ${f.accent}, rapikan seluruh arsip bulan berjalan sebelum tutup periode.`,
        `Refleksi singkat di menu bulanan menjaga ritme cabang tetap sehat dan konsisten.`,
        `Kenali hari tersibuk dan pola biaya agar kesiapan operasional bulan depan makin matang.`,
        `Catatan yang utuh dan bebas selisih membuat laporan bulanan siap dibagikan kapan saja.`,
        `Tutup bulan di suasana ${ev} dengan penuh syukur — ${f.wish}.`,
      ];
      break;

    case 'annual':
      generated = [
        opening,
        `Rayakan ${ev} dengan menengok jejak pertumbuhan setahun PT. TIKI IRHANA BERKAH.`,
        `Rekapitulasi tahunan merangkum buah ${f.spirit} dari Januari hingga Desember.`,
        `Dalam indahnya ${f.accent}, setiap bulan menyimpan pelajaran berharga untuk melangkah maju.`,
        `Evaluasi 12 bulan penuh membantu kita ${f.verb} menuju target tahun berikutnya.`,
        `Bandingkan pemasukan dan pengeluaran antar bulan untuk melihat kekuatan utama cabang.`,
        `Di momen ${ev}, bersyukur atas setiap pencapaian sekaligus menyiapkan lompatan baru.`,
        `Kinerja tahunan yang kokoh lahir dari kebiasaan disiplin kecil yang dijaga tiap hari.`,
        `Selaras dengan ${f.spirit}, jadikan tren setahun ini peta jalan menuju cabang unggulan.`,
        `Arsip tahunan yang tertata rapi menjaga rekam jejak profesionalitas perusahaan.`,
        `Di bawah semarak ${f.accent}, apresiasi kerja keras seluruh tim sepanjang tahun.`,
        `Kenali puncak performa dan musim sibuk agar rencana strategis tahun depan lebih akurat.`,
        `Transparansi laporan 12 bulan memperkuat kepercayaan manajemen dan seluruh mitra.`,
        `Setiap angka kumulatif adalah bukti nyata konsistensi PT. TIKI IRHANA BERKAH.`,
        `Dengan semangat ${ev}, terus melangkah lebih tinggi — ${f.wish}.`,
      ];
      break;

    case 'settings':
      generated = [
        opening,
        `Jaga keamanan akun Anda di momen ${ev} dengan password kuat dan Gmail terverifikasi.`,
        `Profil rapi dan data cabang yang jelas mencerminkan ${f.spirit} seluruh tim.`,
        `Dalam suasana ${f.accent}, luangkan sejenak memeriksa preferensi tampilan dan metode default.`,
        `Perbarui foto profil dan informasi akun agar kolaborasi antar tim makin ${f.verb}.`,
        `Keamanan data cabang dimulai dari akun pribadi yang terkelola tertib setiap hari.`,
        `Sesi akan keluar setelah 6 jam tidak aktif untuk melindungi laporan keuangan cabang.`,
        `Hubungkan akun Gmail Anda agar pemulihan password berlangsung aman dan cepat.`,
        `Pengaturan yang selaras membantu ritme pencatatan PT. TIKI IRHANA BERKAH tetap nyaman.`,
        `Gunakan menu Izin Akun & Menu secara bijak agar hak akses setiap peran tetap tepat sasaran.`,
        `Di bawah semarak ${ev}, pastikan informasi kontak dan jabatan Anda selalu mutakhir.`,
        `Kontrol penuh atas akun dan preferensi menjaga ketenangan saat mengelola data penting.`,
        `Pengingat lembut: jangan pernah membagikan kata sandi kepada siapa pun di luar otorisasi.`,
        `Sesuaikan preferensi sinkronisasi catatan dan tema cuaca sesuai kebutuhan kerja harian.`,
        `Dengan akun yang aman dan tertata, rayakan ${ev} tanpa khawatir — ${f.wish}.`,
      ];
      break;

    case 'guide':
      generated = [
        opening,
        `Pelajari setiap modul aplikasi di momen ${ev} dengan panduan formal dan interaktif.`,
        `Pemahaman menyeluruh atas fitur memperkuat ${f.spirit} dalam pekerjaan operasional.`,
        `Klik setiap kartu panduan untuk membuka langkah kerja rinci sesuai kebutuhan Anda.`,
        `Panduan ini disusun sistematis agar seluruh tim mampu ${f.verb} dengan standar yang sama.`,
        `Mulai dari masuk akun hingga rekap tahunan, seluruh alur dijelaskan secara jelas dan terukur.`,
        `Gunakan kolom pencarian di atas untuk menemukan penjelasan fitur tertentu dalam sekejap.`,
        `Pelajari alur sinkronisasi Pengiriman Corporate ke Catatan Harian.`,
        `Pahami tata cara verifikasi Gmail untuk penggantian kata sandi dan pemulihan akses.`,
        `Panduan resmi ini selalu siap menjadi rujukan bagi pegawai baru maupun manajemen cabang.`,
        `Di bawah naungan ${f.accent}, ketepatan prosedur menghasilkan laporan yang bebas selisih.`,
        `Manfaatkan tombol navigasi cepat pada setiap bagian untuk langsung mempraktikkan fitur.`,
        `Dokumentasi yang lengkap membantu menjaga konsistensi kualitas administrasi PT. TIKI IRHANA BERKAH.`,
        `Setiap detail kecil dari input harian hingga ekspor JPG dirangkum rapi di sini.`,
        `Selamat mempelajari seluruh fitur dalam semarak ${ev} — ${f.wish}.`,
      ];
      break;

    case 'trash':
      generated = [
        opening,
        `Seluruh data yang dihapus tersimpan aman di sini agar tetap dapat ditinjau di momen ${ev}.`,
        `Ketelitian audit penghapusan mencerminkan ${f.spirit} dalam menjaga integritas laporan cabang.`,
        `Periksa nama akun, tanggal, dan jam penghapusan sebelum memulihkan transaksi.`,
        `Fitur pemulihan membantu tim ${f.verb} tanpa khawatir kehilangan catatan penting.`,
        `Setiap data yang dipulihkan akan langsung kembali ke menu asalnya disertai jejak pemulihan.`,
        `Di suasana ${f.accent}, jaga transparansi arsip agar seluruh tim bekerja dengan tenang.`,
        `Gunakan filter menu asal untuk menemukan catatan yang pernah terhapus dengan cepat.`,
        `Penghapusan permanen hanya disarankan bagi data yang benar-benar tidak diperlukan.`,
        `Rekam jejak yang jelas melindungi akurasi Laporan Harian, Corporate, dan Utang cabang.`,
        `Selaras dengan semangat ${ev}, pastikan setiap koreksi dilakukan dengan penuh tanggung jawab.`,
        `Gunakan kolom pencarian di atas untuk menelusuri riwayat berdasarkan nominal atau nomor resi.`,
        `Arsip tempat sampah yang rapi mendukung audit internal PT. TIKI IRHANA BERKAH.`,
        `Pastikan hanya akun berwenang yang mengelola penghapusan permanen pada sistem ini.`,
        `Dengan pengendalian data yang tertib, ${f.wish}.`,
      ];
      break;
  }

  // Guarantee exact count of 15 unique sentences even if `opening` matches a later line
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const s of generated) {
    const clean = s.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
    }
  }
  const extraFallbacks = [
    `Semangat ${ev} mengiringi setiap langkah kerja rapi PT. TIKI IRHANA BERKAH.`,
    `Terus jaga ketelitian dan kekompakan tim dalam nuansa ${f.accent}.`,
    `Semoga nilai ${f.spirit} membawa kemudahan dan kelancaran di menu ini.`,
  ];
  for (const extra of extraFallbacks) {
    if (unique.length >= 15) break;
    if (!seen.has(extra)) {
      seen.add(extra);
      unique.push(extra);
    }
  }
  return unique.slice(0, 15);
}
