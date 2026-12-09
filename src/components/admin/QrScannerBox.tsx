import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, ImageUp, Keyboard, QrCode } from 'lucide-react';

interface QrScannerBoxProps {
  onDecodedText: (rawText: string) => void;
}

export function QrScannerBox({ onDecodedText }: QrScannerBoxProps) {
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [scannerError, setScannerError] = useState<string>('');
  const [manualInput, setManualInput] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;

    let cancelled = false;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    void video.play().catch(() => {
      // Autoplay handled by muted + playsInline attributes
    });

    const scanFrame = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!video || !canvas || !streamRef.current) return;

      if (video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0) {
        const targetW = Math.min(video.videoWidth, 1280);
        const scale = targetW / video.videoWidth;
        canvas.width = targetW;
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (decoded && decoded.data) {
            stopCamera();
            onDecodedText(decoded.data);
            return;
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    };

    rafRef.current = requestAnimationFrame(scanFrame);

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraActive, onDecodedText, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setScannerError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScannerError(
        'Este navegador no permite acceso directo a la cámara (requiere HTTPS). Puede subir la imagen del código QR o usar un lector USB / código manual.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      stopCamera();
      setScannerError(
        'No se pudo acceder a la cámara (permiso denegado o dispositivo no disponible). Use «Subir imagen QR» o pegue el código.'
      );
    }
  };

  const tryDecodeImageRegion = (
    img: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    maxDim: number
  ): string | null => {
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'attemptBoth',
    });
    return decoded?.data || null;
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setScannerError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;

        // Multi-pass scan: full image (scaled), native resolution, and left-half (Etiqueta PNG)
        const result =
          tryDecodeImageRegion(img, 0, 0, w, h, 1200) ||
          tryDecodeImageRegion(img, 0, 0, w, h, 2400) ||
          tryDecodeImageRegion(img, 0, 0, Math.round(w * 0.5), h, 1000);

        if (result) {
          onDecodedText(result);
        } else {
          setScannerError(
            'No se detectó un código QR válido en la imagen seleccionada. Verifique la nitidez o use el archivo PNG generado en Inventario.'
          );
        }
      };
      img.onerror = () => {
        setScannerError('No se pudo leer el archivo de imagen.');
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleManualDecode = () => {
    setScannerError('');
    const clean = manualInput.trim();
    if (!clean) {
      setScannerError('Pegue el contenido del QR o escriba el ID / signatura del libro.');
      return;
    }
    onDecodedText(clean);
    setManualInput('');
  };

  return (
    <div className="border border-[#0F2C59]/25 bg-white rounded-md p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[#0F2C59]">
            Escanear Código QR de Inventario
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (cameraActive ? stopCamera() : void startCamera())}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              cameraActive
                ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                : 'bg-[#0F2C59] text-white border-[#0F2C59] hover:bg-[#0B2246]'
            }`}
          >
            {cameraActive ? (
              <>
                <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Detener cámara</span>
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                <span>Activar cámara</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded cursor-pointer whitespace-nowrap"
          >
            <ImageUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Subir imagen QR</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleImageUpload}
            className="hidden"
          />
        </div>
      </div>

      {cameraActive && (
        <div className="relative bg-[#1A1A1A] rounded-md overflow-hidden border border-[#E2E8F0]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-56 object-cover"
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-40 h-40 border-2 border-[#B48A3E] rounded-md" />
          </div>
          <p className="text-[11px] text-white bg-[#0F2C59]/85 px-3 py-1.5 text-center">
            Apunte la cámara al código QR de la etiqueta del libro o carpeta...
          </p>
          <canvas ref={canvasRef} className="hidden" />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Keyboard
            className="w-3.5 h-3.5 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleManualDecode();
              }
            }}
            placeholder="Lector USB de QR, contenido copiado del QR, o ID (ej. INV-AH-2026-0001)..."
            className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
          />
        </div>
        <button
          type="button"
          onClick={handleManualDecode}
          className="px-3.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded cursor-pointer whitespace-nowrap shrink-0"
        >
          Aplicar lectura QR
        </button>
      </div>

      {scannerError && (
        <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-2">
          {scannerError}
        </p>
      )}
    </div>
  );
}
