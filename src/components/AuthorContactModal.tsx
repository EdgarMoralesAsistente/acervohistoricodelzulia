import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  Send,
  X,
} from 'lucide-react';

const OPEN_AUTHOR_CONTACT_EVENT = 'ahez:open-author-contact';

export function openAuthorContactModal(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_AUTHOR_CONTACT_EVENT));
}

interface AuthorAttributionLinkProps {
  linkClassName?: string;
}

export function AuthorAttributionLink({
  linkClassName = 'underline underline-offset-2 transition-colors cursor-pointer',
}: AuthorAttributionLinkProps) {
  return (
    <>
      <span className="print:hidden">
        Diseño y desarrollo de la plataforma:{' '}
        <a
          href="#contacto-autor"
          onClick={(e) => {
            e.preventDefault();
            openAuthorContactModal();
          }}
          className={linkClassName}
        >
          Lcdo. Edgar Morales
        </a>
      </span>
      <span className="hidden print:inline">
        Diseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)
      </span>
    </>
  );
}

type SubjectChoice =
  | ''
  | 'Felicitar por la plataforma'
  | 'Quiero una plataforma parecida'
  | 'Otro';

const SUBJECT_OPTIONS: Array<Exclude<SubjectChoice, ''>> = [
  'Felicitar por la plataforma',
  'Quiero una plataforma parecida',
  'Otro',
];

export function AuthorContactModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [subjectOption, setSubjectOption] = useState<SubjectChoice>('');
  const [customSubject, setCustomSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentSuccess, setSentSuccess] = useState(false);

  const resetForm = () => {
    setFirstName('');
    setLastName('');
    setSubjectOption('');
    setCustomSubject('');
    setMessage('');
    setError('');
    setSentSuccess(false);
  };

  useEffect(() => {
    const handleOpen = () => {
      setError('');
      setSentSuccess(false);
      setIsOpen(true);
    };

    window.addEventListener(OPEN_AUTHOR_CONTACT_EVENT, handleOpen);

    // Also support opening directly via ?contacto=autor (e.g. from email or PDF links)
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('contacto') === 'autor') {
        params.delete('contacto');
        const nextQs = params.toString();
        const cleanUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}${window.location.hash || ''}`;
        window.history.replaceState({}, document.title, cleanUrl);
        handleOpen();
      }
    } catch {
      // Ignore URL parse issues
    }

    return () => {
      window.removeEventListener(OPEN_AUTHOR_CONTACT_EVENT, handleOpen);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (submitting) return;
    setIsOpen(false);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError('');

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanCustom = customSubject.trim();
    const cleanMessage = message.trim();

    if (!cleanFirst) {
      setError('El campo Nombre es obligatorio.');
      return;
    }
    if (!cleanLast) {
      setError('El campo Apellido es obligatorio.');
      return;
    }
    if (!subjectOption) {
      setError('Seleccione un Asunto de la lista.');
      return;
    }
    if (subjectOption === 'Otro' && !cleanCustom) {
      setError('Especifique cuál es el asunto de su consulta.');
      return;
    }
    if (!cleanMessage) {
      setError('El campo Consulta es obligatorio.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/author-contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: cleanFirst,
          lastName: cleanLast,
          subjectOption,
          customSubject: subjectOption === 'Otro' ? cleanCustom : '',
          message: cleanMessage,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(
          data.error ||
            'No se pudo enviar su consulta en este momento. Intente nuevamente.'
        );
        return;
      }
      setSentSuccess(true);
    } catch {
      setError('Error de conexión al enviar el mensaje.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#1A1A1A]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-contacto-autor-titulo"
      onClick={handleClose}
    >
      <div
        className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0F2C59] px-6 py-4 flex items-start justify-between gap-4 text-white border-b-2 border-[#B48A3E]">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-md bg-white/10 text-[#E6C98F] shrink-0 mt-0.5">
              <Mail className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E6C98F]">
                Diseño y Desarrollo de la Plataforma
              </p>
              <h2
                id="modal-contacto-autor-titulo"
                className="mt-0.5 font-serif text-lg sm:text-xl font-semibold text-white"
              >
                Contactar a Lcdo. Edgar Morales
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Cerrar formulario de contacto"
            className="p-1.5 text-white/80 hover:text-white rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {sentSuccess ? (
          <div className="p-6 space-y-5">
            <div className="p-4 bg-[#F0FDF4] border border-[#BBF7D0] rounded-md flex items-start gap-3 text-[#166534]">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">
                  ¡Consulta enviada correctamente!
                </p>
                <p className="text-xs leading-relaxed">
                  Sus datos y mensaje han sido enviados por correo electrónico a{' '}
                  <strong className="font-mono">edgarmorales.asistente@gmail.com</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => resetForm()}
                className="px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
              >
                Enviar otro mensaje
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setIsOpen(false);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
            <p className="text-xs text-[#4A5568] leading-relaxed">
              Complete todos los campos obligatorios para enviar su mensaje directamente al diseñador y desarrollador de la plataforma.
            </p>

            {error && (
              <div
                role="alert"
                className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md flex items-start gap-2 text-xs text-[#991B1B]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="author-contact-firstname"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Nombre <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="author-contact-firstname"
                  type="text"
                  required
                  maxLength={100}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Su nombre"
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="author-contact-lastname"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Apellido <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="author-contact-lastname"
                  type="text"
                  required
                  maxLength={100}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Su apellido"
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="author-contact-subject"
                className="block text-xs font-medium text-[#1A1A1A] mb-1"
              >
                Asunto <span className="text-[#991B1B]">*</span>
              </label>
              <select
                id="author-contact-subject"
                required
                value={subjectOption}
                onChange={(e) => {
                  const val = e.target.value as SubjectChoice;
                  setSubjectOption(val);
                  if (val !== 'Otro') {
                    setCustomSubject('');
                  }
                }}
                className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none"
              >
                <option value="">Seleccione un asunto...</option>
                {SUBJECT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {subjectOption === 'Otro' && (
              <div>
                <label
                  htmlFor="author-contact-custom-subject"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Especifique cuál es el asunto <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="author-contact-custom-subject"
                  type="text"
                  required
                  maxLength={140}
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="Escriba el asunto de su consulta"
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="author-contact-message"
                className="block text-xs font-medium text-[#1A1A1A] mb-1"
              >
                Consulta <span className="text-[#991B1B]">*</span>
              </label>
              <textarea
                id="author-contact-message"
                required
                rows={5}
                maxLength={4000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Escriba ampliamente su mensaje, comentario o requerimiento..."
                className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none resize-y"
              />
            </div>

            <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] hover:text-[#0F2C59] rounded-md transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Enviando mensaje...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
                    <span>Enviar mensaje</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
