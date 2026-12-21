import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Send,
  X,
} from 'lucide-react';
import type {
  MessageTemplate,
  MessageTemplateChannel,
  ReadingRoomReservation,
} from '../../types/archive';
import {
  buildWhatsAppUrl,
  renderReservationTemplate,
} from '../../utils/messageTemplates';

interface ReservationMessageModalProps {
  isOpen: boolean;
  reservation: ReadingRoomReservation | null;
  initialChannel: MessageTemplateChannel;
  templates: MessageTemplate[];
  institutionName?: string;
  onClose: () => void;
  onSendEmail: (
    reservationId: string,
    payload: { subject: string; messageBody: string }
  ) => Promise<{ ok: boolean; message: string }>;
}

export function ReservationMessageModal({
  isOpen,
  reservation,
  initialChannel,
  templates,
  institutionName = 'Acervo Histórico del Estado Zulia',
  onClose,
  onSendEmail,
}: ReservationMessageModalProps) {
  const [channel, setChannel] = useState<MessageTemplateChannel>(initialChannel);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [messageBody, setMessageBody] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const channelTemplates = useMemo(
    () => templates.filter((t) => t.channel === channel),
    [templates, channel]
  );

  useEffect(() => {
    if (!isOpen || !reservation) return;
    setChannel(initialChannel);
    setFeedback(null);
    setCopied(false);
  }, [isOpen, reservation, initialChannel]);

  useEffect(() => {
    if (!isOpen || !reservation) return;
    const first = channelTemplates[0];
    if (first) {
      setSelectedTemplateId(first.id);
      setSubject(
        first.subject
          ? renderReservationTemplate(first.subject, reservation, institutionName)
          : `Mensaje sobre su reservación ${reservation.reservationCode}`
      );
      setMessageBody(
        renderReservationTemplate(first.body, reservation, institutionName)
      );
    } else {
      setSelectedTemplateId('');
      setSubject(`Seguimiento de reservación ${reservation.reservationCode}`);
      setMessageBody(
        renderReservationTemplate(
          'Hola {primer_nombre},\n\nLe escribimos desde {sede} respecto a su reservación {codigo} programada para el {fecha} a las {hora}.',
          reservation,
          institutionName
        )
      );
    }
    setFeedback(null);
  }, [channel, isOpen, reservation, channelTemplates, institutionName]);

  if (!isOpen || !reservation) return null;

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplateId(templateId);
    setFeedback(null);
    const tpl = channelTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    if (channel === 'email') {
      setSubject(
        tpl.subject
          ? renderReservationTemplate(tpl.subject, reservation, institutionName)
          : `Mensaje sobre su reservación ${reservation.reservationCode}`
      );
    }
    setMessageBody(renderReservationTemplate(tpl.body, reservation, institutionName));
  };

  const whatsappUrl = buildWhatsAppUrl(reservation.visitorPhone || '', messageBody);

  const handleSendEmailClick = async () => {
    setFeedback(null);
    if (!subject.trim() || !messageBody.trim()) {
      setFeedback({
        type: 'error',
        text: 'Complete el asunto y el mensaje antes de enviar el correo.',
      });
      return;
    }
    setSending(true);
    try {
      const res = await onSendEmail(reservation.id, {
        subject: subject.trim(),
        messageBody: messageBody.trim(),
      });
      setFeedback({
        type: res.ok ? 'ok' : 'error',
        text: res.message,
      });
    } finally {
      setSending(false);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageBody);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const hasValidEmail = Boolean(
    reservation.visitorEmail &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reservation.visitorEmail.trim())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#1A1A1A]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-[#E2E8F0] px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-semibold text-[#B48A3E]">
              {reservation.reservationCode} · {reservation.date} ({reservation.timeSlot})
            </p>
            <h3 className="mt-0.5 font-serif text-xl font-semibold text-[#1A1A1A]">
              Enviar mensaje a {reservation.visitorName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Channel Switcher */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md">
            <button
              type="button"
              onClick={() => setChannel('email')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                channel === 'email'
                  ? 'bg-[#0F2C59] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Email</span>
            </button>
            <button
              type="button"
              onClick={() => setChannel('whatsapp')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                channel === 'whatsapp'
                  ? 'bg-[#166534] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>WhatsApp</span>
            </button>
          </div>

          {/* Recipient info */}
          <div className="px-3.5 py-2.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-xs text-[#4A5568]">
            {channel === 'email' ? (
              <span>
                Destinatario:{' '}
                <strong className="text-[#0F2C59]">
                  {hasValidEmail ? reservation.visitorEmail : 'Sin correo válido registrado'}
                </strong>
              </span>
            ) : (
              <span>
                WhatsApp:{' '}
                <strong className="font-mono text-[#166534]">
                  {reservation.visitorPhone || 'Sin teléfono registrado (podrá elegir el contacto en WhatsApp)'}
                </strong>
              </span>
            )}
          </div>

          {/* Template picker */}
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Plantilla guardada
            </label>
            <select
              value={selectedTemplateId}
              onChange={(e) => handleTemplateSelect(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
            >
              {channelTemplates.length === 0 ? (
                <option value="">Sin plantillas creadas para este canal</option>
              ) : (
                channelTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Subject (Email only) */}
          {channel === 'email' && (
            <div>
              <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                Asunto
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
              />
            </div>
          )}

          {/* Message Body */}
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Mensaje (puede editarlo antes de enviar)
            </label>
            <textarea
              rows={8}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] leading-relaxed"
            />
          </div>

          {feedback && (
            <p
              className={`text-xs px-3 py-2 rounded-md border ${
                feedback.type === 'ok'
                  ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                  : 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]'
              }`}
            >
              {feedback.text}
            </p>
          )}

          {/* Footer actions */}
          <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMessage()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copiar texto</span>
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:border-[#1A1A1A] rounded-md cursor-pointer"
              >
                Cerrar
              </button>

              {channel === 'email' ? (
                <button
                  type="button"
                  disabled={sending || !hasValidEmail}
                  onClick={() => void handleSendEmailClick()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded-md cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{sending ? 'Enviando correo...' : 'Enviar correo ahora'}</span>
                </button>
              ) : (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-md transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Abrir en WhatsApp</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
