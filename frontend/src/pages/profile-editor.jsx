import * as runtime from '../runtime.jsx';
const { React, useEffect, useState, authApi, assetUrl } = runtime;

export default function ProfileEditor({ customer, onSave, section = 'all' }) {
  const [profileMessage, setProfileMessage] = useState('');
  const [phoneMessage, setPhoneMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(customer.profile_photo ? assetUrl(customer.profile_photo) : '');
  const [identityData, setIdentityData] = useState({ full_name: customer.full_name || '', birth_place: customer.birth_place || '', birth_date: customer.birth_date || '', marital_status: customer.marital_status || '', kecamatan: customer.kecamatan || '', alamat: customer.alamat || '' });
  const [ocrIdentityLoaded, setOcrIdentityLoaded] = useState(false);
  const [fileLabel, setFileLabel] = useState('Klik untuk memilih foto (JPG, PNG, atau WebP)');
  const [changePhoneOpen, setChangePhoneOpen] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  useEffect(() => {
    if (section !== 'personal') return undefined;
    let active = true;
    authApi.kycStatus().then(({ data }) => {
      if (active && data.ocr_completed) {
        setIdentityData({ full_name: data.full_name || '', birth_place: data.birth_place || '', birth_date: data.birth_date || '', marital_status: data.marital_status || '', kecamatan: data.kecamatan || '', alamat: data.alamat || '' });
        setOcrIdentityLoaded(true);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [section, customer.id]);
  function previewFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileLabel(`Foto baru siap disimpan (${file.name}). Klik "Simpan perubahan".`);
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setProfileMessage('');
    try {
      const result = await authApi.updateProfile(new FormData(event.currentTarget));
      onSave(result.data);
      setIdentityData((current) => ({ ...current, ...result.data }));
      if (result.data.profile_photo) { setPreview(assetUrl(result.data.profile_photo)); setFileLabel('Foto profil tersimpan.'); }
      setProfileMessage('Profil tersimpan.');
    } catch (error) { setProfileMessage(error.message); }
    finally { setBusy(false); }
  }
  async function sendPhoneCode(event) {
    event.preventDefault(); setOtpBusy(true); setPhoneMessage('');
    try {
      const result = await authApi.sendOtp(newPhone);
      setOtpSent(true); setDevOtp(result.dev_otp || ''); setPhoneMessage(result.message);
    } catch (error) { setPhoneMessage(error.message); }
    finally { setOtpBusy(false); }
  }
  async function verifyPhoneCode(event) {
    event.preventDefault(); setOtpBusy(true); setPhoneMessage('');
    try {
      const result = await authApi.verifyOtp(otp);
      onSave(result.data); setNewPhone(''); setOtp(''); setOtpSent(false); setDevOtp(''); setChangePhoneOpen(false);
      setPhoneMessage('Nomor WhatsApp berhasil disimpan dan diverifikasi.');
    } catch (error) { setPhoneMessage(error.message); }
    finally { setOtpBusy(false); }
  }
  return <>
    {section !== 'contact' && <form className={`form-card account-form-card profile-editor-card ${section === 'personal' ? 'is-personal' : ''}`} onSubmit={submit} encType="multipart/form-data">
      <p>{ocrIdentityLoaded ? 'Data diri mengikuti hasil OCR e-KTP yang telah Anda periksa.' : 'Lengkapi data diri Anda. Setelah OCR e-KTP selesai, data identitas akan mengikuti hasil yang tersimpan.'}</p>
      <label className="profile-upload-card" htmlFor="profilePhotoUpload"><input id="profilePhotoUpload" className="profile-photo-input-hidden" type="file" name="profile_photo" accept="image/jpeg,image/png,image/webp" onChange={previewFile} /><span className="profile-upload-avatar-wrap">{preview ? <img className="profile-photo-preview" src={preview} alt="Foto profil Anda" /> : <span className="profile-photo-preview profile-photo-placeholder"><i className="fa-regular fa-user" /></span>}<span className="profile-avatar-badge" aria-hidden="true"><i className="fa-solid fa-camera" /></span></span><span className="profile-upload-info"><b>Ubah Foto Profil</b><small>{fileLabel}</small><span className="profile-upload-cta"><i className="fa-solid fa-cloud-arrow-up" /> Pilih Foto Baru</span></span></label>
      <div className="profile-form-section"><div className="profile-form-section-heading"><span><i className="fa-regular fa-user" /></span><div><b>Data diri</b><small>Informasi dasar untuk melengkapi profil Anda.</small></div></div>
      <label>Nama lengkap<input name="full_name" value={identityData.full_name} onChange={(event) => setIdentityData((current) => ({ ...current, full_name: event.target.value }))} required maxLength="120" /></label>
      <label>Email<input name="email" type="email" autoComplete="email" defaultValue={customer.email || ''} maxLength="120" placeholder="nama@email.com" /></label>
      {section === 'personal' && <label>Nomor WhatsApp<input type="tel" value={customer.phone || 'Belum ditambahkan'} readOnly disabled /><small>Untuk mengganti nomor, buka menu Keamanan Akun.</small></label>}
      <label>Tempat lahir<input name="birth_place" value={identityData.birth_place} onChange={(event) => setIdentityData((current) => ({ ...current, birth_place: event.target.value }))} maxLength="80" /></label>
      <label>Tanggal lahir<input name="birth_date" type="date" value={identityData.birth_date} onChange={(event) => setIdentityData((current) => ({ ...current, birth_date: event.target.value }))} /></label>
      <label>Status perkawinan<select name="marital_status" value={identityData.marital_status} onChange={(event) => setIdentityData((current) => ({ ...current, marital_status: event.target.value }))}><option value="">Pilih (opsional)</option><option value="Belum Kawin">Belum kawin</option><option value="Kawin">Kawin</option><option value="Cerai Hidup">Cerai hidup</option><option value="Cerai Mati">Cerai mati</option></select></label>
      </div><div className="profile-form-section"><div className="profile-form-section-heading"><span><i className="fa-solid fa-location-dot" /></span><div><b>Alamat</b><small>Lengkapi area dan alamat tempat tinggal Anda.</small></div></div>
      <label>Kecamatan<input name="kecamatan" value={identityData.kecamatan} onChange={(event) => setIdentityData((current) => ({ ...current, kecamatan: event.target.value }))} maxLength="60" /></label>
      <label>Alamat lengkap<textarea name="alamat" value={identityData.alamat} onChange={(event) => setIdentityData((current) => ({ ...current, alamat: event.target.value }))} maxLength="255" rows="3" /></label>
      </div><div className="profile-form-section profile-account-section"><div className="profile-form-section-heading"><span><i className="fa-solid fa-at" /></span><div><b>Akun</b><small>Username digunakan untuk masuk dan tidak dapat diubah.</small></div></div>
      <label>Username<input value={customer.username} disabled readOnly /></label>
      </div>
      {profileMessage && <p className={profileMessage === 'Profil tersimpan.' ? 'notice notice-success' : 'form-error'} role="status">{profileMessage}</p>}
      <button className="button button-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan perubahan'}</button>
    </form>}
    {section !== 'profile' && section !== 'personal' && customer.role !== 'admin' && <details className="form-card account-form-card account-wa-change-card">
      <summary className="account-wa-dropdown-summary"><span className="account-card-icon light"><i className="fa-brands fa-whatsapp" /></span><span className="account-wa-dropdown-title"><b>Nomor WhatsApp</b><small>{customer.wa_verified ? 'Nomor sudah terverifikasi' : 'Verifikasi nomor untuk mengaktifkan booking'}</small></span><i className="fa-solid fa-chevron-down account-wa-dropdown-chevron" /></summary>
      <div className="account-wa-dropdown-content">
      <div className="account-wa-current"><div className="account-wa-current-copy"><span>Nomor terdaftar</span><b>{customer.phone || 'Belum ditambahkan'}</b></div><span className={`account-wa-status ${customer.wa_verified ? 'is-verified' : ''}`}><i className={`fa-solid ${customer.wa_verified ? 'fa-circle-check' : 'fa-circle-exclamation'}`} />{customer.wa_verified ? 'Terverifikasi' : 'Belum terverifikasi'}</span></div>
      {!changePhoneOpen ? <button className="button button-light-blue" type="button" onClick={() => { setChangePhoneOpen(true); setNewPhone(customer.wa_verified ? '' : customer.phone || ''); setPhoneMessage(''); }}>Ganti nomor WhatsApp</button> : <>
        <form className="flow-form account-wa-change-form" onSubmit={sendPhoneCode}><label>Nomor WhatsApp baru<input type="tel" inputMode="tel" autoComplete="tel" required value={newPhone} onChange={(event) => setNewPhone(event.target.value)} placeholder="08xxxxxxxxxx" /></label><button className="button button-primary" disabled={otpBusy}>{otpBusy ? 'Mengirim...' : 'Kirim kode OTP'}</button></form>
        {otpSent && <form className="flow-form account-wa-change-form" onSubmit={verifyPhoneCode}><label>Kode OTP<input required inputMode="numeric" maxLength="6" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 digit kode" /></label><button className="button button-primary" disabled={otpBusy}>{otpBusy ? 'Memverifikasi...' : 'Verifikasi dan simpan nomor'}</button></form>}
        {devOtp && <p className="notice-box">Kode simulasi lokal: <b>{devOtp}</b></p>}
        <button className="button button-quiet" type="button" onClick={() => { setChangePhoneOpen(false); setOtpSent(false); setOtp(''); setDevOtp(''); setPhoneMessage(''); }}>Batal</button>
      </>}
      {phoneMessage && <p className={phoneMessage.includes('berhasil') ? 'notice notice-success' : 'notice-box'} role="status">{phoneMessage}</p>}
      </div>
    </details>}
  </>;
}


