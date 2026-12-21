import { useMemo, useState } from 'react';
import {
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { MessageTemplate, MessageTemplateChannel } from '../../types/archive';
import { TEMPLATE_VARIABLES } from '../../utils/messageTemplates';

interface AdminMessageTemplatesPanelProps {
  templates: MessageTemplate[];
  canCreateEdit: boolean;
  canDelete: boolean;
  onCreateTemplate: (payload: {
    name: string;
    channel: MessageTemplateChannel;
    subject?: string;
    description?: string;
    body: string;
  }) => Promise<boolean>;
  onUpdateTemplate: (
    id: string,
    payload: {
      name: string;
      channel: MessageTemplateChannel;
      subject?: string;
      description?: string;
      body: string;
    }
  ) => Promise<boolean>;
  onDeleteTemplate: (id: string) => Promise<boolean>;
}

export function AdminMessageTemplatesPanel({
  templates,
  canCreateEdit,
  canDelete,
  onCreateTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
}: AdminMessageTemplatesPanelProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | MessageTemplateChannel>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [channel, setChannel] = useState<MessageTemplateChannel>('email');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const filteredTemplates = useMemo(() => {
    if (channelFilter === 'all') return templates;
    return templates.filter((t) => t.channel === channelFilter);
  }, [templates, channelFilter]);

  const emailCount = useMemo(
    () => templates.filter((t) => t.channel === 'email').length,
    [templates]
  );
  const waCount = useMemo(
    () => templates.filter((t) => t.channel === 'whatsapp').length,
    [templates]
  );

  const resetForm = () => {
    setEditingId(null);
    setIsCreating(false);
    setChannel('email');
    setName('');
    setSubject('');
    setDescription('');
    setBody('');
    setFormError('');
  };

  const startCreate = (defaultChannel: MessageTemplateChannel = 'email') => {
    setEditingId(null);
    setIsCreating(true);
    setChannel(defaultChannel);
    setName('');
    setSubject('');
    setDescription('');
    setBody('');
    setFormError('');
  };

  const startEdit = (tpl: MessageTemplate) => {
    setIsCreating(false);
    setEditingId(tpl.id);
    setChannel(tpl.channel);
    setName(tpl.name);
    setSubject(tpl.subject || '');
    setDescription(tpl.description || '');
    setBody(tpl.body);
    setFormError('');
  };

  const insertToken = (token: string, target: 'subject' | 'body' = 'body') => {
    if (target === 'subject') {
      setSubject((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
    } else {
      setBody((prev) => `${prev}${prev && !prev.endsWith('\n') && !prev.endsWith(' ') ? ' ' : ''}${token}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim() || !body.trim()) {
      setFormError('Complete el nombre y el contenido del mensaje.');
      return;
    }
    if (channel === 'email' && !subject.trim()) {
      setFormError('Las plantillas de correo electrónico requieren un asunto.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        channel,
        subject: channel === 'email' ? subject.trim() : undefined,
        description: description.trim() || undefined,
        body: body.trim(),
      };
      const ok = editingId
        ? await onUpdateTemplate(editingId, payload)
        : await onCreateTemplate(payload);
      if (ok) {
        resetForm();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tpl: MessageTemplate) => {
    setDeletingId(tpl.id);
    try {
      const ok = await onDeleteTemplate(tpl.id);
      if (ok && editingId === tpl.id) {
        resetForm();
      }
    } finally {
      setDeletingId(null);
    }
  };

  const showEditor = isCreating || editingId !== null;

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-serif text-xl font-semibold text-[#1A1A1A]">
              Plantillas de Mensajes (Email y WhatsApp)
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
              Cree, edite y elimine plantillas reutilizables para enviar desde el CRM de Reservaciones. Todos los cambios se respaldan en la hoja{' '}
              <strong className="font-mono text-[#0F2C59]">Plantillas</strong> de Google Sheets.
            </p>
          </div>

          {canCreateEdit && (
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => startCreate('email')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Nueva plantilla Email</span>
              </button>
              <button
                type="button"
                onClick={() => startCreate('whatsapp')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] hover:bg-[#DCFCE7] rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Nueva plantilla WhatsApp</span>
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md">
            <button
              type="button"
              onClick={() => setChannelFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                channelFilter === 'all'
                  ? 'bg-[#0F2C59] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A]'
              }`}
            >
              Todas ({templates.length})
            </button>
            <button
              type="button"
              onClick={() => setChannelFilter('email')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                channelFilter === 'email'
                  ? 'bg-[#0F2C59] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Email ({emailCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setChannelFilter('whatsapp')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                channelFilter === 'whatsapp'
                  ? 'bg-[#166534] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>WhatsApp ({waCount})</span>
            </button>
          </div>
          <p className="text-[11px] text-[#4A5568]">
            Las variables entre llaves (ej. <span className="font-mono text-[#0F2C59]">{'{primer_nombre}'}</span>) se reemplazan automáticamente por los datos del usuario.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Template List */}
        <div className={`${showEditor ? 'lg:col-span-6' : 'lg:col-span-12'} grid grid-cols-1 ${showEditor ? '' : 'md:grid-cols-2'} gap-4`}>
          {filteredTemplates.length === 0 ? (
            <div className="md:col-span-2 bg-white border border-[#E2E8F0] rounded-lg p-8 text-center text-sm text-[#4A5568]">
              No hay plantillas registradas para este filtro.
            </div>
          ) : (
            filteredTemplates.map((tpl) => {
              const isSelected = editingId === tpl.id;
              const isEmail = tpl.channel === 'email';
              return (
                <div
                  key={tpl.id}
                  className={`bg-white border rounded-lg p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isSelected ? 'border-[#0F2C59]' : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border rounded ${
                          isEmail
                            ? 'text-[#0F2C59] bg-[#F1F5F9] border-[#CBD5E1]'
                            : 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                        }`}
                      >
                        {isEmail ? (
                          <Mail className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <MessageCircle className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{isEmail ? 'Email' : 'WhatsApp'}</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#64748B]">
                        {tpl.id}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-serif text-base font-semibold text-[#1A1A1A]">
                        {tpl.name}
                      </h4>
                      {tpl.description && (
                        <p className="mt-0.5 text-xs text-[#4A5568]">
                          {tpl.description}
                        </p>
                      )}
                    </div>

                    {isEmail && tpl.subject && (
                      <p className="text-xs text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] rounded px-2.5 py-1.5">
                        <strong>Asunto:</strong> {tpl.subject}
                      </p>
                    )}

                    <p className="text-xs text-[#4A5568] whitespace-pre-line line-clamp-4 bg-[#F9F9F7] border border-[#E2E8F0]/80 rounded px-2.5 py-2 leading-relaxed">
                      {tpl.body}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                    {canCreateEdit && (
                      <button
                        type="button"
                        onClick={() => startEdit(tpl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>Editar</span>
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={deletingId === tpl.id}
                        onClick={() => void handleDelete(tpl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] disabled:opacity-50 rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>{deletingId === tpl.id ? 'Eliminando...' : 'Eliminar'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Editor Drawer */}
        {showEditor && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 bg-white border border-[#0F2C59] rounded-lg p-6 space-y-4 lg:sticky lg:top-6"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B48A3E]">
                  {editingId ? 'Editar plantilla' : 'Nueva plantilla'}
                </p>
                <h4 className="mt-0.5 font-serif text-lg font-semibold text-[#1A1A1A]">
                  {channel === 'email'
                    ? 'Plantilla de Correo Electrónico'
                    : 'Plantilla de WhatsApp'}
                </h4>
              </div>
              <button
                type="button"
                onClick={resetForm}
                aria-label="Cerrar editor"
                className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7] rounded cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-2">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Canal
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as MessageTemplateChannel)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                >
                  <option value="email">Correo electrónico (Email)</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Nombre de la plantilla *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Confirmación de cita"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                Descripción interna (opcional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Breve nota sobre cuándo usar esta plantilla"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
              />
            </div>

            {channel === 'email' && (
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Asunto del correo *
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej. Confirmación de su cita en {sede} · {codigo}"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                />
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#1A1A1A]">
                  Contenido del mensaje *
                </label>
                <span className="text-[10px] text-[#64748B]">
                  Haz clic en una variable para insertarla
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATE_VARIABLES.map((v) => (
                  <button
                    key={v.token}
                    type="button"
                    onClick={() => insertToken(v.token, 'body')}
                    title={`Insertar ${v.label}`}
                    className="px-2 py-0.5 text-[11px] font-mono text-[#0F2C59] bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] rounded cursor-pointer transition-colors"
                  >
                    {v.token}
                  </button>
                ))}
              </div>
              <textarea
                rows={9}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Redacte el mensaje usando variables como {primer_nombre}, {codigo}, {fecha}, {hora}..."
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] leading-relaxed"
              />
            </div>

            <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:border-[#1A1A1A] rounded-md cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded-md cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Crear plantilla'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
