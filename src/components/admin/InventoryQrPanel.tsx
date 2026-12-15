import { useEffect, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { Check, CheckCircle2, Copy, Download, Maximize2, QrCode, X } from 'lucide-react';
import type { InventoryRecord } from '../../types/archive';
import { getInstitutionSiglas } from '../../utils/institutionIds';
import { getCanonicalInventoryQrString, parseInventoryQrScan } from '../../utils/inventoryQr';

interface InventoryQrCardProps {
  record: InventoryRecord;
  institutionSiglas?: Record<string, string>;
  compact?: boolean;
  onExpand?: () => void;
}

export function InventoryQrCard({
  record,
  institutionSiglas,
  compact = false,
  onExpand,
}: InventoryQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [verifyStatus, setVerifyStatus] = useState<string>('');
  const qrPayload = getCanonicalInventoryQrString(record, institutionSiglas);

  useEffect(() => {
    let active = true;
    setVerifyStatus('');
    QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: 'M',
      margin: 4,
      width: 440,
      color: {
        dark: '#0F2C59',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const handleDownloadRawQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR_${record.registroId}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadLabelPng = async () => {
    try {
      const qrImageUrl = await QRCode.toDataURL(qrPayload, {
        errorCorrectionLevel: 'M',
        margin: 4,
        width: 440,
        color: { dark: '#0F2C59', light: '#FFFFFF' },
      });
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 720;
        canvas.height = 320;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = '#0F2C59';
        ctx.lineWidth = 3;
        ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

        ctx.fillStyle = '#0F2C59';
        ctx.fillRect(8, 8, canvas.width - 16, 44);

        const instName = record.institution || 'Acervo Histórico';
        const instSiglas = getInstitutionSiglas(instName, institutionSiglas);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(
          `${instName.toUpperCase().slice(0, 34)} (${instSiglas}) · ETIQUETA DE INVENTARIO`,
          24,
          35
        );

        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 24, 66, 224, 224);
        ctx.imageSmoothingEnabled = true;

        ctx.fillStyle = '#B48A3E';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(`${record.registroId}  ·  ${record.recordClass.toUpperCase()}`, 268, 92);

        ctx.fillStyle = '#0F2C59';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(record.topographicSignature, 268, 118);

        ctx.fillStyle = '#1A1A1A';
        ctx.font = 'bold 17px serif';
        const titleWords = record.title.split(' ');
        let line1 = '';
        let line2 = '';
        for (const w of titleWords) {
          if ((line1 + ' ' + w).trim().length <= 38) {
            line1 = (line1 + ' ' + w).trim();
          } else if ((line2 + ' ' + w).trim().length <= 38) {
            line2 = (line2 + ' ' + w).trim();
          }
        }
        ctx.fillText(line1, 268, 152);
        if (line2) ctx.fillText(line2, 268, 176);

        ctx.fillStyle = '#4A5568';
        ctx.font = '13px sans-serif';
        ctx.fillText(`Institución: ${instName.slice(0, 36)} [${instSiglas}]`, 268, 208);
        ctx.fillText(`Autor: ${(record.authors || 'No especificado').slice(0, 44)}`, 268, 232);
        ctx.fillText(`Sub-Fondo: ${(record.subFondo || record.collection || 'General').slice(0, 40)}`, 268, 256);
        ctx.fillText(`Ubicación: ${(record.location || 'Depósito').slice(0, 40)}`, 268, 280);

        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `Etiqueta_QR_${record.registroId}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      };
      img.src = qrImageUrl;
    } catch {
      handleDownloadRawQr();
    }
  };

  const handleCopyPayload = async () => {
    try {
      await navigator.clipboard.writeText(qrPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const handleVerifyQrReadability = () => {
    if (!qrDataUrl) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!decoded?.data) {
        setVerifyStatus('No se pudo decodificar la imagen QR.');
        return;
      }
      const parsed = parseInventoryQrScan(decoded.data, [record]);
      if (parsed && parsed.registroId === record.registroId) {
        setVerifyStatus(`Lectura verificada: ${parsed.registroId} · ${parsed.topographicSignature}`);
      } else {
        setVerifyStatus('El QR se leyó pero los datos no coinciden con este registro.');
      }
    };
    img.src = qrDataUrl;
  };

  return (
    <div className="border border-[#E2E8F0] rounded-md bg-[#F9F9F7] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F2C59]">
          <QrCode className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
          <span>Código QR de Control en Sala</span>
        </span>
        {onExpand && (
          <button
            type="button"
            onClick={onExpand}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F2C59] hover:underline cursor-pointer whitespace-nowrap"
          >
            <Maximize2 className="w-3 h-3" aria-hidden="true" />
            <span>Ampliar etiqueta</span>
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded p-2 shrink-0">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Código QR del registro ${record.registroId}`}
              className={compact ? 'w-32 h-32' : 'w-40 h-40'}
            />
          ) : (
            <div
              className={`${compact ? 'w-32 h-32' : 'w-40 h-40'} flex items-center justify-center text-[11px] text-[#4A5568]`}
            >
              Generando QR...
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2 text-xs">
          <p className="font-mono font-semibold text-[#0F2C59]">
            {record.registroId} · {record.topographicSignature}
          </p>
          <p className="text-[#1A1A1A] font-medium line-clamp-2">{record.title}</p>
          <p className="text-[11px] text-[#4A5568] truncate">
            <span className="font-semibold text-[#0F2C59]">
              {record.institution || 'Acervo Histórico'} ({getInstitutionSiglas(record.institution, institutionSiglas)})
            </span>{' '}
            · {record.authors || 'Autor institucional'}
            {(record.subFondo || record.collection) ? ` · ${record.subFondo || record.collection}` : ''}
          </p>
          <p className="text-[11px] text-[#4A5568]">
            Escanee este código en la modal de <strong>Préstamos en Sala</strong> para
            autocompletar los datos de la pieza.
          </p>

          <div className="pt-1 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadRawQr}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3 h-3" aria-hidden="true" />
              <span>Descargar QR</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadLabelPng()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3 h-3 text-[#B48A3E]" aria-hidden="true" />
              <span>Etiqueta PNG</span>
            </button>
            <button
              type="button"
              onClick={handleVerifyQrReadability}
              disabled={!qrDataUrl}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] hover:bg-[#DCFCE7] rounded cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              <span>Probar lectura</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyPayload()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:text-[#1A1A1A] rounded cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-[#166534]" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" aria-hidden="true" />
                  <span>Copiar datos QR</span>
                </>
              )}
            </button>
          </div>

          {verifyStatus && (
            <p className="text-[11px] font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded px-2.5 py-1">
              {verifyStatus}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

interface InventoryQrModalProps {
  record: InventoryRecord | null;
  institutionSiglas?: Record<string, string>;
  justCreated?: boolean;
  onClose: () => void;
}

export function InventoryQrModal({
  record,
  institutionSiglas,
  justCreated = false,
  onClose,
}: InventoryQrModalProps) {
  if (!record) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 bg-[#0F2C59]/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E2E8F0]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              {justCreated
                ? 'Registro Guardado · Código QR Generado'
                : 'Etiqueta QR de Inventario'}
            </p>
            <h2
              id="qr-modal-title"
              className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]"
            >
              {record.registroId} — {record.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de código QR"
            className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] border border-[#E2E8F0] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <InventoryQrCard record={record} institutionSiglas={institutionSiglas} />

        <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5 text-xs space-y-1">
          <p className="font-semibold text-[#1A1A1A]">Datos codificados en el QR:</p>
          <p className="text-[#4A5568]">
            <span className="font-medium text-[#1A1A1A]">Institución:</span>{' '}
            {record.institution || 'Acervo Histórico'} (
            <span className="font-mono font-semibold text-[#0F2C59]">
              {getInstitutionSiglas(record.institution, institutionSiglas)}
            </span>
            ) ·{' '}
            <span className="font-medium text-[#1A1A1A]">Tipo de Registro:</span> {record.recordClass} ·{' '}
            <span className="font-medium text-[#1A1A1A]">Sub-Fondo:</span>{' '}
            {record.subFondo || '—'}
            {record.collection ? (
              <>
                {' '}· <span className="font-medium text-[#1A1A1A]">Colección de Libros:</span>{' '}
                {record.collection}
              </>
            ) : null}
          </p>
          <p className="text-[#4A5568]">
            <span className="font-medium text-[#1A1A1A]">Autor(es):</span>{' '}
            {record.authors || '—'}
          </p>
          <p className="text-[#4A5568]">
            <span className="font-medium text-[#1A1A1A]">Signatura:</span>{' '}
            <span className="font-mono">{record.topographicSignature}</span> ·{' '}
            <span className="font-medium text-[#1A1A1A]">Ubicación:</span>{' '}
            {record.location || '—'}
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
