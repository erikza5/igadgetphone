/* Page module loaded on demand by the route. */
import * as runtime from '../runtime.jsx';
const { React, createPortal, createContext, createRoot, useContext, useEffect, useMemo, useRef, useState, adminApi, apiUrl, assetUrl, authApi, bookingApi, getCatalog, notificationApi, paymentApi, rupiah, DialogProvider, useAppDialog, installLanguageSupport, logoLight, logoDark, ktpExampleWrong, ktpExampleCorrect, homeBanner, homeBannerTwo, homeBannerThree, heroFrames, CustomSelect, DisclosureMotion, Brand, AdminSessionProvider, SiteChrome, SiteShell, NotificationCenter, LoadingState, RentalTimer, booking_status, UnitEditor, PromoEditor, CookieConsent, App, DEV, routeHref, AdminSessionContext, loadKycFaceApi, loadKycOcr } = runtime;

function KycCamera({ mode, onClose, onCapture }) {
  const videoRef = useRef(null);
  const captureRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState(mode === 'selfie' ? 'Menyiapkan selfie…' : 'Posisikan e-KTP di bingkai.');
  const [error, setError] = useState('');
  const [livePassed, setLivePassed] = useState(false);
  useEffect(() => {
    let active = true;
    let stream;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const withTimeout = (promise, ms, message) => new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error(message)), ms);
      Promise.resolve(promise).then((value) => { window.clearTimeout(timeout); resolve(value); }, (error) => { window.clearTimeout(timeout); reject(error); });
    });
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Gunakan HTTPS atau localhost dan izinkan kamera.');
        const cameraRequest = navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: mode === 'ktp' ? 'environment' : 'user' }, width: { ideal: mode === 'ktp' ? 1920 : 640 }, height: { ideal: mode === 'ktp' ? 1440 : 480 } }, audio: false });
        let cameraRequestAbandoned = false;
        cameraRequest.then((lateStream) => { if (cameraRequestAbandoned || !active) lateStream.getTracks().forEach((track) => track.stop()); }).catch(() => {});
        stream = await withTimeout(cameraRequest.catch((error) => { throw error; }).then((value) => value), 20000, 'Permintaan kamera terlalu lama. Periksa izin kamera browser, lalu coba buka kamera lagi.').catch((error) => { cameraRequestAbandoned = true; throw error; });
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        const video = videoRef.current;
        if (!video) throw new Error('Tampilan kamera belum siap. Tutup lalu buka kamera kembali.');
        video.srcObject = stream;
        await withTimeout(video.play(), 10000, 'Kamera tidak merespons. Tutup kamera lalu coba lagi.');
        if (!video.videoWidth) {
          await new Promise((resolve, reject) => {
            const cleanup = () => {
              window.clearTimeout(timeout);
              video.removeEventListener('loadedmetadata', checkReady);
              video.removeEventListener('loadeddata', checkReady);
              video.removeEventListener('error', fail);
            };
            const checkReady = () => {
              if (!video.videoWidth) return;
              cleanup();
              resolve();
            };
            const fail = () => { cleanup(); reject(new Error('Kamera tidak menghasilkan gambar. Tutup lalu buka kembali kamera.')); };
            const timeout = window.setTimeout(fail, 10000);
            video.addEventListener('loadedmetadata', checkReady);
            video.addEventListener('loadeddata', checkReady);
            video.addEventListener('error', fail);
            checkReady();
          });
        }
        if (!active) return;
        setReady(true);
        if (mode !== 'selfie') return;
        try {
          setStatus('Memuat model deteksi wajah lokal…');
          const api = await loadKycFaceApi(false);
          if (!active) return;
          setStatus('Mencari wajah…');
          let phase = 'center'; let phaseStartedAt = Date.now(); let baseline = 0; let baselineY = 0; let centerCount = 0; let openEyeBaseline = 0; let blinkDetected = false; let movementDetected = false; let stillCount = 0; let lastFaceAt = Date.now(); let lastSsdAt = 0; let lastEnhancedAt = 0;
          const enhancementCanvas = document.createElement('canvas');
          const enhancementContext = enhancementCanvas.getContext('2d', { willReadFrequently: true });
          const distance2d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
          const eyeRatio = (points, start) => {
            const width = distance2d(points[start], points[start + 3]);
            return width ? (distance2d(points[start + 1], points[start + 5]) + distance2d(points[start + 2], points[start + 4])) / (2 * width) : 0;
          };
          while (active && phase !== 'countdown') {
            await wait(80);
            if (!active || videoRef.current?.readyState < 2) continue;
            const video = videoRef.current;
            let detections = await api.detectAllFaces(video, new api.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.12 })).withFaceLandmarks();
            // Retry missed frames with a mild brightness/contrast lift, then use
            // SSD MobileNet as a slower fallback. The captured selfie stays untouched.
            if (!detections.length && enhancementContext && Date.now() - lastEnhancedAt > 600) {
              lastEnhancedAt = Date.now();
              const scale = Math.min(1, 640 / video.videoWidth, 480 / video.videoHeight);
              const enhancedWidth = Math.max(1, Math.round(video.videoWidth * scale));
              const enhancedHeight = Math.max(1, Math.round(video.videoHeight * scale));
              if (enhancementCanvas.width !== enhancedWidth || enhancementCanvas.height !== enhancedHeight) {
                enhancementCanvas.width = enhancedWidth;
                enhancementCanvas.height = enhancedHeight;
              }
              enhancementContext.filter = 'brightness(1.2) contrast(1.12)';
              enhancementContext.drawImage(video, 0, 0, enhancementCanvas.width, enhancementCanvas.height);
              enhancementContext.filter = 'none';
              detections = await api.detectAllFaces(enhancementCanvas, new api.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.1 })).withFaceLandmarks();
            }
            if (!detections.length && Date.now() - lastFaceAt > 4000 && Date.now() - lastSsdAt > 5000) {
              lastSsdAt = Date.now();
              await loadKycFaceApi(false, true);
              detections = await api.detectAllFaces(video, new api.SsdMobilenetv1Options({ minConfidence: 0.15, maxResults: 3 })).withFaceLandmarks();
            }
            if (!active) break;
            if (detections.length !== 1) {
              if (!detections.length && Date.now() - lastFaceAt > 15000) throw new Error('Wajah belum dapat dibaca kamera. Pastikan seluruh wajah terlihat di bingkai, lalu tutup dan ulangi pemeriksaan.');
              setStatus(detections.length ? 'Pastikan hanya satu wajah terlihat.' : 'Mencari wajah…'); continue;
            }
            lastFaceAt = Date.now();
            const face = detections[0];
            const centerX = (face.detection.box.x + face.detection.box.width / 2) / video.videoWidth;
            const centerY = (face.detection.box.y + face.detection.box.height / 2) / video.videoHeight;
            const isCentered = centerX > 0.2 && centerX < 0.8 && centerY > 0.15 && centerY < 0.85;
            if (!isCentered) { centerCount = 0; setStatus('Geser wajah ke tengah bingkai.'); continue; }
            const points = face.landmarks.positions;
            const eyesOpen = (eyeRatio(points, 36) + eyeRatio(points, 42)) / 2;
            if (phase === 'center') {
              baseline = (baseline * centerCount + centerX) / (centerCount + 1);
              baselineY = (baselineY * centerCount + centerY) / (centerCount + 1);
              openEyeBaseline = (openEyeBaseline * centerCount + eyesOpen) / (centerCount + 1);
              centerCount += 1;
              setStatus('Posisikan wajah di tengah dan tatap kamera.');
              if (centerCount >= 3) { phase = 'blink'; phaseStartedAt = Date.now(); setStatus('Kedipkan mata satu kali.'); }
            } else if (phase === 'blink') {
              if (openEyeBaseline > 0.08 && eyesOpen < openEyeBaseline * 0.68) { phase = 'blink-open'; phaseStartedAt = Date.now(); blinkDetected = true; setStatus('Bagus. Buka mata dan tatap kamera.'); }
              else if (Date.now() - phaseStartedAt > 2500) { phase = 'move'; phaseStartedAt = Date.now(); setStatus('Gerakkan kepala sedikit ke samping.'); }
            } else if (phase === 'blink-open') {
              if (eyesOpen > openEyeBaseline * 0.82) { phase = 'still'; phaseStartedAt = Date.now(); setStatus('Diam dan tatap kamera.'); }
              else if (Date.now() - phaseStartedAt > 2500) { phase = 'still'; phaseStartedAt = Date.now(); setStatus('Wajah terdeteksi. Tahan posisi sebentar.'); }
            } else if (phase === 'move') {
              if (Math.abs(centerX - baseline) > 0.055 && Math.abs(centerY - baselineY) < 0.1) { phase = 'return'; phaseStartedAt = Date.now(); setStatus('Gerakan terdeteksi. Kembali ke tengah.'); }
              else if (Date.now() - phaseStartedAt > 6000) { phaseStartedAt = Date.now(); setStatus('Gerakkan kepala sedikit lebih jauh ke samping.'); }
            } else if (phase === 'return') {
              if (Math.abs(centerX - baseline) < 0.04 && Math.abs(centerY - baselineY) < 0.07) { phase = 'still'; phaseStartedAt = Date.now(); movementDetected = true; setStatus('Gerakan terdeteksi. Tatap kamera.'); }
              else if (Date.now() - phaseStartedAt > 5000) { phase = 'move'; phaseStartedAt = Date.now(); setStatus('Kembali ke tengah, lalu gerakkan kepala ke samping.'); }
            } else if (phase === 'still') {
              const eyesStable = openEyeBaseline <= 0.08 || eyesOpen > openEyeBaseline * 0.65;
              if (eyesStable && Math.abs(centerX - baseline) < 0.07 && Math.abs(centerY - baselineY) < 0.08) stillCount += 1;
              else stillCount = 0;
              if (stillCount >= 5) { phase = 'countdown'; break; }
            }
          }
          if (active && phase === 'countdown') {
            for (const count of ['2', '1']) { setStatus(`Foto diambil dalam ${count}…`); await wait(700); if (!active) break; }
            if (active && (blinkDetected || movementDetected)) { setLivePassed(true); setStatus('Gerakan terverifikasi. Mengambil foto…'); captureRef.current?.(true); }
          }
        } catch (faceError) {
          if (active) { setError(`Pemeriksaan otomatis gagal: ${faceError.message || 'model wajah tidak dapat dijalankan.'}`); setStatus('Deteksi otomatis berhenti. Tutup kamera lalu coba lagi.'); }
        }
      } catch (cameraError) { if (active) { setReady(false); setError(cameraError.name === 'NotAllowedError' ? 'Izin kamera belum diberikan. Izinkan kamera untuk situs ini, lalu buka ulang kamera.' : cameraError.message || 'Kamera tidak tersedia.'); } }
    }
    start();
    return () => { active = false; stream?.getTracks().forEach((track) => track.stop()); };
  }, [mode]);
  async function capture(liveOverride = livePassed) {
    const video = videoRef.current;
    if (!video?.videoWidth) { setError('Kamera belum siap. Tunggu sampai pratinjau kamera terlihat, lalu coba lagi.'); return; }
    const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) { setError('Kamera tidak dapat mengambil gambar di perangkat ini.'); return; }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const encode = (quality) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    let blob = await encode(mode === 'ktp' ? 0.95 : 0.92);
    if (mode === 'ktp' && blob?.size > 7.5 * 1024 * 1024) blob = await encode(0.88);
    if (!blob) { setError('Foto tidak berhasil diambil. Coba lagi.'); return; }
    onCapture(new File([blob], `${mode === 'ktp' ? 'foto-ktp' : 'selfie'}-${Date.now()}.jpg`, { type: 'image/jpeg' }), mode, mode === 'selfie' && liveOverride);
  }
  captureRef.current = capture;
  return <section className={`kyc-camera-panel is-${mode}`} role="dialog" aria-modal="true" aria-label={mode === 'ktp' ? 'Kamera e-KTP' : 'Kamera selfie'}>
    <div className="kyc-camera-view"><video ref={videoRef} playsInline muted className={mode === 'selfie' ? 'is-mirrored' : ''}/><div className={`kyc-camera-guide guide-${mode}`} aria-hidden="true"><span/></div>{!ready && !error && <div className="kyc-camera-loading"><i className="fa-solid fa-spinner fa-spin"/> Membuka kamera…</div>}</div>
    <p className="kyc-camera-status" role="status">{status}</p>
    {error && <p className="notice-box" role="alert">{error}</p>}
    <div className="kyc-camera-actions"><button className="button button-quiet" type="button" onClick={onClose}>Tutup kamera</button>{mode === 'ktp' ? <button className="button button-primary" type="button" disabled={!ready} onClick={() => capture()}>Ambil foto e-KTP</button> : <span className="kyc-camera-auto"><i className={livePassed ? 'fa-solid fa-circle-check' : 'fa-solid fa-spinner fa-spin'}/>{livePassed ? 'Selfie tersimpan otomatis' : 'Pemeriksaan wajah otomatis'}</span>}</div>
  </section>;
}


function KycPage() {
  const [customer, setCustomer] = useState(null);
  const [kyc, setKyc] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [score, setScore] = useState(null);
  const [matching, setMatching] = useState(false);
  const [kycStep, setKycStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [ktpPreview, setKtpPreview] = useState('');
  const [selfiePreview, setSelfiePreview] = useState('');
  const [ktpFile, setKtpFile] = useState(null);
  const [ktpSaved, setKtpSaved] = useState(false);
  const [ktpSaving, setKtpSaving] = useState(false);
  const [selfieFile, setSelfieFile] = useState(null);
  const [cameraMode, setCameraMode] = useState('');
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrComplete, setOcrComplete] = useState(false);
  const [nikValue, setNikValue] = useState('');
  const [nameValue, setNameValue] = useState('');
  const [phoneValue, setPhoneValue] = useState('');
  const [birthPlaceValue, setBirthPlaceValue] = useState('');
  const [birthDateValue, setBirthDateValue] = useState('');
  const [maritalStatusValue, setMaritalStatusValue] = useState('');
  const [districtValue, setDistrictValue] = useState('');
  const [addressValue, setAddressValue] = useState('');
  const [livenessPassed, setLivenessPassed] = useState(false);
  const [consented, setConsented] = useState(false);
  const ktpSavePromiseRef = useRef(null);
  useEffect(() => {
    let active = true;
    Promise.all([authApi.current(), authApi.kycStatus()]).then(([account, result]) => {
      if (!active) return;
      setCustomer(account.data); setKyc(result.data); setNikValue(result.data.nik || ''); setNameValue(result.data.full_name || account.data.full_name || ''); setPhoneValue(result.data.phone || account.data.phone || ''); setBirthPlaceValue(result.data.birth_place || ''); setBirthDateValue(result.data.birth_date || ''); setMaritalStatusValue(result.data.marital_status || ''); setDistrictValue(result.data.kecamatan || ''); setAddressValue(result.data.alamat || ''); setLivenessPassed(false);
      setKycStep(result.data.draft_step === 'review' ? 4 : result.data.draft_step === 'selfie' ? 3 : result.data.draft_step === 'ocr' ? 2 : 1);
      setKtpSaved(!!result.data.has_ktp);
      setOcrComplete(!!result.data.ocr_completed); setConsented(!!result.data.kyc_consent_at);
      if (result.data.has_ktp && !['menunggu', 'terverifikasi'].includes(result.data.status_kyc)) {
        authApi.kycMedia('ktp').then(async (response) => {
          if (!response.ok) throw new Error('Foto e-KTP tersimpan, tetapi belum dapat dibuka.');
          const blob = await response.blob(); const file = new File([blob], 'foto-ktp-tersimpan.jpg', { type: blob.type || 'image/jpeg' });
          if (!active) return;
          setKtpFile(file); setKtpPreview(URL.createObjectURL(blob));
          if (!result.data.ocr_completed) processKtpOcr(file);
        }).catch((error) => { if (active) setMessage(error.message); });
      }
    }).catch((error) => { if (active) setMessage(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => () => { if (ktpPreview) URL.revokeObjectURL(ktpPreview); }, [ktpPreview]);
  useEffect(() => () => { if (selfiePreview) URL.revokeObjectURL(selfiePreview); }, [selfiePreview]);
  function extractKtpFields(text) {
    const normalized = text.toUpperCase().replace(/[OQ]/g, '0').replace(/[IL|]/g, '1');
    const nik = normalized.match(/\b\d{16}\b/)?.[0] || normalized.match(/NIK[^\d]*(\d[\d\s]{14,22})/i)?.[1]?.replace(/\D/g, '').slice(0,16) || '';
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const valueAfter = (pattern) => {
      const index = lines.findIndex((line) => pattern.test(line));
      if (index < 0) return '';
      const inline = lines[index].replace(pattern, '').replace(/^\s*[:.\-]?\s*/, '').trim();
      return inline || lines[index + 1] || '';
    };
    const nameLine = lines.findIndex((line) => /^NAMA\s*[:.]?/i.test(line));
    const name = nameLine >= 0 ? (lines[nameLine].replace(/^NAMA\s*[:.]?\s*/i, '').trim() || lines[nameLine + 1] || '') : '';
    if (nik) setNikValue(nik);
    if (name) setNameValue(name.replace(/[^\p{L}\s.'-]/gu, '').trim().slice(0,120));
    const birth = valueAfter(/TEMPAT\s*[/|]?\s*TGL\s*LAHIR\s*[:.]?/i);
    if (birth) {
      const dateMatch = birth.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
      const city = birth.replace(/\d{1,2}[./-]\d{1,2}[./-]\d{4}/, '').replace(/[,:-]+$/, '').trim();
      if (city) setBirthPlaceValue(city.slice(0,80));
      if (dateMatch) {
        const isoDate = `${dateMatch[3]}-${dateMatch[2].padStart(2,'0')}-${dateMatch[1].padStart(2,'0')}`;
        const parsedDate = new Date(`${isoDate}T00:00:00Z`);
        if (!Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0,10) === isoDate) setBirthDateValue(isoDate);
      }
    }
    const district = valueAfter(/KECAMATAN\s*[:.]?/i);
    if (district) setDistrictValue(district.slice(0,60));
    const address = valueAfter(/ALAMAT\s*[:.]?/i);
    if (address) setAddressValue(address.slice(0,255));
    const marital = valueAfter(/STATUS\s*PERKAWINAN\s*[:.]?/i);
    if (marital) setMaritalStatusValue(marital.slice(0,30));
  }
  async function processKtpOcr(file) {
    setOcrStatus('Membaca teks e-KTP…'); setOcrText(''); setOcrComplete(false);
    let worker;
    try {
      const tesseract = await loadKycOcr();
      const configs = [
        { langPath: 'https://tessdata.projectnaptha.com/4.0.0_fast', workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js', corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.1', gzip: true },
        { langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/ind@1.0.0/4.0.0_best_int', workerPath: 'https://unpkg.com/tesseract.js@6.0.1/dist/worker.min.js', corePath: 'https://unpkg.com/tesseract.js-core@6.0.1', gzip: true },
      ];
      let result; let lastError;
      for (const config of configs) {
        try {
          worker = await tesseract.createWorker('ind', 1, config);
          result = await worker.recognize(file);
          break;
        } catch (error) {
          lastError = error;
          try { await worker?.terminate(); } catch {}
          worker = null;
        }
      }
      if (!result) throw lastError || new Error('Layanan OCR tidak merespons.');
      setOcrText(result.data.text || ''); extractKtpFields(result.data.text || '');
      setOcrComplete(true);
      setOcrStatus('Hasil OCR sudah dimasukkan sebagai saran. Cocokkan lagi dengan e-KTP sebelum mengirim.');
    } catch (error) { setOcrStatus(`OCR gagal: ${error.message || 'layanan tidak dapat dimuat.'} Isi data secara manual atau coba lagi.`); }
    finally { try { await worker?.terminate(); } catch {} }
  }
  async function persistKtpDraft(file) {
    const pendingSave = ktpSavePromiseRef.current;
    if (pendingSave) {
      if (pendingSave.file === file) return pendingSave.promise;
      return pendingSave.promise.catch(() => {}).then(() => persistKtpDraft(file));
    }
    const data = new FormData(); data.set('stage', 'ktp'); data.set('ktp_file', file);
    setKtpSaving(true); setKtpSaved(false);
    const savePromise = authApi.saveKycDraft(data)
      .then((result) => { setKyc((current) => ({ ...current, ...result.data })); setKtpSaved(true); return result; })
      .catch((error) => { setKtpSaved(false); throw error; })
      .finally(() => { if (ktpSavePromiseRef.current?.promise === savePromise) { ktpSavePromiseRef.current = null; setKtpSaving(false); } });
    ktpSavePromiseRef.current = { file, promise: savePromise };
    return savePromise;
  }
  async function calculateFaceScore(ktp, selfie) {
    const api = await loadKycFaceApi(true);
    const inspectFace = async (file, label) => {
      if (!file?.type?.startsWith('image/')) throw new Error(`${label}: berkas gambar tidak tersedia.`);
      const source = URL.createObjectURL(file);
      try {
        const image = new Image(); image.src = source;
        await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error(`${label}: foto tidak dapat dibaca.`)); });
        if (image.naturalWidth < 320 || image.naturalHeight < 240) throw new Error(`${label}: resolusi foto terlalu rendah.`);
        const results = await api.detectAllFaces(image, new api.SsdMobilenetv1Options({ minConfidence: 0.2, maxResults: 3 }))
          .withFaceLandmarks().withFaceDescriptors();
        if (results.length !== 1) throw new Error(`${label}: sistem harus mendeteksi tepat satu wajah. Pastikan foto jelas dan hanya menampilkan satu orang.`);
        const face = results[0];
        if (face.detection.box.width < 20 || face.detection.box.height < 20) throw new Error(`${label}: wajah terlalu kecil atau buram untuk dihitung.`);
        return face.descriptor;
      } finally { URL.revokeObjectURL(source); }
    };
    const [a, b] = await Promise.all([inspectFace(ktp, 'Foto e-KTP'), inspectFace(selfie, 'Selfie')]);
    const distance = api.euclideanDistance(a, b);
    return Math.round(Math.max(0, Math.min(100, (1 - distance / 0.6) * 100)) * 100) / 100;
  }
  async function onCameraCapture(file, mode, live) {
    const preview = URL.createObjectURL(file);
    if (mode === 'ktp') {
      setKtpFile(file); setKtpPreview(preview); setKtpSaved(false); setSelfieFile(null); setSelfiePreview(''); setLivenessPassed(false); setScore(null); setKycStep(2); setCameraMode(''); setMessage('Menyimpan foto e-KTP...');
      try { await persistKtpDraft(file); setMessage('Foto e-KTP tersimpan. Membaca teks kartu...'); processKtpOcr(file); }
      catch (error) { setMessage(`Foto e-KTP belum tersimpan ke server: ${error.message} Ambil ulang atau buka kembali kamera untuk mencoba lagi.`); }
    }
    else {
      setSelfieFile(file); setSelfiePreview(preview); setLivenessPassed(Boolean(live)); setScore(null); setKycStep(4); setCameraMode(''); setBusy(true); setMessage('Menghitung indikator kecocokan wajah...');
      try {
        if (!live) throw new Error('Gerakan wajah belum terverifikasi. Ulangi tantangan selfie otomatis.');
        if (!ktpFile) throw new Error('Foto e-KTP tidak tersedia. Ambil ulang foto e-KTP sebelum selfie.');
        const faceScore = await calculateFaceScore(ktpFile, file);
        setScore(faceScore);
        const data = new FormData(); data.set('stage', 'selfie'); data.set('selfie_file', file); data.set('liveness_passed', live ? 'true' : 'false'); data.set('manual_review', live ? 'false' : 'true');
        data.set('face_score', String(faceScore));
        data.set('nik', nikValue); data.set('full_name', nameValue); data.set('phone', phoneValue); data.set('birth_place', birthPlaceValue); data.set('birth_date', birthDateValue); data.set('marital_status', maritalStatusValue); data.set('kecamatan', districtValue); data.set('alamat', addressValue);
        setMessage('Pemeriksaan selesai. Mengirim selfie dan indikator ke admin...');
        const result = await authApi.saveKycDraft(data); setCustomer(result.data); setKyc((current) => ({ ...current, ...result.data })); setMessage('Pengajuan terkirim. Menunggu pemeriksaan admin kurang dari 24 jam.');
      } catch (error) { setMessage(`Selfie belum terkirim: ${error.message} Foto tetap tersimpan di perangkat ini. Gunakan tombol kirim ulang untuk mencoba lagi.`); }
      finally { setBusy(false); }
    }
  }
  async function continueFromOcr() {
    if (!ktpFile) { setMessage('Ambil foto e-KTP terlebih dahulu.'); return; }
    if (nikValue.length !== 16 || !nameValue.trim() || !phoneValue.trim() || !districtValue.trim() || !addressValue.trim()) { setMessage('Periksa NIK, nama, nomor WhatsApp, kecamatan, dan alamat terlebih dahulu.'); return; }
    if (!consented) { setMessage('Setujui pemrosesan data identitas untuk menyimpan dan melanjutkan.'); return; }
    setBusy(true); setMessage('Menyimpan hasil OCR dan data yang sudah diperiksa...');
    try {
      if (!ktpSaved) { setMessage('Menyimpan foto e-KTP terlebih dahulu...'); await persistKtpDraft(ktpFile); }
      const data = new FormData(); data.set('stage', 'ocr'); data.set('kyc_consent', 'true'); data.set('nik', nikValue); data.set('full_name', nameValue); data.set('phone', phoneValue); data.set('birth_place', birthPlaceValue); data.set('birth_date', birthDateValue); data.set('marital_status', maritalStatusValue); data.set('kecamatan', districtValue); data.set('alamat', addressValue);
      let result;
      try { result = await authApi.saveKycDraft(data); }
      catch (error) {
        if (!/simpan foto e-ktp terlebih dahulu/i.test(error.message)) throw error;
        setMessage('Foto e-KTP belum terbaca server. Menyimpan ulang sebelum melanjutkan...');
        await persistKtpDraft(ktpFile);
        result = await authApi.saveKycDraft(data);
      }
      setKyc((current) => ({ ...current, ...result.data })); setMessage('Data tersimpan otomatis.'); setKycStep(3);
    } catch (error) { setMessage(`Data belum tersimpan: ${error.message}`); }
    finally { setBusy(false); }
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      if (kycStep !== 4 || !ktpFile || !selfieFile || !livenessPassed) throw new Error('Selesaikan foto e-KTP, OCR, tantangan selfie, dan pencocokan sesuai urutan.');
      if (score === null) throw new Error('Jalankan pemeriksaan awal wajah sebelum mengirim pengajuan.');
      const data = new FormData(event.currentTarget);
      if (!ktpFile || !selfieFile) throw new Error('Ambil foto e-KTP dan selfie menggunakan kamera sebelum mengirim.');
      data.set('ktp_file', ktpFile);
      data.set('selfie_file', selfieFile);
      data.set('liveness_passed', livenessPassed ? 'true' : 'false');
      data.set('ocr_completed', ocrComplete ? 'true' : 'false');
      data.set('birth_place', birthPlaceValue);
      data.set('birth_date', birthDateValue);
      data.set('marital_status', maritalStatusValue);
      data.set('nik', nikValue); data.set('full_name', nameValue); data.set('phone', phoneValue);
      data.set('kecamatan', districtValue); data.set('alamat', addressValue);
      if (!data.get('kyc_consent')) throw new Error('Setujui pemrosesan foto sebelum mengirim.');
      data.set('face_score', score === null ? '' : String(score));
      const result = await authApi.submitKyc(data); setCustomer(result.data); setKyc((current) => ({ ...current, ...result.data })); setMessage(result.message);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function compareFaces() {
    if (kycStep !== 4 || !ktpFile || !selfieFile || !livenessPassed) return;
    setMatching(true); setMessage(''); setScore(null);
    try {
      const api = await loadKycFaceApi(true);
      const inspectFace = async (file, label) => {
        if (!file.type.startsWith('image/')) throw new Error(`${label}: pilih berkas gambar yang valid.`);
        const source = URL.createObjectURL(file);
        try {
          const image = new Image(); image.src = source;
          await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
          if (image.naturalWidth < 320 || image.naturalHeight < 240) throw new Error(`${label}: resolusi foto terlalu rendah. Gunakan foto yang lebih besar dan tajam.`);
          const results = await api.detectAllFaces(image, new api.SsdMobilenetv1Options({ minConfidence: 0.4 }))
            .withFaceLandmarks().withFaceDescriptors();
          if (results.length === 0) throw new Error(`${label}: wajah tidak terdeteksi. Pastikan wajah terlihat jelas dan foto tidak buram.`);
          if (results.length > 1) throw new Error(`${label}: terdeteksi ${results.length} wajah. Gunakan foto yang hanya menampilkan satu orang.`);
          const face = results[0];
          const box = face.detection.box;
          if (box.width < 40 || box.height < 40) throw new Error(`${label}: wajah terlalu kecil untuk dibaca. Ambil ulang dengan wajah atau foto e-KTP lebih dekat dan tajam.`);
          if (face.detection.score < 0.4) throw new Error(`${label}: kualitas deteksi wajah rendah. Ambil foto dengan pencahayaan merata.`);
          return face.descriptor;
        } finally { URL.revokeObjectURL(source); }
      };
      const [a,b] = await Promise.all([inspectFace(ktpFile, 'Foto e-KTP'), inspectFace(selfieFile, 'Selfie')]);
      const distance = api.euclideanDistance(a,b);
      // FaceMatcher's conventional 0.6 distance is used only to produce a
      // readable review indicator; it is not a probability or an approval rule.
      const value = Math.round(Math.max(0, Math.min(100, (1 - distance / 0.6) * 100)) * 100) / 100;
      setScore(value);
      setMessage(value > 0
        ? `Pemeriksaan awal selesai. Jarak wajah ${distance.toFixed(3)}; indikator kecocokan ${value}%. Hasil akhir tetap diperiksa admin.`
        : `Pemeriksaan otomatis belum menemukan kecocokan yang meyakinkan. Anda tetap dapat mengirim foto untuk ditinjau manual oleh admin.`);
    } catch (error) {
      const reason = error.message || 'Pemeriksaan wajah gagal.';
      if (/fetch|network|load model|wajah tidak terdeteksi|wajah terlalu kecil|kualitas deteksi wajah rendah/i.test(reason)) {
        setScore(0);
        setMessage(`${reason} Anda tetap dapat mengirim dokumen untuk diperiksa manual oleh admin.`);
      } else setMessage(reason);
    }
    finally { setMatching(false); }
  }
  if (loading) return <SiteShell view="account"><main className="flow-page kyc-page"><section className="flow-card kyc-card"><div className="kyc-card-top"><a className="kyc-back-link" href={routeHref('booking')}><i className="fa-solid fa-arrow-left"/>Kembali ke Booking</a><div className="kyc-card-title"><b>Verifikasi identitas</b><small>Menyiapkan langkah verifikasi</small></div></div><LoadingState label="Memuat verifikasi identitas" variant="form" /></section></main></SiteShell>;
  if (!customer) return <SiteShell view="account"><main className="flow-page kyc-page"><section className="flow-card kyc-card"><div className="kyc-card-top"><a className="kyc-back-link" href={routeHref('booking')}><i className="fa-solid fa-arrow-left"/>Kembali ke Booking</a><div className="kyc-card-title"><b>Verifikasi identitas</b><small>Masuk untuk melanjutkan</small></div></div><h1>Masuk untuk verifikasi identitas.</h1><a className="button button-dark" href={routeHref('login')}>Masuk</a><p>{message}</p></section></main></SiteShell>;
  const status = kyc?.status_kyc || customer.status_kyc || 'belum';
  const canSubmit = status === 'belum' || status === 'ditolak';
  const statusCopy = status === 'terverifikasi'
    ? ['Terverifikasi', 'Identitas Anda sudah diperiksa dan dapat digunakan untuk mengajukan booking.']
    : status === 'menunggu'
      ? ['Menunggu pemeriksaan', 'Dokumen sudah diterima. Admin akan meninjau data dan foto Anda dalam waktu kurang dari 24 jam.']
      : status === 'ditolak'
        ? ['Perlu diperbaiki', kyc?.catatan_kyc || 'Periksa kembali data dan foto, lalu kirim ulang pengajuan.']
        : ['Belum diverifikasi', 'Foto e-KTP dan selfie diambil langsung dari kamera. Hasil OCR dapat keliru, jadi periksa kembali datanya.'];
  const verifyStep = kycStep;
  return <SiteShell view="account"><main className="flow-page kyc-page"><section className="flow-card kyc-card"><div className="kyc-card-top"><a className="kyc-back-link" href={routeHref('booking')}><i className="fa-solid fa-arrow-left"/>Kembali ke Booking</a><div className="kyc-card-title"><b>Verifikasi identitas</b><small>Langkah {Math.min(verifyStep, 4)} dari 4</small></div></div>
    {!canSubmit && <div className={'kyc-status-card is-' + status}><span className="kyc-status-icon"><i className={'fa-solid ' + (status === 'terverifikasi' ? 'fa-circle-check' : status === 'ditolak' ? 'fa-circle-exclamation' : 'fa-clock')}/></span><div><b>{statusCopy[0]}</b><p>{statusCopy[1]}</p></div></div>}
    {canSubmit && <ol className="kyc-progress" aria-label="Tahapan verifikasi"><li className={verifyStep > 1 ? 'is-done' : 'is-active'}><span>{verifyStep > 1 ? <i className="fa-solid fa-check"/> : '1'}</span><b>Foto e-KTP</b></li><li className={verifyStep > 2 ? 'is-done' : verifyStep === 2 ? 'is-active' : ''}><span>{verifyStep > 2 ? <i className="fa-solid fa-check"/> : '2'}</span><b>OCR</b></li><li className={verifyStep > 3 ? 'is-done' : verifyStep === 3 ? 'is-active' : ''}><span>{verifyStep > 3 ? <i className="fa-solid fa-check"/> : '3'}</span><b>Selfie</b></li><li className={verifyStep > 4 ? 'is-done' : verifyStep === 4 ? 'is-active' : ''}><span>{verifyStep > 4 ? <i className="fa-solid fa-check"/> : '4'}</span><b>Terkirim</b></li></ol>}
    {canSubmit && <form className="flow-form kyc-form" onSubmit={(event) => event.preventDefault()} encType="multipart/form-data" noValidate>
      {kycStep === 1 && <section className="kyc-section kyc-step-panel"><div className="kyc-section-heading"><span>01</span><div><b>Foto e-KTP</b><small>Ambil foto kartu asli sebelum melanjutkan.</small></div></div><div className="kyc-example-images"><figure className="kyc-example-card is-wrong"><b className="kyc-example-label">Salah</b><img src={ktpExampleWrong} alt="Contoh foto e-KTP miring dengan pantulan cahaya"/><figcaption><b>Hindari</b><span>Kartu miring, terpotong, silau, atau buram.</span></figcaption></figure><figure className="kyc-example-card is-correct"><b className="kyc-example-label">Benar</b><img src={ktpExampleCorrect} alt="Contoh foto e-KTP lurus di dalam bingkai kamera"/><figcaption><b>Pastikan</b><span>Seluruh kartu masuk bingkai dan terlihat jelas.</span></figcaption></figure></div><div className="kyc-capture-preview">{ktpPreview ? <img src={ktpPreview} alt="Foto e-KTP yang diambil"/> : <span><i className="fa-regular fa-id-card"/><b>Foto belum diambil</b><small>Kamera belakang akan terbuka dalam tampilan penuh.</small></span>}</div><button className="button button-primary kyc-step-primary" type="button" onClick={() => {setMessage('');setCameraMode('ktp')}}>{ktpPreview ? 'Ambil ulang foto e-KTP' : 'Buka kamera e-KTP'}</button>{cameraMode === 'ktp' && <KycCamera mode="ktp" onClose={() => setCameraMode('')} onCapture={onCameraCapture}/>}</section>}
      {kycStep === 2 && <section className="kyc-section kyc-step-panel"><div className="kyc-section-heading"><span>02</span><div><b>OCR dan konfirmasi data</b><small>Periksa hasil baca dan koreksi agar sama persis dengan e-KTP.</small></div></div><div className={ocrComplete ? 'kyc-ocr-result is-complete' : 'kyc-ocr-result is-pending'}><b><i className={ocrComplete ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-exclamation'}/> {ocrComplete ? 'Pembacaan selesai' : 'OCR belum selesai'}</b><p>{ocrStatus || 'Hasil OCR hanya saran. Jika ada data yang belum terbaca, isi atau koreksi secara manual sebelum melanjutkan.'}</p>{ocrText && <details><summary>Lihat teks OCR asli</summary><pre>{ocrText}</pre></details>}{!ocrComplete && ktpFile && <button className="small-button" type="button" onClick={() => processKtpOcr(ktpFile)}>Ulangi pembacaan OCR</button>}</div><div className="kyc-data-fields"><label>NIK <small>16 digit</small><input name="nik" inputMode="numeric" pattern="[0-9]{16}" maxLength="16" value={nikValue} onChange={(event) => setNikValue(event.target.value.replace(/\D/g, '').slice(0,16))}/></label><label>Nama lengkap<input name="full_name" value={nameValue} onChange={(event) => setNameValue(event.target.value)} maxLength="120" autoComplete="name"/></label><label>Nomor WhatsApp<input name="phone" type="tel" value={phoneValue} readOnly aria-describedby="kycPhoneHelp"/><small id="kycPhoneHelp">Untuk mengganti nomor, gunakan pengaturan akun dan verifikasi OTP.</small></label><div className="kyc-form-grid"><label>Tempat lahir<input name="birth_place" value={birthPlaceValue} onChange={(event) => setBirthPlaceValue(event.target.value)} maxLength="80"/></label><label>Tanggal lahir<input name="birth_date" type="date" value={birthDateValue} onChange={(event) => setBirthDateValue(event.target.value)}/></label></div><label>Status perkawinan<select name="marital_status" value={maritalStatusValue} onChange={(event) => setMaritalStatusValue(event.target.value)}><option value="">Pilih status perkawinan</option><option>Belum Kawin</option><option>Kawin</option><option>Cerai Hidup</option><option>Cerai Mati</option></select></label><div className="kyc-form-grid"><label>Kecamatan<input name="kecamatan" value={districtValue} onChange={(event) => setDistrictValue(event.target.value)} maxLength="60"/></label><label>Alamat sesuai identitas<input name="alamat" value={addressValue} onChange={(event) => setAddressValue(event.target.value)} maxLength="255"/></label></div></div><label className="kyc-consent"><input type="checkbox" required checked={consented} onChange={(event) => setConsented(event.target.checked)}/><span>Saya setuju data e-KTP dan foto selfie diproses untuk verifikasi identitas. Persetujuan wajib dicentang untuk lanjut.</span></label><div className="kyc-wizard-actions"><button className="button button-quiet" type="button" onClick={() => setKycStep(1)}>Kembali</button><button className="button button-primary" type="button" disabled={busy || ktpSaving || !consented} onClick={continueFromOcr}>{ktpSaving ? 'Menyimpan foto e-KTP...' : busy ? 'Menyimpan...' : !consented ? 'Centang persetujuan untuk lanjut' : 'Simpan data & lanjutkan'}</button></div></section>}
      {kycStep === 3 && <section className="kyc-section kyc-step-panel"><div className="kyc-section-heading"><span>03</span><div><b>Verifikasi wajah</b><small>Paskan wajah, kedip sekali, lalu diam. Foto diambil otomatis setelah hitung mundur 3-2-1.</small></div></div><div className="kyc-selfie-intro"><i className="fa-solid fa-face-smile-beam"/><b>Siapkan wajah di tempat terang</b><span>Lepas kacamata hitam dan pastikan hanya wajah Anda yang terlihat.</span></div><div className="kyc-wizard-actions"><button className="button button-quiet" type="button" onClick={() => setKycStep(2)}>Kembali ke data</button><button className="button button-primary" type="button" onClick={() => {setMessage('');setCameraMode('selfie')}}>Mulai verifikasi wajah</button></div>{cameraMode === 'selfie' && <KycCamera mode="selfie" onClose={() => setCameraMode('')} onCapture={onCameraCapture}/>}</section>}
      {kycStep === 4 && <section className="kyc-section kyc-step-panel"><div className="kyc-section-heading"><span>04</span><div><b>{status === 'menunggu' ? 'Pengajuan terkirim' : 'Foto selfie siap dikirim'}</b><small>Skor wajah tidak menghentikan pengajuan. Admin akan memeriksa foto dan data Anda.</small></div></div><div className="kyc-review-photos"><figure><img src={ktpPreview} alt="e-KTP"/><figcaption>Foto e-KTP tersimpan</figcaption></figure><figure>{selfiePreview ? <img src={selfiePreview} alt="Selfie verifikasi"/> : <div className="kyc-capture-placeholder">Selfie tersimpan di server</div>}<figcaption>Selfie langsung dari kamera</figcaption></figure></div>{status !== 'menunggu' && <div className="kyc-wizard-actions"><button className="button button-quiet" type="button" onClick={() => {setKycStep(3);setSelfieFile(null);setSelfiePreview('');setLivenessPassed(false)}}>Ambil ulang selfie</button><button className="button button-primary" type="button" disabled={busy || !selfieFile} onClick={() => selfieFile && onCameraCapture(selfieFile, 'selfie', true)}>{busy ? 'Mengirim...' : 'Kirim ulang selfie'}</button></div>}<p className="kyc-privacy-note"><i className="fa-solid fa-lock"/> Foto dan data disimpan untuk pemeriksaan admin dalam waktu kurang dari 24 jam.</p></section>}
    </form>}
    {message && <p className="notice-box" role="status">{message}</p>}
  </section></main></SiteShell>;
}


export default KycPage;
