import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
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

interface CountryDialOption {
  code: string;
  label: string;
}

const COUNTRY_DIAL_OPTIONS: CountryDialOption[] = [
  { code: '+58', label: 'Venezuela (+58)' },
  { code: '+57', label: 'Colombia (+57)' },
  { code: '+34', label: 'España (+34)' },
  { code: '+1', label: 'EE. UU. / Canadá (+1)' },
  { code: '+54', label: 'Argentina (+54)' },
  { code: '+591', label: 'Bolivia (+591)' },
  { code: '+55', label: 'Brasil (+55)' },
  { code: '+56', label: 'Chile (+56)' },
  { code: '+506', label: 'Costa Rica (+506)' },
  { code: '+53', label: 'Cuba (+53)' },
  { code: '+593', label: 'Ecuador (+593)' },
  { code: '+503', label: 'El Salvador (+503)' },
  { code: '+502', label: 'Guatemala (+502)' },
  { code: '+504', label: 'Honduras (+504)' },
  { code: '+52', label: 'México (+52)' },
  { code: '+505', label: 'Nicaragua (+505)' },
  { code: '+507', label: 'Panamá (+507)' },
  { code: '+595', label: 'Paraguay (+595)' },
  { code: '+51', label: 'Perú (+51)' },
  { code: '+598', label: 'Uruguay (+598)' },
  { code: '+49', label: 'Alemania (+49)' },
  { code: '+33', label: 'Francia (+33)' },
  { code: '+39', label: 'Italia (+39)' },
  { code: '+351', label: 'Portugal (+351)' },
  { code: '+44', label: 'Reino Unido (+44)' },
  { code: '+41', label: 'Suiza (+41)' },
  { code: 'OTHER', label: 'Otro país (+)' },
];

function normalizeWhatsAppParts(
  dialCodeRaw: string,
  localRaw: string
): {
  valid: boolean;
  error?: string;
  countryCode: string;
  localDigits: string;
  e164: string;
  display: string;
} {
  const cleanCodeDigits = dialCodeRaw.replace(/\D/g, '');
  const countryCode = cleanCodeDigits ? `+${cleanCodeDigits}` : '';
  if (!/^\+[1-9]\d{0,3}$/.test(countryCode)) {
    return {
      valid: false,
      error: 'Seleccione o ingrese un código de país válido (ejemplo: +58).',
      countryCode,
      localDigits: '',
      e164: '',
      display: '',
    };
  }

  let localDigits = localRaw.replace(/\D/g, '');
  // If user pasted the country code at the start of the local box, avoid duplicating it
  if (
    countryCode === '+58' &&
    localDigits.startsWith('58') &&
    localDigits.length >= 12
  ) {
    localDigits = localDigits.slice(2);
  }
  // Strip trunk leading 0 for Venezuela (+58) e.g. 04141234567 -> 4141234567
  if (countryCode === '+58' && localDigits.startsWith('0')) {
    localDigits = localDigits.slice(1);
  }

  if (!localDigits) {
    return {
      valid: false,
      error: 'El campo WhatsApp es obligatorio.',
      countryCode,
      localDigits,
      e164: '',
      display: '',
    };
  }

  if (countryCode === '+58') {
    if (!/^[24]\d{9}$/.test(localDigits)) {
      return {
        valid: false,
        error:
          'Para Venezuela (+58), ingrese un número válido de 10 dígitos (ej. 414 123 4567).',
        countryCode,
        localDigits,
        e164: '',
        display: '',
      };
    }
  } else {
    if (localDigits.length < 7 || localDigits.length > 14) {
      return {
        valid: false,
        error: 'Ingrese un número de WhatsApp válido (entre 7 y 14 dígitos).',
        countryCode,
        localDigits,
        e164: '',
        display: '',
      };
    }
  }

  const totalDigits = cleanCodeDigits + localDigits;
  if (totalDigits.length < 8 || totalDigits.length > 15) {
    return {
      valid: false,
      error:
        'El número internacional completo debe tener entre 8 y 15 dígitos en formato E.164.',
      countryCode,
      localDigits,
      e164: '',
      display: '',
    };
  }

  if (/^(\d)\1{6,}$/.test(localDigits)) {
    return {
      valid: false,
      error: 'El número de WhatsApp ingresado no parece válido.',
      countryCode,
      localDigits,
      e164: '',
      display: '',
    };
  }

  const e164 = `${countryCode}${localDigits}`;
  const formattedLocal =
    countryCode === '+58' && localDigits.length === 10
      ? `${localDigits.slice(0, 3)}-${localDigits.slice(3, 6)}-${localDigits.slice(6)}`
      : localDigits;

  return {
    valid: true,
    countryCode,
    localDigits,
    e164,
    display: `${countryCode} ${formattedLocal}`,
  };
}

export function AuthorContactModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [countryCodeSelect, setCountryCodeSelect] = useState('+58');
  const [customCountryCode, setCustomCountryCode] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [subjectOption, setSubjectOption] = useState<SubjectChoice>('');
  const [customSubject, setCustomSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentSuccess, setSentSuccess] = useState(false);

  const activeCountryCode =
    countryCodeSelect === 'OTHER' ? customCountryCode : countryCodeSelect;

  const whatsappPreview = useMemo(() => {
    if (!whatsappNumber.trim()) return '';
    const parsed = normalizeWhatsAppParts(activeCountryCode, whatsappNumber);
    if (parsed.valid) return parsed.display;
    const digits = whatsappNumber.replace(/\D/g, '');
    const code = activeCountryCode.trim()
      ? activeCountryCode.startsWith('+')
        ? activeCountryCode.trim()
        : `+${activeCountryCode.replace(/\D/g, '')}`
      : '';
    return code && digits ? `${code} ${digits}` : '';
  }, [activeCountryCode, whatsappNumber]);

  const resetForm = () => {
    setFirstName('');
    setLastName('');
    setCountryCodeSelect('+58');
    setCustomCountryCode('');
    setWhatsappNumber('');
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

    const parsedWhatsapp = normalizeWhatsAppParts(
      activeCountryCode,
      whatsappNumber
    );
    if (!parsedWhatsapp.valid) {
      setError(parsedWhatsapp.error || 'Ingrese un número de WhatsApp válido.');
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
          whatsappCountryCode: parsedWhatsapp.countryCode,
          whatsappNumber: parsedWhatsapp.localDigits,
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
                htmlFor="author-contact-whatsapp"
                className="flex items-center gap-1.5 text-xs font-medium text-[#1A1A1A] mb-1"
              >
                <Phone className="w-3.5 h-3.5 text-[#0F2C59]" aria-hidden="true" />
                <span>
                  WhatsApp <span className="text-[#991B1B]">*</span>
                </span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  id="author-contact-country-code"
                  aria-label="Código de país para WhatsApp"
                  value={countryCodeSelect}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    setCountryCodeSelect(nextCode);
                    if (nextCode !== 'OTHER') {
                      setCustomCountryCode('');
                    }
                  }}
                  className="sm:w-52 shrink-0 px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none"
                >
                  {COUNTRY_DIAL_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {countryCodeSelect === 'OTHER' && (
                  <input
                    id="author-contact-custom-code"
                    type="text"
                    required
                    maxLength={5}
                    aria-label="Código telefónico de otro país"
                    value={customCountryCode}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setCustomCountryCode(digits ? `+${digits}` : '');
                    }}
                    placeholder="+Código"
                    className="sm:w-24 shrink-0 px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none"
                  />
                )}

                <input
                  id="author-contact-whatsapp"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  required
                  maxLength={20}
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder={
                    countryCodeSelect === '+58'
                      ? 'Ej: 414 123 4567'
                      : 'Número sin código de país'
                  }
                  className="flex-1 px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {whatsappPreview ? (
                  <>
                    Formato internacional:{' '}
                    <span className="font-mono font-medium text-[#0F2C59]">
                      {whatsappPreview}
                    </span>
                  </>
                ) : (
                  'Formato internacional obligatorio (código de país Venezuela +58 seleccionado por defecto).'
                )}
              </p>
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
