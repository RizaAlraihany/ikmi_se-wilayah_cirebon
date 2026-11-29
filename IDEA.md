# PRD FINAL — IKMI CIREBON DIGITAL PLATFORM

**Versi 6.0 | Status: baseline produk untuk implementasi | Cakupan: penyelesaian aplikasi existing (±50%)**

Dokumen ini menggantikan PRD v5.1 untuk keputusan produk. **Keputusan produk di bawah bersifat final untuk scope ini; rincian nama tabel, framework, penyedia storage, dan kondisi data existing harus dipetakan lewat audit, bukan ditebak.** Bila implementasi existing berbeda, buat compatibility mapping atau catat perubahan yang dibutuhkan; jangan mengubah perilaku produk secara diam-diam. UI publik yang sudah layak dipertahankan. Tidak ada full rewrite atau penghapusan modul lama sebelum audit.

---

## 1. Problem statement

IKMI Cirebon membutuhkan situs resmi yang dapat dikelola dan dipercaya. Implementasi sudah berjalan sekitar 50%, tetapi halaman yang tersedia belum membuktikan konten dapat dibuat, disimpan, diedit, lalu tampil benar di publik. Alur tulisan langsung/DOCX, hak akses dashboard, judul artikel ganda, dan sinkronisasi data publik merupakan risiko utama yang telah diidentifikasi PRD sebelumnya; tingkat kerusakannya harus dikonfirmasi dalam audit kode.

| Pihak dirugikan | Masalah nyata yang ingin dihilangkan | Dampak |
| --- | --- | --- |
| Pengunjung dan calon anggota | Agenda, struktur, publikasi, dan informasi pendaftaran berpotensi tidak mutakhir atau tidak konsisten. | Sulit memperoleh informasi resmi dan memastikan pendaftaran diterima. |
| Mahasiswa penulis | Format dan gambar DOCX berpotensi hilang; judul terduplikasi; kiriman tidak jelas masuk ke review. | Tulisan perlu diperbaiki manual dan dapat gagal terbit. |
| Admin Komdigi | Kiriman, editor, artikel, dan banner belum terbukti terhubung sebagai satu proses kerja. | Konten lambat diterbitkan, berisiko duplikat atau salah fase. |
| Admin Organisasi/Super Admin | CRUD dan pembatasan role belum dibuktikan dari UI sampai server dan database. | Data organisasi sulit diperbarui secara aman. |

**Pernyataan masalah:** situs IKMI harus menyelesaikan alur `input → validasi → penyimpanan → pengelolaan admin → keluaran publik`, dengan publikasi sebagai fitur inti dan administrasi organisasi yang sederhana.

## 2. Goals

### Hasil yang wajib dicapai pada MVP

1. Route publik `/`, `/tentang`, `/struktur`, `/kegiatan`, `/publikasi`, `/publikasi/(slug)`, `/kirim-tulisan`, dan `/gabung` dapat menyelesaikan tugas pengguna. `/kontak` tetap berfungsi seperti saat ini.
2. Mahasiswa dapat menulis langsung atau mengimpor DOCX tanpa login, meninjau hasil, lalu mengirim **satu kiriman** untuk review admin. Tidak ada auto-publish.
3. Admin Komdigi dapat mereview kiriman, membuat tepat satu draf per kiriman, menyunting, menerbitkan publikasi, dan mengelola banner.
4. Admin Organisasi dapat mengelola agenda, profil/kabinet, struktur, dan pendaftar; perubahan valid tercermin di halaman publik.
5. Tiga role masuk di `/login` dan memakai satu shell `/dashboard`; otorisasi ditegakkan pada server, bukan hanya menu UI.
6. Artikel lama dan baru memakai renderer yang sama; slug unik; satu H1; gambar inline berurutan; migrasi judul ganda dilakukan aman.
7. Perbaikan dilakukan di codebase existing berdasarkan audit, dengan jalur rollback untuk perubahan data.

### Ukuran keberhasilan

| Indikator | Definisi dan pengukuran | Target rilis |
| --- | --- | --- |
| Alur inti | Uji E2E: direct writing, DOCX, review→draft→publish, agenda, banner, kabinet, struktur, gabung, login tiga role. | 100% skenario kritis lulus pada staging sebelum rilis. |
| Duplikasi | Query `sourceSubmissionId`, slug, serta audit heading pada sampel semua artikel terdampak. | Nol publikasi ganda per kiriman, nol slug duplikat, nol judul ganda akibat sistem. |
| Pembatasan akses | Uji akses route dan mutasi API untuk tiap role serta tanpa sesi. | 100% kasus lintas role ditolak tanpa perubahan data. |
| Konsistensi dashboard–publik | Buat/edit/nonaktif setiap entitas lalu cocokkan dengan output publik. | 100% skenario sampel rilis konsisten. |
| Keberhasilan form | `successful submissions / valid submit attempts` pada `/kirim-tulisan` dan `/gabung`, server event tanpa isi tulisan/data sensitif. | ≥99% pada uji staging terkontrol; pantau harian 14 hari pertama, investigasi setiap kegagalan server. |
| Pemakaian | Jumlah kiriman valid, publikasi terbit, admin aktif, dan pendaftaran masuk. | Pantau mingguan mulai hari pertama; baseline 30 hari pertama, lalu tetapkan target pertumbuhan. **Tidak mengarang target volume sebelum baseline ada.** |

**Pemilik metrik:** Admin Komdigi untuk publikasi/kiriman; Admin Organisasi untuk agenda/pendaftar; Super Admin untuk akses, error, dan rilis. Evaluasi harian selama 14 hari pertama dan mingguan hingga hari ke-30.

## 3. Target user

**Primer:** pengunjung/mahasiswa IKMI yang mencari informasi, mahasiswa yang mengirim tulisan, calon anggota yang mendaftar, Admin Komdigi, Admin Organisasi, dan Super Admin.

| Persona | Konteks | Kebutuhan | Definisi sukses |
| --- | --- | --- | --- |
| **Penulis mahasiswa** | Punya ide atau dokumen Word, tidak ingin membuat akun untuk mengirim. | Impor atau tulis langsung, periksa judul/gambar/isi, dapat tanda terima. | Satu submission tersimpan dan nomor referensi tampil; status internal masuk antrean review. |
| **Admin Komdigi** | Mengelola konten situs dan kiriman dari mahasiswa. | Daftar kiriman, status review, editor konsisten, publikasi dan banner. | Draf tidak ganda, terbit tepat sekali, tampilan artikel sesuai editor. |

**Pengguna pendukung:** Admin Organisasi memperbarui data organisasi; Super Admin mengelola akses dan audit; pembaca dan calon anggota memakai halaman publik. Persona adalah gambaran tugas, bukan hasil riset demografi.

## 4. User stories

| ID | Cerita | Uji penerimaan ringkas |
| --- | --- | --- |
| US-01 | Sebagai pengunjung, saya ingin melihat agenda terdekat supaya mengetahui kegiatan IKMI yang akan datang. | Maksimal tiga agenda yang belum berakhir muncul di beranda; detail dapat dibuka. |
| US-02 | Sebagai pembaca, saya ingin memfilter dan membaca publikasi supaya menemukan artikel sesuai minat. | Kategori berfungsi, hanya artikel terbit terlihat, detail memiliki satu H1. |
| US-03 | Sebagai mahasiswa penulis, saya ingin menulis tanpa login supaya dapat mengirim tulisan dengan cepat. | Identitas dan isi divalidasi; nomor referensi muncul hanya setelah tersimpan. |
| US-04 | Sebagai mahasiswa penulis, saya ingin mengimpor DOCX lalu meninjaunya supaya format dan gambar tetap benar. | Hasil masuk editor, dapat diedit, tidak langsung terbit. |
| US-05 | Sebagai Admin Komdigi, saya ingin mereview satu kiriman menjadi satu draf supaya tidak ada artikel duplikat. | Klik berulang membuka draf yang sama; publikasi memerlukan aksi terbit. |
| US-06 | Sebagai Admin Komdigi, saya ingin mengubah banner dan fase program supaya beranda sesuai kondisi acara. | Hanya banner aktif tampil; fase AFTER membuka artikel terbit. |
| US-07 | Sebagai Admin Organisasi, saya ingin mengelola agenda, kabinet, struktur, dan pendaftar supaya situs resmi selalu mutakhir. | Perubahan data aktif tersimpan dan muncul di halaman terkait. |
| US-08 | Sebagai calon anggota, saya ingin mendapat tanda terima pendaftaran supaya yakin data saya diterima. | Form valid tersimpan dan nomor referensi muncul; gagal simpan tidak tampil sukses. |
| US-09 | Sebagai Super Admin, saya ingin mengendalikan akun dan memeriksa audit supaya perubahan penting dapat ditelusuri. | Akses akun sesuai role, tindakan admin penting tercatat. |

## 5. Functional requirements

### FR-01 — Autentikasi, akun, dan role

- Route `/login` dan `/dashboard` tunggal. Gunakan implementasi identitas/sesi existing bila aman dan berfungsi; tidak mengganti provider semata karena preferensi teknologi.
- Akun admin dibuat/dinonaktifkan oleh Super Admin; tidak ada registrasi admin publik. Reset kredensial memakai mekanisme existing yang diverifikasi dalam audit; bila tidak tersedia, Super Admin melakukan reset aman tanpa melihat kata sandi lama. Logout mematikan sesi; pengguna tanpa sesi dialihkan ke login saat membuka halaman dashboard.
- Setelah login, arahkan ke halaman dashboard pertama yang diizinkan; setelah gagal akses role lain, tampilkan 403. Periksa role pada setiap route admin **dan** service/API mutasi. Role yang berubah atau akun nonaktif kehilangan hak pada permintaan berikutnya lewat validasi sesi/akun server.
- Role: `SUPER_ADMIN` seluruh modul; `ADMIN_KOMDIGI` publikasi, submission, editor, banner/media; `ADMIN_ORGANIZATION` agenda, profil/kabinet/visi-misi, struktur/pengurus, pendaftar.
- **AC:** matriks role diuji untuk page, read, create, update, archive, upload; UI tidak menampilkan aksi tak berhak; endpoint tetap menolak percobaan langsung.

### FR-02 — Beranda dan profil

- Pertahankan UI existing. Beranda berurutan hero → teaser profil (`/tentang`) → kegiatan → publikasi → FAQ existing → CTA `/gabung`.
- Beranda menampilkan maksimal **tiga** agenda dengan `endDateTime >= now` (bila end kosong, `startDateTime >= now`), urut `startDateTime ASC`, zona `Asia/Jakarta`. Hanya agenda aktif yang bukan `CANCELLED`. Status agenda yang tampil dihitung dari tanggal untuk `UPCOMING/ONGOING/COMPLETED`; `CANCELLED` dipilih admin dan mengalahkan status hitung. Status tersimpan boleh menggunakan enum existing, dipetakan tanpa destructive migration.
- Beranda menampilkan **empat** publikasi `PUBLISHED` terbaru menurut `publishedAt DESC`, tidak mencampur draf. Jika kurang dari empat, tampilkan yang tersedia.
- `/tentang`: hero, profil, sejarah, kabinet aktif, visi-misi kabinet, pengurus inti (BPH: ketua/wakil/sekretaris/bendahara; tiap departemen: kepala/sekretaris), CTA `/struktur`.
- Hanya satu kabinet aktif; aktivasi kabinet baru menonaktifkan kabinet sebelumnya dalam satu transaksi. Simpan visi-misi pada model existing bila sudah ada; bila belum, tambahkan field pada kabinet. Konten profil/sejarah gunakan sumber data existing dan sediakan edit lewat dashboard Organisasi.
- **AC:** data publik berasal dari DB; jika kosong tampilkan empty state, tidak hardcode data contoh.

### FR-03 — Agenda dan struktur

- `/kegiatan` memuat agenda dengan nama, tanggal, jam, lokasi, status. Detail terbuka sebagai dialog desktop dan sheet layar kecil tanpa mengganti URL; tidak ada detail route agenda.
- Admin Organisasi dapat create/read/update/archive agenda; validasi `endDateTime >= startDateTime`, nama dan lokasi tidak kosong. Arsip/nonaktif menyembunyikan dari publik tanpa menghapus riwayat.
- Struktur terdiri dari `BPH` dan daftar dinamis `DEPARTMENT`; unit dan pengurus mempunyai `sortOrder`/`order` dan `isActive`. Admin Organisasi dapat mengelola nama, posisi, foto, urutan, dan status; `/struktur` menampilkan semua anggota aktif per unit pada panel Show. Tidak ada route detail pengurus.
- **AC:** urutan DB konsisten di dashboard dan publik; unit tanpa anggota memiliki pesan kosong; data nonaktif tidak tampil.

### FR-04 — Banner program

- Program publik memakai banner, bukan listing/detail/slug. Admin Komdigi create/read/update/archive, unggah desktop/mobile image, mengisi `BEFORE/ACTIVE/AFTER`, tanggal, teks pendukung dan label CTA.
- **Maksimal satu banner aktif** untuk slot beranda. Aktivasi baru menonaktifkan sebelumnya secara atomik. `AFTER` hanya dapat diaktifkan jika `publicationId` menunjuk artikel `PUBLISHED`; CTA menuju `/publikasi/(slug)`; jika artikel kemudian diarsipkan, banner tidak boleh memberi tautan rusak: nonaktifkan CTA/banner dari publik dan beri indikator masalah pada dashboard.
- Sebelum dan selama program, CTA opsional dan hanya dapat menuju route internal yang sudah tersedia; tanpa tujuan valid, sembunyikan CTA. Gambar mobile dapat menggunakan crop responsif dari desktop bila belum ada file mobile, sambil memberi label di dashboard; jangan mengganti gambar permanen secara diam-diam.
- **AC:** fase, konten, dan CTA yang tampil sesuai data aktif; tidak ada dua banner dalam slot yang sama.

### FR-05 — Publikasi, editor, dan renderer

- `/publikasi` memiliki filter `Semua/Berita/Opini/Artikel/Kajian` tanpa route kategori baru. Detail `/publikasi/(slug)` hanya untuk `PUBLISHED`; draf ditolak publik. Berita acara memakai kategori `BERITA`, subtype/tag opsional bila data existing memerlukannya.
- Detail: kategori → title H1 → author/date → cover → content → related. Related = paling banyak tiga artikel terbit lain dengan kategori sama, `publishedAt DESC`; jika kosong, blok tidak ditampilkan.
- Editor **satu komponen reusable** untuk kiriman publik, buat/edit dashboard. Minimum: paragraf, H2, H3, bold, italic, bullet/numbered list, quote, link, gambar inline, caption, alt text, undo/redo. Tidak menyediakan H1 dalam body. Preview memakai renderer yang sama dengan artikel publik.
- Simpan `title`, `excerpt`, `content` terpisah; excerpt tidak disisipkan menjadi paragraf pertama. Slug unik dibuat dari judul; konflik diberi sufiks `-2`, `-3`, dst. Setelah terbit, slug terkunci dalam MVP termasuk ketika judul diedit; tidak ada perubahan slug manual atau redirect baru pada MVP.
- Admin Komdigi dapat menyunting artikel terbit; simpan perubahan sebagai pembaruan artikel yang sama dan catat audit, bukan membuat artikel baru. Publikasi dapat diarsipkan (tidak terlihat publik). Body renderer sama untuk data lama/baru; paragraf body justify, elemen lain tidak; body ±680–760 px, 16–18 px, line-height 1.7–1.85, gambar responsif.
- **AC:** satu H1, urutan gambar/teks bertahan setelah save/reload, filter benar, slug tetap setelah edit judul, tidak ada artikel draf terbuka.

### FR-06 — Kiriman tulisan dan DOCX

- `/kirim-tulisan` tidak memerlukan akun. Dua cara: tulis langsung atau impor `.docx`; keduanya masuk editor yang sama lalu preview → submit. Identitas wajib: nama dan email; WhatsApp opsional. Email divalidasi, tidak ditampilkan publik tanpa alasan. Penulis menyetujui teks pemberitahuan penggunaan data sebelum mengirim.
- DOCX maksimum **10 MiB**, gambar hasil ekstraksi total maksimum **20 MiB**, hanya `.docx` dengan struktur ZIP/Office yang valid; gambar inline JPEG/PNG/WebP maksimum **5 MiB per gambar**. HTML/script/macro tidak dieksekusi; `.doc` lama ditolak dengan instruksi konversi. Tabel kompleks, footnote/endnote tidak dijamin dipertahankan dan ditandai pada layar review jika terdeteksi. Link dan list yang dikenali dipertahankan bila aman.
- Prioritas judul: Title style → Heading 1 pertama → paragraf bermakna pertama; node yang menjadi title dihapus dari body. Heading 1 lain→H2, Heading 2→H3, normal→paragraf. Excerpt otomatis dari paragraf bermakna awal ±180–250 karakter, dapat diedit. Gambar diekstrak ke object/file storage, direferensikan dalam konten pada posisi semula; jangan simpan base64 permanen.
- Submit menggunakan token idempoten sekali pakai untuk satu instance form; klik ulang/retry token yang sama mengembalikan nomor referensi sama. Kesamaan judul atau email saja **tidak** dianggap duplikat. Setelah berhasil, tampilkan nomor referensi acak tak mudah ditebak dan pesan bahwa tulisan sedang ditinjau; tidak ada portal pelacakan status publik pada MVP. Tanda terima di layar; email otomatis bukan syarat MVP.
- Anti-spam: honeypot tak terlihat pengguna, pembatasan laju per IP dan sinyal sesi, batas panjang input dan validasi server; jangan log isi tulisan atau identitas lengkap dalam telemetry. Ambang rate limit adalah konfigurasi operasi, default 5 submit/jam/IP dengan pesan coba lagi; admin dapat mengubahnya lewat konfigurasi server tanpa menambah UI settings khusus.
- **AC:** impor gagal tidak menghasilkan kiriman parsial; hasil impor dapat dikoreksi; unggah gambar gagal menahan submit dan memperlihatkan langkah perbaikan.

### FR-07 — Review kiriman dan perbaikan artikel lama

- Status internal kiriman: `SUBMITTED → UNDER_REVIEW → APPROVED | REJECTED`. Sesudah approved, aksi `Create Publication Draft` membuat satu draf dan status/proyeksi `PUBLICATION_DRAFT_CREATED`; setelah terbit ditandai `PUBLISHED`. Tidak boleh langsung loncat dari `SUBMITTED` ke publik. Penolakan mewajibkan alasan internal; tidak otomatis mengirim notifikasi eksternal.
- `Publication.sourceSubmissionId` unique nullable; pembuatan draf melakukan transaksi/upsert atau penanganan unique conflict untuk permintaan serentak. Klik berulang membuka draf existing.
- Audit judul ganda artikel existing: dry run → laporan ID dan node kandidat → review Admin Komdigi → backup/snapshot → apply → verifikasi. Hapus hanya **node pertama bermakna** jika teks setelah trim/case/whitespace normalization sama dengan `Publication.title`; jangan hapus heading identik di tengah. Script idempoten; rollback memakai snapshot. Jika tidak ada kandidat, catat nol dan lewati apply.
- **AC:** maksimal satu Publication per WritingSubmission; article renderer aman untuk artikel lama; migrasi tidak menghapus konten selain kandidat yang dilaporkan.

### FR-08 — Gabung, kontak, dan administrasi

- `/gabung` mempertahankan UI dan **field formulir existing**; jangan menciptakan field baru tanpa alasan. Validasi server untuk seluruh field yang sudah diberi label wajib oleh form existing. Simpan satu aplikasi per token submit; kirim ulang karena jaringan mengembalikan nomor referensi sama. Dua aplikasi berbeda dengan email sama ditandai sebagai kemungkinan duplikat bagi admin, tidak otomatis ditolak karena seseorang bisa memperbarui pengajuan.
- Beri notice penggunaan data, persetujuan eksplisit, dan nomor referensi setelah DB commit. Status minimum aplikasi `RECEIVED`, `REVIEWED`, `ARCHIVED`; bila enum existing berbeda, buat mapping, jangan migrasi destruktif. Hanya Admin Organisasi dan Super Admin dapat membaca data pribadi pendaftar; tidak tampil publik atau di log akses umum.
- `/kontak` tetap menggunakan implementasi existing `mailto` pada MVP. FAQ existing tetap statis/di UI existing. Super Admin mengelola akun aktif/nonaktif, konfigurasi operasional yang sudah ada, dan audit; jangan menjanjikan settings editor baru di luar yang ada.
- **AC:** save gagal tidak tampil sukses; data diterima dapat dibaca oleh role yang benar; role lain ditolak server.

### FR-09 — Penanganan gagal dan state umum

| Kejadian | Perilaku pengguna | Integritas data |
| --- | --- | --- |
| Jaringan putus sesudah submit | Coba lagi dengan token sama; kembalikan nomor referensi yang sudah tersimpan. | Tidak membuat record kedua. |
| File rusak, terlalu besar, atau tipe salah | Pesan spesifik; pilihan tulis langsung/unggah ulang. | Tidak membuat submission parsial. |
| Gambar impor gagal | Tandai posisi gambar dan blok submit sampai diperbaiki/dihapus secara sadar. | Jangan referensikan URL rusak. |
| Form invalid | Fokus ke field gagal, pertahankan input yang aman. | Tidak melakukan commit. |
| Banner AFTER tanpa artikel terbit | Admin melihat validasi sebelum aktivasi; bila artikel hilang, tautan publik disembunyikan. | Tidak ada tautan publik 404 yang disengaja. |
| Kabinet/banner ganda di data lama | Audit dan laporan; saat cutover aktifkan paling satu dengan transaksi. | Jangan memilih secara acak di query publik. |
| Konten kosong | Empty state sesuai konteks tanpa contoh fiktif. | Tidak menciptakan konten hardcoded. |
| Akses tanpa hak | Login/403 sesuai keadaan; jangan bocorkan data. | Tidak ada mutasi. |

## 6. Non-functional requirements

| ID | Persyaratan terukur | Verifikasi |
| --- | --- | --- |
| NFR-01 Akses | Target WCAG 2.2 AA pada alur inti: keyboard untuk dialog/sheet/editor, fokus jelas dan kembali setelah tutup, label form, pesan error yang menunjuk field, alt text gambar bermakna, kontras sesuai target. | Audit manual keyboard dan automated accessibility pada layar inti; temuan AA kritis harus ditutup sebelum rilis. |
| NFR-02 Responsif | UI efektif pada viewport 320 px sampai desktop; tidak ada scroll horizontal tak sengaja; teks dapat diperbesar 200%; gambar tidak melampaui container. | QA 320, 390, 768, 1280 px dan 200% zoom. |
| NFR-03 Keamanan | HTTPS produksi; sesi via cookie Secure/HttpOnly/SameSite sesuai deployment; CSRF protection bila cookie dipakai; otorisasi server; sanitasi HTML editor; validasi upload pada isi file, ekstensi, ukuran dan lokasi; file unggahan tidak dieksekusi. | Uji tanpa sesi, lintas role, XSS, CSRF, upload salah, akses file langsung. |
| NFR-04 Kinerja | Pada data uji representatif, p75 LCP halaman publik ≤2,5 s dan p75 INP ≤200 ms pada pengujian standar; server save form p95 ≤3 s di luar proses DOCX; DOCX 10 MiB diproses atau gagal informatif ≤30 s. | Lighthouse/lab + log server; bila host existing tidak mencapai target, catat baseline dan optimasi sebagai blocker rilis bila alur utama tidak layak. |
| NFR-05 Reliabilitas | Simpan data utama atomik; submit/draf idempoten; failed upload dibersihkan melalui job berkala; tidak ada success palsu. | Uji retry, klik ganda, proses serentak, gangguan storage/DB. |
| NFR-06 Privasi | Minimalkan field; konten/PII tidak masuk application log; hak akses sesuai role; notice dan persetujuan di form publik. Retensi aplikasi anggota dan kiriman yang tidak terbit: 24 bulan sejak aktivitas terakhir, kemudian hapus/anonymize setelah proses organisasi mengizinkan; tulisan terbit tetap sampai diarsipkan sesuai kebijakan editorial. | Audit akses, log, dan job retensi; konsultasi kebijakan organisasi sebelum aktivasi job penghapusan data existing. |
| NFR-07 Pemulihan | Backup database dan aset sebelum migrasi/rilis; rollback aplikasi dan restore snapshot diuji di staging. | Bukti snapshot, dry run, langkah rollback, dan restore rehearsal. |
| NFR-08 Observabilitas | Error log berisi request ID, modul, jenis kegagalan tanpa isi tulisan, nomor WhatsApp, atau data sensitif; audit mencatat siapa mengubah apa dan kapan. | Pemeriksaan sampel log dan audit events. |
| NFR-09 SEO | Artikel terbit punya title/description dari title/excerpt, canonical stabil, draft/dashboard noindex; halaman 404 benar untuk slug tak dikenal. | Pemeriksaan meta dan crawl route staging/produksi. |

**Acuan pilihan keamanan dan aksesibilitas:** [OWASP ASVS](https://owasp.org/projects/asvs), [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), dan [WCAG 2.2](https://www.w3.org/TR/wcag/). Batas angka di atas adalah **keputusan produk untuk proyek ini**, bukan angka wajib dari rujukan tersebut.

## 7. Scope

### MVP / P0

- Audit dan perbaikan login, sesi, role, dashboard, seluruh CRUD inti.
- Beranda, tentang, struktur, kegiatan, publikasi, detail publikasi, kirim tulisan, gabung; kontak existing.
- Shared editor, direct writing, impor DOCX, gambar inline, review kiriman, publikasi dan renderer, migrasi judul ganda.
- Program banner tunggal, agenda, kabinet/visi-misi, pengurus, pendaftar; pengelolaan Super Admin minimum existing.
- QA lintas role, responsif, aksesibilitas inti, keamanan upload, backup/migrasi, build, smoke test.

### V2 (setelah MVP stabil)

- Form kontak terkelola bila ada kebutuhan operasional; FAQ yang dapat diedit bila konten memang sering berubah. Keduanya **bukan blocker** MVP.
- Pemberitahuan status kiriman ke penulis, hanya setelah kebutuhan komunikasi dan persetujuan kanal ditetapkan.

### Nanti / dibekukan

Content plan kompleks, request pamflet kompleks, advanced program/recurring agenda, document management kompleks, member portal/card, sertifikat, QR attendance, advanced analytics/SEO dashboard, permission builder, notification center. Kode legacy tidak dihapus sebelum audit terpisah.

### Di luar scope dan batas implementasi

Tidak ada full rewrite, redesign total UI publik, detail route agenda/program, route kategori terpisah, profil detail pengurus, portal pelacakan kiriman publik, auto-publish, atau penghapusan data lama tanpa dry run. Nama route dashboard existing boleh dipertahankan bila fungsi dan kontrol akses memenuhi dokumen.

### Keputusan atas 12 pertanyaan versi sebelumnya

| ID lama | Keputusan yang ditetapkan | Relevansi / lokasi |
| --- | --- | --- |
| OQ-01 | Satu login, satu dashboard; mekanisme sesi existing yang aman; Super Admin kelola akun, reset aman, logout/403/redirect sesuai FR-01. | Cegah akses lintas role; FR-01, NFR-03. |
| OQ-02 | Agenda relevan = belum berakhir, non-cancelled; zona Asia/Jakarta; status waktu dihitung, cancelled manual. | Beranda/kegiatan konsisten; FR-02–03. |
| OQ-03 | Satu kabinet aktif; aktivasi atomik; visi-misi pakai model existing atau field kabinet. | Cegah dua periode publik; FR-02, SSD. |
| OQ-04 | Satu banner aktif; AFTER wajib menunjuk artikel terbit; CTA hilang bila target tidak valid. | Tidak ada CTA rusak; FR-04. |
| OQ-05 | DOCX 10 MiB, gambar total 20 MiB dan 5 MiB per gambar, format terbatas, review wajib, storage file terpisah. | Kendalikan risiko impor; FR-06, NFR-03. |
| OQ-06 | Nama/email wajib, WhatsApp opsional, persetujuan, token idempoten, rate limit, nomor referensi; belum ada tracking publik. | Kurangi duplikasi dan spam; FR-06. |
| OQ-07 | Gunakan field `/gabung` existing; nomor referensi dan token; data ganda ditandai; status minimum dan akses terbatas, retensi 24 bulan. | Tidak mengarang field form; FR-08, NFR-06. |
| OQ-08 | Komdigi boleh edit artikel terbit; slug dikunci; related maksimal tiga sekategori terbaru. | Jaga URL dan editorial; FR-05. |
| OQ-09 | Audit login, user/role, submission review, publication publish/archive/edit, banner, agenda, kabinet, pengurus, pendaftar; log 24 bulan; settings dibatasi yang sudah ada. | Akuntabilitas; SRS-06, NFR-08. |
| OQ-10 | Hitung artikel terdampak lewat dry run; Admin Komdigi review laporan; snapshot lalu apply idempoten dan verifikasi; rollback dari snapshot. | Migrasi aman; FR-07, TASK-04. |
| OQ-11 | Pemilik metrik dibagi per role; staging 100% skenario kritis; 14 hari pemantauan harian; baseline penggunaan 30 hari. | Definisi sukses tanpa mengarang trafik; bagian 2. |
| OQ-12 | Kontak `mailto`/FAQ existing pada MVP; form kontak dan editor FAQ hanya V2 jika diperlukan. | Lindungi scope; bagian 7. |

**Catatan relevansi audit:** jumlah dan bentuk data existing, struktur tabel, provider auth/storage, endpoint, serta isi field `/gabung` adalah **fakta implementasi yang belum diberikan**. Audit wajib memetakan fakta tersebut ke keputusan final di atas. Keputusan kebijakan tetap berlaku; jika audit menemukan konflik yang tidak dapat dipetakan dengan aman, laporkan sebagai change request yang menyebut dampak, bukan mengarang keadaan repository.

---

# Lampiran A — SRS (Software Requirements Specification)

## A.1 Konteks, aktor, antarmuka

| Aktor | Antarmuka | Hak inti |
| --- | --- | --- |
| Pengunjung | Situs publik | Baca konten terbit dan data organisasi aktif. |
| Penulis | `/kirim-tulisan` | Import/tulis, review, submit tanpa login. |
| Calon anggota | `/gabung` | Isi, kirim, dapat referensi. |
| Admin Komdigi | `/dashboard` | Review kiriman, publikasi, banner/media. |
| Admin Organisasi | `/dashboard` | Agenda, kabinet/profil, struktur, pendaftar. |
| Super Admin | `/dashboard` | Semua modul, user, setting existing, audit. |

**Lingkungan:** browser mobile/desktop, server aplikasi existing, database existing, penyimpanan file existing atau storage terpisah yang kompatibel. Integrasi email/WhatsApp keluar bukan syarat MVP.

## A.2 Requirement normatif dan traceability

| SRS ID | Perilaku wajib | Sumber | Uji |
| --- | --- | --- | --- |
| SRS-01 | Setiap mutasi admin diautentikasi dan diotorisasi di server. | FR-01 | Unauthorized/forbidden matrix. |
| SRS-02 | Query beranda mengambil ≤3 agenda valid, ≤4 publikasi terbit, ≤1 banner aktif. | FR-02/04 | Seed data campuran dan cek urutan/filter. |
| SRS-03 | Detail artikel hanya untuk PUBLISHED; slug unik dan tetap; satu H1; renderer konsisten. | FR-05 | Draft 404, slug conflict, visual/DOM test. |
| SRS-04 | Satu editor menyimpan dan memuat ulang struktur/urutan gambar untuk tiga alur. | FR-05/06 | Round-trip editor. |
| SRS-05 | Import DOCX tervalidasi dan memetakan title, heading, excerpt, gambar ke editor; submit setelah review. | FR-06 | Fixture DOCX valid, rusak, besar, gambar. |
| SRS-06 | Review status valid; satu submission maksimal satu publication; audit tindakan admin penting. | FR-07 | State transition, concurrency, audit events. |
| SRS-07 | Agenda/struktur/kabinet/banner yang disimpan memengaruhi output publik. | FR-02–04 | CRUD → public sync. |
| SRS-08 | Gabung menyimpan satu entri per token; gagal DB tidak sukses; akses pendaftar dibatasi. | FR-08 | Retry, validation, role matrix. |
| SRS-09 | Kondisi kosong/gagal memakai pesan dan recovery yang sesuai. | FR-09 | Fault injection/network retry. |
| SRS-10 | NFR-01…09 dipenuhi pada alur MVP sebelum rilis. | Bagian 6 | QA dan release gate. |

## A.3 State transition

| Entitas | Status/alur valid | Transisi yang ditolak |
| --- | --- | --- |
| `WritingSubmission` | SUBMITTED→UNDER_REVIEW→APPROVED/REJECTED; APPROVED→PUBLICATION_DRAFT_CREATED→PUBLISHED | SUBMITTED→PUBLISHED; REJECTED→PUBLISHED tanpa review ulang; dua draft. |
| `Publication` | DRAFT→PUBLISHED→ARCHIVED; ARCHIVED→PUBLISHED hanya oleh Komdigi lewat aksi eksplisit | Publik membaca DRAFT/ARCHIVED; mengubah slug terbit. |
| `Agenda` | Ditampilkan berdasarkan waktu kecuali CANCELLED/arsip | Data arsip di beranda. |
| `MembershipApplication` | RECEIVED→REVIEWED→ARCHIVED | Tampilan sukses sebelum DB commit. |
| `ProgramBanner` | BEFORE/ACTIVE/AFTER + isActive; satu aktif maksimum | AFTER aktif tanpa artikel terbit. |

**Validasi umum:** server menentukan hasil akhir; error terstruktur `field + message` untuk form; pada konflik unik, kembalikan record existing bila idempotent atau pesan konflik yang aman. Endpoint dan payload final mengikuti audit existing, bukan ditentukan lewat nama route spekulatif.

## A.4 Matriks uji minimum per modul

| Modul | Kasus lulus | Kasus gagal wajib |
| --- | --- | --- |
| Login/role | Tiga role melihat modul yang benar | Tanpa sesi, role salah, akun nonaktif, endpoint langsung |
| Kiriman | Direct/DOCX valid, retry token sama | DOCX corrupt/besar, gambar gagal, field kosong, rate limit |
| Publikasi | Draft→publish, slug conflict, edit judul, related | Draf publik, dua draft per submission, XSS konten |
| Organisasi | CRUD agenda/struktur/kabinet, sync | Rentang tanggal salah, dua aktif, nonaktif masih tampil |
| Banner | Fase AFTER dengan artikel terbit | Dua aktif, target draft/hilang |
| Gabung | Submit valid dan retry sama | Validasi salah, DB gagal, role lain baca data |
| Migrasi | Dry run, apply, apply ulang | Kandidat judul identik di tengah body terhapus |

---

# Lampiran B — SSD / System Design

## B.1 Prinsip arsitektur

```mermaid
flowchart TD
  A["Browser publik"] --> B["Route dan komponen existing"]
  C["Dashboard admin"] --> B
  B --> D["Service + validasi + otorisasi"]
  D --> E["Database existing"]
  D --> F["File storage"]
  D --> G["Audit dan telemetry"]
```

Gunakan framework, database, auth, dan storage yang sudah ada jika memenuhi kebutuhan. Jangan menambah microservice atau menduplikasi editor/service. UI publik hanya membaca proyeksi aktif/terbit; server adalah sumber kebenaran untuk izin dan validasi.

## B.2 Komponen dan tanggung jawab

| Komponen logis | Tanggung jawab | Batas transaksi |
| --- | --- | --- |
| Auth/Authorization | Validasi sesi, role, akun aktif; check tiap mutasi. | Tidak percaya flag role dari client. |
| PublicationService | Slug, editor persistence, draft/publish/archive, related. | Unique slug/sourceSubmissionId dalam DB. |
| SubmissionService | Validasi identitas, token idempoten, status review, create draft. | Submit dan pembuatan draf masing-masing atomik. |
| DocxImport | Parsing dokumen, title/heading/excerpt/image mapping, warning unsupported. | File sementara tidak membuat submission sebelum final submit. |
| OrganizationService | Agenda, kabinet, struktur, profil, pendaftar. | Aktivasi kabinet atomik. |
| BannerService | Fase, slot tunggal, CTA artikel valid. | Aktivasi banner atomik. |
| AuditService | Catat event mutasi penting setelah commit atau via outbox existing. | Tidak menyimpan PII/isi artikel penuh di log. |

## B.3 Data model konseptual

| Entitas | Field penting | Constraint/relasi |
| --- | --- | --- |
| `User` | id, identity, role, isActive, createdAt, updatedAt | Role tiga nilai; identitas/login mengikuti existing. |
| `Cabinet` | id, name, periodLabel, tagline, description, image, vision, mission, isActive | Hanya satu aktif; field visi/misi atau model existing ekuivalen. |
| `OrganizationalUnit` | id, name, type, sortOrder, isActive | BPH/DEPARTMENT. |
| `OrganizationMember` | id, unitId, name, position, photo, sortOrder, isActive | FK unitId. |
| `Agenda` | id, name, description, startDateTime, endDateTime, location, status, isActive | UTC di DB, render Asia/Jakarta; enum existing boleh dipetakan. |
| `ProgramBanner` | id, title, desktopImage, mobileImage, phase, supportingText, eventDate, publicationId, ctaLabel, isActive | Maksimum satu aktif; AFTER→Publication PUBLISHED. |
| `WritingSubmission` | id, sourceType, originalFileUrl, authorName, email, whatsapp?, title, excerpt, content, status, submitTokenHash, referenceCode, consentAt, createdAt | submitTokenHash UNIQUE, referenceCode UNIQUE; satu ke maksimal satu publication. |
| `Publication` | id, sourceSubmissionId?, title, slug, excerpt, content, coverImage, category, authorName, authorId?, status, publishedAt, createdAt, updatedAt | slug UNIQUE; sourceSubmissionId UNIQUE nullable. |
| `MembershipApplication` | id, existingFormFields, status, submitTokenHash, referenceCode, consentAt, createdAt, updatedAt | Field asli dipetakan saat audit; token/reference unik. |
| `AuditLog` | id, actorId, action, entityType, entityId, occurredAt, requestId, metadataSafe | Simpan 24 bulan; hindari isi konten/PII. |
| `MediaAsset` (jika belum ada ekuivalen) | id, storageKey, mimeType, sizeBytes, ownerType, ownerId?, createdAt | File disimpan di storage, bukan base64 DB. |

**Migrasi:** cek schema existing; lakukan ADD → backfill/map → verify → switch reads/writes → evaluasi pembersihan legacy belakangan. Constraint satu kabinet/banner aktif dapat melalui conditional unique index bila database mendukung; jika tidak, transaksi dengan locking dan uji concurrency. Tabel/field yang sudah punya padanan dipakai kembali.

## B.4 Alur data kritis

```mermaid
sequenceDiagram
  participant P as Penulis
  participant W as Web
  participant S as SubmissionService
  participant D as Database
  participant K as Komdigi
  P->>W: Impor/tulis, review, submit
  W->>S: Validasi + token idempoten
  S->>D: Insert submission atomik
  D-->>P: Nomor referensi
  K->>S: Review dan approve
  S->>D: Upsert satu draft per submission
  K->>D: Publish setelah edit
```

**Storage gambar:** validasi konten/ukuran, buat nama acak dan storageKey, unggah sebelum menyimpan referensi permanen; setelah gagal submit, file sementara dibersihkan job (maksimum 24 jam) jika tak direferensikan. Gambar publik dilayani sebagai file non-eksekusi melalui lokasi storage yang sesuai kebijakan deployment. Bila storage existing tidak mendukung, implementasi adaptor setara.

**Perubahan terbit:** title dapat diedit, slug tetap. Pada publish, `publishedAt` diisi sekali saat terbit pertama; pembaruan memakai `updatedAt` tanpa memindahkan artikel lama menjadi publikasi terbaru.

**Pengukuran:** log event jumlah percobaan/hasil `submission`, `import`, `membership`, `publication`, `authorization_denied` disertai request ID dan penyebab kategori, tanpa PII. Dashboard metrik baru bukan scope; laporan kueri/observabilitas existing cukup.

**Retensi:** job untuk data tidak terbit dan audit setelah 24 bulan; sebelum dinyalakan pada data lama, lakukan laporan kandidat dan konfirmasi kesesuaian dengan kebijakan organisasi. Ini aturan produk, bukan klaim kepatuhan hukum otomatis.

---

# Lampiran C — UI/UX Flow

## C.1 Struktur informasi

| Publik | Admin |
| --- | --- |
| `/` → `/tentang`, `/kegiatan`, `/publikasi`, `/gabung` | `/login` → `/dashboard` dengan menu berdasarkan role |
| `/tentang` → `/struktur` | Komdigi: publikasi, kiriman, banner/media |
| `/publikasi` → `/publikasi/(slug)` | Organisasi: agenda, kabinet/profil, struktur, pendaftar |
| `/kirim-tulisan` → konfirmasi referensi | Super Admin: semua + users/settings/audit |
| `/kontak` existing | Detail/edit route dashboard existing dapat dipertahankan |

## C.2 Alur penulis

1. Pilih **Tulis langsung** atau **Impor Word**; lihat jenis/ukuran file yang diterima.
2. Isi nama, email, WhatsApp opsional; impor valid membuka editor terisi, termasuk title/excerpt/content dan peringatan elemen yang tidak dikonversi.
3. Sunting pada editor yang sama; gambar yang gagal terlihat di posisinya; simpan/submit ditahan sampai perbaikan.
4. Pratinjau memakai renderer publik; penulis menyetujui notice penggunaan data; tombol kirim menampilkan loading dan tidak mengirim permintaan berbeda saat diklik ulang.
5. Konfirmasi menampilkan nomor referensi dan status **Menunggu tinjauan**, tanpa menjanjikan tanggal terbit atau kanal pemberitahuan.

**State:** awal kosong, import berjalan, file ditolak, hasil impor dengan warning, validasi form, upload gagal, submit berjalan, sukses, server gagal dengan retry token sama.

## C.3 Alur admin editorial

`Kiriman masuk → Detail + preview → Mulai review → Approve/Reject → Buat/buka draft → Edit + preview → Publish → Verifikasi URL publik`.

Tampilkan status dan aksi yang sah pada tiap tahap; alasan penolakan internal; tombol create draft yang dipakai ulang membuka draf existing. Pada edit artikel terbit, beri tahu bahwa perubahan langsung mengubah halaman publik dan catat siapa/kapannya.

## C.4 Alur admin organisasi dan banner

- Organisasi: list → create/edit → validasi → save → preview halaman publik → nonaktif/arsip. Untuk kabinet, aktivasi baru menonaktifkan lama dalam satu aksi yang menjelaskan konsekuensinya.
- Komdigi/banner: upload → fase → CTA → save draft → activate → preview beranda; AFTER menuntut pemilihan artikel terbit. Aktivasi banner baru menggantikan banner aktif sebelumnya.
- Pengunjung: klik agenda → dialog desktop/sheet mobile → tutup kembali ke elemen pemicu. Filter publikasi memperbarui daftar tanpa mewajibkan route kategori.

**Copy error:** sebutkan masalah dan tindakan pengguna (misalnya “Berkas melebihi 10 MiB. Pilih DOCX yang lebih kecil.”); jangan hanya menampilkan “Terjadi kesalahan.”

---

# Lampiran D — Task breakdown dan urutan kerja

| ID | Tahap / tugas | Dependensi | Deliverable dan acceptance |
| --- | --- | --- | --- |
| TASK-01 | Buat branch/checkpoint, backup DB/file, inventaris env dan migration. | — | Snapshot dan instruksi restore terbukti dapat diakses; tidak ada perubahan data produksi. |
| TASK-02 | Audit login/sesi/route/menu/endpoint, schema dan CRUD tiap role; klasifikasi KEEP/FIX/SIMPLIFY/FREEZE/REMOVE-CANDIDATE. | 01 | Matriks role + peta route/komponen/service/schema dan daftar gap; tidak menghapus modul. |
| TASK-03 | Perbaiki proteksi role server dan modul akun existing. | 02 | Unauthorized/forbidden matrix lulus; akun nonaktif ditolak. |
| TASK-04 | Audit artikel lama, title ganda, slug/renderer; dry run migrasi, review Komdigi, backup, apply idempoten. | 01–02 | Laporan kandidat, hasil sebelum/sesudah, rollback plan; tidak kehilangan heading tengah. |
| TASK-05 | Bangun/perbaiki shared ArticleEditor dan renderer/preview. | 02, 04 | Round-trip body/gambar/alt/caption; satu H1. |
| TASK-06 | Perbaiki PublicationService: draft, publish, archive, slug unik, related, filter, artikel terbaru. | 05 | SRS-03, state transition, dan uji concurrency lulus. |
| TASK-07 | Bangun direct writing, token idempoten, validasi identitas/notice, review queue. | 05–06 | Submit menghasilkan nomor referensi; retry tidak ganda; draft per kiriman satu. |
| TASK-08 | Impor DOCX aman, mapping title/heading/excerpt/gambar, warning dan cleanup file sementara. | 05, 07 | Fixture DOCX valid/rusak/besar/gambar lulus; preview sebelum submit. |
| TASK-09 | Hubungkan agenda, kabinet/profil, struktur dan pendaftar ke dashboard serta halaman publik. | 02–03 | CRUD–DB–publik sinkron; kabinet tunggal; gabung idempoten. |
| TASK-10 | Hubungkan banner tunggal dan fase/CTA ke beranda. | 06, 09 | Aktivasi tunggal, AFTER hanya artikel terbit, tidak ada link rusak. |
| TASK-11 | QA lintas role, empty/error states, keyboard/mobile, keamanan upload/XSS/CSRF, kinerja, audit/log, noindex admin. | 03–10 | SRS matrix, NFR checks, dan bug kritis ditutup. |
| TASK-12 | Staging release: backup terbaru, migrasi terverifikasi, build produksi, smoke test, deploy sesuai proses organisasi, rollback rehearsal. | 11 | Semua gate bagian 2 dan SRS-10 lulus; pemilik rilis mencatat hasil. |
| TASK-13 | Pantau 14 hari harian lalu mingguan sampai hari ke-30; catat baseline pemakaian. | 12 | Laporan error, form success, publikasi, dan temuan prioritas V2. |

**Aturan pengerjaan Codex:** sebelum mengubah domain, inspeksi route, komponen, schema, service/API, dan konsumennya; temukan perilaku dan akar masalah. Setelah edit, baca `package.json` dan jalankan skrip relevan yang benar-benar tersedia. Laporkan berkas berubah, perilaku, dampak DB/migrasi, uji yang dijalankan, dan masalah tersisa. Hindari mengubah banyak domain tidak terkait dalam satu patch.

**Definition of done MVP:** seluruh route publik inti berfungsi; tiga role lolos matriks akses; direct+DOCX melewati review; admin menerbitkan artikel tanpa heading/slug ganda; agenda, banner, kabinet, struktur dan pendaftar sinkron; migrasi aman; uji kritis dan build lulus. Tidak ada feature legacy yang dihapus hanya karena tidak termasuk MVP.
