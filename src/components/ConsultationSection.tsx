import { CalendarCheck, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { CONSULTATION_STEPS, INSTITUTION_INFO } from '../data/collections';
import type { InstitutionInfo } from '../types/archive';

interface ConsultationSectionProps {
  institution?: InstitutionInfo & { publicReservationsEnabled?: boolean };
  onOpenAppointment: () => void;
}

export function ConsultationSection({
  institution = INSTITUTION_INFO,
  onOpenAppointment,
}: ConsultationSectionProps) {
  const reservationsEnabled = institution.publicReservationsEnabled ?? true;

  return (
    <section
      id="consulta"
      aria-labelledby="consulta-heading"
      className="py-10 lg:py-20 bg-[#F9F9F7] scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 lg:gap-14 items-start">
          {/* Left Column: Consultation Steps & Regulations */}
          <div className="lg:col-span-7">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
              Servicios al Investigador
            </p>
            <h2
              id="consulta-heading"
              className="mt-2.5 font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#1A1A1A]"
            >
              Consulta documental, normativa y orientación
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#4A5568] leading-relaxed max-w-2xl">
              El acceso a los fondos históricos y bibliográficos es gratuito y abierto a investigadores académicos, cronistas, estudiantes y ciudadanos bajo normas de conservación preventiva.
            </p>

            <ol className="mt-8 border-t border-[#E2E8F0] divide-y divide-[#E2E8F0]">
              {CONSULTATION_STEPS.map((step) => (
                <li key={step.number} className="py-5 flex items-start gap-4 sm:gap-5">
                  <span className="font-mono text-sm font-medium text-[#B48A3E] tabular-nums pt-0.5 shrink-0">
                    {step.number}.
                  </span>
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#4A5568] leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Right Column: Practical Information Card */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
                Información Práctica
              </p>
              <h3 className="mt-2 font-serif text-2xl font-semibold text-[#1A1A1A]">
                Sala de Investigadores
              </h3>
              <p className="mt-1 text-sm text-[#4A5568]">{institution.city}</p>

              <dl className="mt-6 border-t border-[#E2E8F0] divide-y divide-[#E2E8F0]">
                <div className="py-4 flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#0F2C59] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <dt className="text-xs font-medium text-[#4A5568]">Ubicación</dt>
                    <dd className="mt-0.5 text-sm text-[#1A1A1A]">{institution.address}</dd>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#0F2C59] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <dt className="text-xs font-medium text-[#4A5568]">Horario de atención</dt>
                    <dd className="mt-0.5 text-sm text-[#1A1A1A] font-medium">
                      {institution.hours}
                    </dd>
                    <dd className="mt-0.5 text-xs text-[#4A5568]">
                      {institution.readingRoomCapacity}
                    </dd>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#0F2C59] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <dt className="text-xs font-medium text-[#4A5568]">Correo institucional</dt>
                    <dd className="mt-0.5 text-sm text-[#0F2C59]">
                      <a
                        href={`mailto:${institution.email}`}
                        className="underline underline-offset-4 hover:text-[#B48A3E] break-all"
                      >
                        {institution.email}
                      </a>
                    </dd>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3">
                  <Phone className="w-4 h-4 text-[#0F2C59] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <dt className="text-xs font-medium text-[#4A5568]">Teléfono de referencia</dt>
                    <dd className="mt-0.5 text-sm font-mono tabular-nums text-[#1A1A1A]">
                      {institution.phone}
                    </dd>
                  </div>
                </div>
              </dl>

              <div className="mt-6 pt-6 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={onOpenAppointment}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                  <span>
                    {reservationsEnabled
                      ? 'Solicitar turno o consulta previa'
                      : 'Reservaciones temporalmente cerradas'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
