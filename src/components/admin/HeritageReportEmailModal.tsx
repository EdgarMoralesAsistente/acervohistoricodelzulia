import { useEffect, useState } from 'react';
import { Mail, Send, X } from 'lucide-react';
import type { HeritageReportRecord } from '../../types/archive';

interface HeritageReportEmailModalProps {
  isOpen: boolean;
  report: HeritageReportRecord | null;
  onClose: () => void;
  onConfirmSend: (payload: {
    recipientEmail: string;
    subject: string;
    introNote: string;
  }) => Promise<{ ok: boolean; message: string }>;
}

export function HeritageReportEmailModal({
  isOpen,
  report,
  onClose,
  onConfirmSend,
}: HeritageReportEmailModalProps) {
  const [recipientEmail, setRecipientEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [introNote, setIntroNote] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!isOpen || !report) return;
    setRecipientEmail(report.recipientEmail || '');
    setSubject(`Informe Patrimonial [${report.reportCode}]: ${report.title}`);
    setIntroNote(
      `Estimado(a) ${report.recipientName}, remitimos a continuación el informe histórico-documental solicitado sobre "${report.topic}", redactado con base en las fuentes custodiadas y debidamente referenciadas al final del documento.`
    );
    setFeedback(null);
  }, [isOpen, report]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, sending, onClose]);

  if (!isOpen || !report) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanEmail = recipientEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFeedback({
        type: 'error',
        text: 'Ingrese una dirección de correo electrónico válida.',
      });
      return;
    }
    if (!subject.trim()) {
      setFeedback({
        type: 'error',
        text: 'Ingrese el asunto del correo electrónico.',
      });
      return;
    }

    setSending(true);
    try {
      const result = await onConfirmSend({
        recipientEmail: cleanEmail,
        subject: subject.trim(),
        introNote: introNote.trim(),
      });
      setFeedback({
        type: result.ok ? 'ok' : 'error',
        text: result.message,
      });
      if (result.ok) {
        window.setTimeout(() => {
          onClose();
        }, 1200);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="heritage-email-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-6 py-4 bg-[#0F2C59] text-white border-b-2 border-[#B48A3E]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E6C98F]">
              Despacho Oficial por Correo
            </p>
            <h3
              id="heritage-email-modal-title"
              className="mt-0.5 font-serif text-lg font-semibold leading-snug"
            >
              Enviar informe completo en el cuerpo
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            aria-label="Cerrar ventana"
            className="p-1 text-white/80 hover:text-white rounded cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          <div className="p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-xs text-[#4A5568] space-y-1">
            <p>
              <strong className="text-[#0F2C59]">Código:</strong>{' '}
              <span className="font-mono">{report.reportCode}</span>
              {report.officialReference ? ` · Oficio: ${report.officialReference}` : ''}
            </p>
            <p>
              <strong className="text-[#0F2C59]">Informe:</strong> {report.title}
            </p>
            <p>
              Se enviará el encabezado oficial, la narración completa con citas{' '}
              <span className="font-mono">[n]</span> y toda la bibliografía numerada
              directamente en el cuerpo del correo (sin archivo adjunto).
            </p>
          </div>

          <div>
            <label
              htmlFor="hrep-send-email-to"
              className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
            >
              Correo electrónico del destinatario
            </label>
            <input
              id="hrep-send-email-to"
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="autoridad@institucion.gob.ve"
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="hrep-send-email-subject"
              className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
            >
              Asunto del correo
            </label>
            <input
              id="hrep-send-email-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="hrep-send-email-intro"
              className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
            >
              Nota introductoria breve (opcional)
            </label>
            <textarea
              id="hrep-send-email-intro"
              rows={3}
              value={introNote}
              onChange={(e) => setIntroNote(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] resize-y"
            />
          </div>

          {feedback && (
            <div
              className={`px-3.5 py-2.5 text-xs sm:text-sm rounded-md border ${
                feedback.type === 'ok'
                  ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                  : 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
            >
              {sending ? (
                <>
                  <Mail className="w-4 h-4 animate-pulse" aria-hidden="true" />
                  <span>Enviando correo...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
                  <span>Enviar informe ahora</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
