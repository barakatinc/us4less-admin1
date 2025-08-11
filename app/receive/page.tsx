/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';
import { useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabaseBrowser';
import { BrowserMultiFormatReader } from '@zxing/browser';

type Pkg = {
  id: string;
  barcode: string | null;
  length_in: number | null;
  width_in: number | null;
  height_in: number | null;
  weight_kg: number | null;
  volumetric_weight_kg: number | null;
  chargeable_weight_kg: number | null;
  received_by: string | null;
  photos?: string[] | null;
};

export default function ReceivePage() {
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [last, setLast] = useState<Pkg | null>(null);

  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!scanning) return;
    const codeReader = new BrowserMultiFormatReader();
    let controls: any;
    (async () => {
      try {
        controls = await codeReader.decodeFromVideoDevice(
          null,
          videoRef.current!,
          (result, _err, ctrls) => {
            if (result) {
              const text = result.getText();
              if (barcodeInputRef.current) barcodeInputRef.current.value = text;
              setScanning(false);
              ctrls.stop();
            }
          }
        );
      } catch {
        setScanning(false);
      }
    })();
    return () => { try { controls?.stop(); } catch {} codeReader.reset(); };
  }, [scanning]);

  async function uploadPhotos(pkgId: string): Promise<string[]> {
    const files = photoInputRef.current?.files;
    if (!files || !files.length) return [];
    const paths: string[] = [];
    for (const file of Array.from(files)) {
      const cleanName = file.name.replace(/\s+/g, '_');
      const path = `packages/${pkgId}/${Date.now()}-${cleanName}`;
      const { error } = await supabaseBrowser.storage.from('photos')
        .upload(path, file, { upsert: false, contentType: file.type });
      if (!error) paths.push(path);
    }
    return paths;
  }

  function publicUrl(path: string) {
    return supabaseBrowser.storage.from('photos').getPublicUrl(path).data.publicUrl;
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null); setLoading(true); setLast(null);

    const f = new FormData(e.currentTarget);
    const payload: any = Object.fromEntries(f.entries());
    ['length_in','width_in','height_in','weight_kg'].forEach(k=>{
      if (payload[k] !== undefined && payload[k] !== '') payload[k] = Number(payload[k]);
    });

    const bc = (payload.barcode ?? '').toString().trim();
    if (bc) {
      try {
        const r = await fetch(`/api/barcode-exists?barcode=${encodeURIComponent(bc)}`);
        const j = await r.json();
        if (j.ok && j.count > 0) {
          const proceed = window.confirm(
            `Warning: this tracking number is already in the system (${j.count} time${j.count>1?'s':''}). Do you want to continue?`
          );
          if (!proceed) { setLoading(false); setMsg('Canceled — duplicate tracking number.'); return; }
        }
      } catch {}
    }

    const res = await fetch('/api/receive', {
      method: 'POST', headers: { 'Content-Type':'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) { setLoading(false); setMsg(`Error: ${json.error}`); return; }
    const pkg: Pkg = json.package;

    const uploaded = await uploadPhotos(pkg.id);
    if (uploaded.length) {
      await fetch('/api/attach-photos', {
        method: 'POST', headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ package_id: pkg.id, paths: uploaded })
      });
      pkg.photos = [...(pkg.photos || []), ...uploaded];
    }

    setLoading(false);
    setMsg('Saved & emailed client ✅');
    setLast(pkg);
    (e.currentTarget as HTMLFormElement).reset();
    if (photoInputRef.current) photoInputRef.current.value = '';
  }

  return (
    <main style={{maxWidth:680, margin:'40px auto', padding:16, fontFamily:'system-ui, Arial'}}>
      <h1>Receive Package</h1>
      <form onSubmit={onSubmit}>
        <label>Client Ref Code</label>
        <input name="ref_code" required placeholder="U4L-1001" />

        <div style={{display:'flex', gap:8, alignItems:'center', marginTop:8}}>
          <div style={{flex:1}}>
            <label>Barcode (scan or type)</label>
            <input name="barcode" placeholder="(optional)" ref={barcodeInputRef} />
          </div>
          <button type="button" onClick={()=>setScanning(s=>!s)}>
            {scanning ? 'Stop camera' : 'Scan barcode'}
          </button>
        </div>

        {scanning && (
          <div style={{marginTop:8, border:'1px solid #ccc', borderRadius:6, padding:8}}>
            <video ref={videoRef} style={{width:'100%', maxHeight:260}} muted playsInline />
            <small style={{display:'block', marginTop:4}}>Point the camera at the label.</small>
          </div>
        )}

        <div style={{display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8, marginTop:8}}>
          <div><label>Length (in)</label><input name="length_in" type="number" step="0.1" required /></div>
          <div><label>Width (in)</label><input name="width_in" type="number" step="0.1" required /></div>
          <div><label>Height (in)</label><input name="height_in" type="number" step="0.1" required /></div>
        </div>

        <label style={{marginTop:8}}>Weight (kg)</label>
        <input name="weight_kg" type="number" step="0.1" required />

        <label style={{marginTop:8}}>Photos (optional)</label>
        <input ref={photoInputRef} name="photos" type="file" accept="image/*" multiple capture="environment" />

        <label style={{marginTop:8}}>Received By</label>
        <input name="received_by" placeholder="Staff name" />

        <button disabled={loading} type="submit" style={{marginTop:12}}>
          {loading ? 'Saving…' : 'Save & Notify'}
        </button>
      </form>

      {msg && <p style={{marginTop:12}}>{msg}</p>}

      {last && (
        <div style={{marginTop:16, padding:12, border:'1px solid #ccc', borderRadius:6}}>
          <h3 style={{marginTop:0}}>Saved Package</h3>
          <p><strong>Barcode:</strong> {last.barcode || '(none)'}</p>
          <p><strong>Dims (in):</strong> {last.length_in} × {last.width_in} × {last.height_in}</p>
          <p><strong>Weight (kg):</strong> {Number(last.weight_kg ?? 0).toFixed(1)}</p>
          <p><strong>Volumetric (kg):</strong> {Number(last.volumetric_weight_kg ?? 0).toFixed(1)}</p>
          <p><strong>Chargeable (kg):</strong> {Number(last.chargeable_weight_kg ?? 0).toFixed(1)}</p>
          {last.received_by && <p><strong>Received By:</strong> {last.received_by}</p>}
          {last.photos && last.photos.length > 0 && (
            <>
              <p><strong>Photos:</strong></p>
              <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
                {last.photos.map((p, i) => (
                  <a key={i} href={publicUrl(p)} target="_blank" rel="noreferrer">
                    <img src={publicUrl(p)} alt={`photo ${i+1}`} style={{width:120, height:90, objectFit:'cover', border:'1px solid #ddd'}} />
                  </a>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </main>
  );
}
