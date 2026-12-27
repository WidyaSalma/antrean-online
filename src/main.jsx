import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createClient } from '@supabase/supabase-js'
import QRCode from 'qrcode'
import './style.css'

const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)
const hariIni = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
const baca = () => { try { return localStorage.getItem('tiket') } catch { return null } }

function Pelanggan() {
  const [id, setId] = useState(baca)
  const [info, setInfo] = useState(null)
  const [nama, setNama] = useState('')
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)

  const muat = useCallback(async () => {
    const { data, error } = await db.rpc('status_antrean', { p_id: id })
    if (error) return setPesan('Gagal memuat antrean. Cek koneksi.')
    setInfo(data); setPesan('')
  }, [id])
  useEffect(() => { muat(); const t = setInterval(muat, 5000); return () => clearInterval(t) }, [muat])

  async function ambil(e) {
    e.preventDefault()
    if (!nama.trim()) return
    setSibuk(true)
    const { data, error } = await db.rpc('ambil_nomor', { p_nama: nama.trim() })
    setSibuk(false)
    if (error) return setPesan(error.code === 'P0001' ? error.message : 'Nomor gagal diambil. Coba lagi.')
    try { localStorage.setItem('tiket', data) } catch {}
    setId(data)
  }

  const aktif = info?.status === 'menunggu' || info?.status === 'dipanggil'
  return <main>
    <h1>Antrean hari ini</h1>
    <p>Sedang dilayani: <b>{info?.dipanggil ?? '-'}</b>, menunggu: <b>{info?.menunggu ?? '-'}</b></p>
    {info?.nomor && <section className={'tiket ' + info.status}>
      <span>Nomor kamu</span><strong>{info.nomor}</strong>
      <p>{{ menunggu: `${info.di_depan} orang di depanmu`, dipanggil: 'Giliranmu, silakan maju',
            selesai: 'Sudah selesai, terima kasih', dilewati: 'Nomormu dilewati, ambil nomor baru' }[info.status]}</p>
      {info.status === 'menunggu' && <p>Perkiraan tunggu ± {(info.di_depan + (info.dipanggil ? 1 : 0)) * 5} menit</p>}
    </section>}
    {!aktif && <form onSubmit={ambil}>
      <input aria-label="Nama" placeholder="Nama kamu" maxLength={40} value={nama} onChange={e => setNama(e.target.value)} />
      <button disabled={sibuk}>Ambil nomor</button>
    </form>}
    <p className="error" role="alert">{pesan}</p>
  </main>
}

function Admin() {
  const [sesi, setSesi] = useState(null)
  const [list, setList] = useState([])
  const [pesan, setPesan] = useState('')
  const [qr, setQr] = useState('')
  const link = location.origin + location.pathname
  useEffect(() => { QRCode.toDataURL(link, { width: 240 }).then(setQr) }, [link])

  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, s) => setSesi(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const muat = useCallback(async () => {
    const { data, error } = await db.from('antrean').select('*').eq('tanggal', hariIni()).order('nomor')
    if (error) return setPesan(error.message)
    setList(data)
  }, [])
  const uid = sesi?.user.id
  useEffect(() => {
    if (!uid) return
    muat()
    const ch = db.channel('admin')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'antrean' }, muat).subscribe()
    const t = setInterval(muat, 15000)
    return () => { clearInterval(t); db.removeChannel(ch) }
  }, [uid, muat])

  async function jalankan(query) {
    const { error } = await query
    setPesan(error ? error.message : '')
    muat()
  }
  async function masuk(e) {
    e.preventDefault()
    const f = new FormData(e.target)
    const { error } = await db.auth.signInWithPassword(Object.fromEntries(f))
    setPesan(error ? 'Email atau password salah.' : '')
  }

  if (!sesi) return <main>
    <h1>Masuk pemilik</h1>
    <form onSubmit={masuk}>
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password" required />
      <button>Masuk</button>
    </form>
    <p className="error">{pesan}</p>
  </main>

  const kini = list.find(a => a.status === 'dipanggil')
  const tunggu = list.filter(a => a.status === 'menunggu')
  const ubah = status => jalankan(db.from('antrean').update({ status }).eq('id', kini.id))
  return <main>
    <h1>Meja pemilik</h1>
    <section className="tiket dipanggil">
      <span>Sedang dilayani</span><strong>{kini?.nomor ?? '-'}</strong><p>{kini?.nama ?? 'Belum ada'}</p>
    </section>
    <div className="aksi">
      <button disabled={!tunggu.length} onClick={() => jalankan(db.rpc('panggil_berikutnya'))}>Panggil berikutnya</button>
      <button disabled={!kini} onClick={() => ubah('selesai')}>Selesai</button>
      <button disabled={!kini} onClick={() => ubah('dilewati')}>Lewati</button>
    </div>
    <h2>Menunggu ({tunggu.length})</h2>
    <ul>{tunggu.map(a => <li key={a.id}><b>{a.nomor}</b> {a.nama}</li>)}</ul>
    <p className="error">{pesan}</p>
    <details>
      <summary>QR code antrean</summary>
      {qr && <img src={qr} alt="QR ke halaman antrean" />}
      <p>{link}</p>
    </details>
    <button onClick={() => db.auth.signOut()}>Keluar</button>
  </main>
}

function App() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => { const f = () => setHash(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return hash === '#admin' ? <Admin /> : <Pelanggan />
}
createRoot(document.getElementById('root')).render(<App />)
