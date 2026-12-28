import { useMemo, useState } from 'react';
import {
  Building2,
  Cake,
  Check,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminRoleDefinition,
  AuthenticatedStaffProfile,
  PermissionModuleKey,
  RegisteredUser,
  StaffAccount,
  UserProfileType,
} from '../../types/archive';
import {
  formatBirthDateShort,
  getLocalTodayYmd,
  isBirthdayToday,
} from '../../utils/birthdays';

interface AdminUsersTabProps {
  roles: AdminRoleDefinition[];
  staffAccounts: StaffAccount[];
  registeredUsers: RegisteredUser[];
  institutionOptions: string[];
  currentUser: AuthenticatedStaffProfile | null;
  canCreateEdit?: boolean;
  canApproveManage?: boolean;
  canDeleteExport?: boolean;
  savingRoles: boolean;
  onChangeRoles: (roles: AdminRoleDefinition[]) => void;
  onSaveRoles: () => Promise<void>;
  onCreateStaff: (payload: {
    fullName: string;
    cedula: string;
    email: string;
    department: string;
    institution: string;
    roleId: string;
    password?: string;
    birthDate?: string;
  }) => Promise<void>;
  onUpdateStaff: (
    id: string,
    payload: {
      roleId?: string;
      status?: 'Activo' | 'Suspendido';
      institution?: string;
      password?: string;
      birthDate?: string;
    }
  ) => Promise<void>;
  onDeleteStaff: (id: string) => Promise<void>;
  onCreateVisitorUser: (payload: {
    cedula: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    municipality: string;
    parish: string;
    profile: UserProfileType;
    institution?: string;
    password?: string;
    birthDate?: string;
    emailConsent?: boolean;
  }) => Promise<void>;
  onUpdateVisitorUser: (
    id: string,
    payload: Partial<RegisteredUser> & { password?: string }
  ) => Promise<void>;
}

const MODULE_LABELS: Array<{
  key: PermissionModuleKey;
  label: string;
  hint?: string;
  isSubModule?: boolean;
  subModuleOf?: string;
}> = [
  { key: 'dashboard', label: 'Dashboard e Indicadores' },
  {
    key: 'reservations',
    label: 'CRM de Reservaciones (Libros en Sala)',
    hint: 'Acotado a la institución asignada · Crear/Editar: notas y archivólogo · Aprobar/Gestionar: estados y envío de mensajes · Exportar/Eliminar: CSV y anulación',
  },
  {
    key: 'guidedTours',
    label: 'Visitas Guiadas (Escuelas y Turistas)',
    isSubModule: true,
    subModuleOf: 'CRM de Reservaciones',
    hint: 'Acotado a la institución asignada · Crear/Editar: registrar visitas sin cita y notas · Aprobar/Gestionar: estados, confirmación y correo · Exportar/Eliminar: CSV y anulación',
  },
  {
    key: 'loans',
    label: 'Préstamos en Sala',
    hint: 'Acotado a la institución asignada · Crear/Editar: registrar y editar sala · Aprobar/Gestionar: entregar y devolver · Exportar/Eliminar: CSV y anulación',
  },
  {
    key: 'inventory',
    label: 'Base de Datos de Inventario',
    hint: 'Acotado a la institución asignada al funcionario',
  },
  {
    key: 'gazettes',
    label: 'Gacetas Oficiales (Hojas Externas)',
    hint: 'Consulta y registro de decretos y Gacetas Oficiales conectadas en Google Sheets externos',
  },
  {
    key: 'scientificArticles',
    label: 'Artículos Científicos y Publicaciones Seriadas',
    hint: 'Consulta, catalogación y edición de artículos científicos y publicaciones periódicas externas',
  },
  {
    key: 'reports',
    label: 'Reportes de Gestión (Incluye Informe General)',
    hint: 'Consulta 1, varias o todas las instituciones según alcance · Métricas consolidadas e Informe General · Exportar/Eliminar: descarga CSV, JSON, PDF y actas QR',
  },
  {
    key: 'heritageReports',
    label: 'Informes Patrimoniales (Dossier Histórico)',
    hint: 'Redacción y dossier histórico con fuentes documentales · Crear/Editar: generar y guardar informes · Aprobar/Gestionar: envío por correo · Exportar/Eliminar: borrar historial',
  },
  {
    key: 'blog',
    label: 'Blog y Boletines Culturales',
    hint: 'Redacción, publicación de artículos, suscriptores y campañas de boletines por correo',
  },
  {
    key: 'press',
    label: 'Prensa y Eventos',
    hint: 'Redacción, noticias/eventos, suscriptores y email marketing de prensa',
  },
  {
    key: 'config',
    label: 'Configuración General (Datos, Agenda y Google Sheets)',
    hint: 'Módulo contenedor · Ver: acceder a Datos Institucionales, Agenda y Sheets · Crear/Editar: parámetros, catálogos, horarios y webhook · Aprobar/Gestionar: sincronizar todo y recuperar desde Sheets',
  },
  {
    key: 'templates',
    label: 'Plantillas de Mensajes (Email y WhatsApp)',
    isSubModule: true,
    subModuleOf: 'Configuración General',
    hint: 'Reubicado dentro de Configuración General · Crear/Editar: crear y modificar plantillas reutilizables · Exportar/Eliminar: eliminar plantillas',
  },
  {
    key: 'users',
    label: 'Usuarios y Permisos',
    isSubModule: true,
    subModuleOf: 'Configuración General',
    hint: 'Reubicado dentro de Configuración General · Personal acotado por institución · Crear/Editar: registrar personal e investigadores · Aprobar/Gestionar: roles, estados y matriz global · Exportar/Eliminar: CSV y baja de personal',
  },
];

const EMPTY_PERM = {
  view: false,
  createEdit: false,
  approveManage: false,
  exportDelete: false,
};

const PARENT_PERMISSION_FALLBACK: Partial<Record<PermissionModuleKey, PermissionModuleKey>> = {
  guidedTours: 'reservations',
  gazettes: 'inventory',
  scientificArticles: 'inventory',
  heritageReports: 'reports',
  templates: 'config',
};

function resolveDisplayPermission(
  permissions: AdminRoleDefinition['permissions'],
  moduleKey: PermissionModuleKey
) {
  const direct = permissions[moduleKey];
  if (direct) return direct;
  const parentKey = PARENT_PERMISSION_FALLBACK[moduleKey];
  if (parentKey && permissions[parentKey]) return permissions[parentKey];
  return EMPTY_PERM;
}

const USER_PROFILES: UserProfileType[] = [
  'Estudiante de primaria',
  'Estudiante de secundaria',
  'Estudiante universitario',
  'Investigador',
  'Historiador',
];

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminUsersTab({
  roles,
  staffAccounts,
  registeredUsers,
  institutionOptions,
  currentUser,
  canCreateEdit = true,
  canApproveManage = true,
  canDeleteExport = true,
  savingRoles,
  onChangeRoles,
  onSaveRoles,
  onCreateStaff,
  onUpdateStaff,
  onDeleteStaff,
  onCreateVisitorUser,
  onUpdateVisitorUser,
}: AdminUsersTabProps) {
  const [subTab, setSubTab] = useState<'permissions' | 'visitors'>('permissions');
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id ?? '');

  const hasGlobalInstitutionAccess = Boolean(currentUser?.hasGlobalInstitutionAccess);
  const canEditRoleMatrix = hasGlobalInstitutionAccess && canApproveManage;

  const selectableInstitutions = useMemo(() => {
    const base =
      institutionOptions.length > 0
        ? institutionOptions
        : ['Acervo Histórico', 'Casa de la Capitulación', 'Museo Histórico Rafael Urdaneta'];
    return Array.from(new Set(base));
  }, [institutionOptions]);

  const allowedCreationRoles = useMemo(
    () =>
      roles.filter(
        (r) =>
          hasGlobalInstitutionAccess ||
          (r.id !== 'role-superadmin' && r.institutionScope !== 'all')
      ),
    [roles, hasGlobalInstitutionAccess]
  );

  const defaultStaffInstitution = hasGlobalInstitutionAccess
    ? selectableInstitutions[0] || 'Acervo Histórico'
    : currentUser?.institution || selectableInstitutions[0] || 'Acervo Histórico';

  // Staff creation form & inline password / birthday editing
  const todayYmd = getLocalTodayYmd().ymd;
  const [showNewStaff, setShowNewStaff] = useState<boolean>(false);
  const [staffName, setStaffName] = useState<string>('');
  const [staffCedula, setStaffCedula] = useState<string>('');
  const [staffEmail, setStaffEmail] = useState<string>('');
  const [staffBirthDate, setStaffBirthDate] = useState<string>('');
  const [staffPassword, setStaffPassword] = useState<string>('');
  const [showNewStaffPassword, setShowNewStaffPassword] = useState<boolean>(false);
  const [staffDept, setStaffDept] = useState<string>('Sala de Lectura');
  const [staffInstitution, setStaffInstitution] = useState<string>(
    defaultStaffInstitution
  );
  const [staffRole, setStaffRole] = useState<string>(
    allowedCreationRoles[0]?.id ?? roles[0]?.id ?? ''
  );
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);
  const [editingStaffPasswordId, setEditingStaffPasswordId] = useState<string | null>(null);
  const [inlineStaffPassword, setInlineStaffPassword] = useState<string>('');
  const [showInlineStaffPassword, setShowInlineStaffPassword] = useState<boolean>(false);
  const [editingStaffBirthDateId, setEditingStaffBirthDateId] = useState<string | null>(null);
  const [inlineStaffBirthDate, setInlineStaffBirthDate] = useState<string>('');
  const [savingPasswordId, setSavingPasswordId] = useState<string | null>(null);
  const [savingBirthDateId, setSavingBirthDateId] = useState<string | null>(null);

  // Visitors directory
  const [visitorSearch, setVisitorSearch] = useState<string>('');
  const [profileFilter, setProfileFilter] = useState<'Todos' | UserProfileType>('Todos');
  const [showNewVisitor, setShowNewVisitor] = useState<boolean>(false);
  const [showNewVisitorPassword, setShowNewVisitorPassword] = useState<boolean>(false);
  const [editingVisitorPasswordId, setEditingVisitorPasswordId] = useState<string | null>(null);
  const [inlineVisitorPassword, setInlineVisitorPassword] = useState<string>('');
  const [showInlineVisitorPassword, setShowInlineVisitorPassword] = useState<boolean>(false);
  const [editingVisitorBirthDateId, setEditingVisitorBirthDateId] = useState<string | null>(null);
  const [inlineVisitorBirthDate, setInlineVisitorBirthDate] = useState<string>('');
  const [newVisitor, setNewVisitor] = useState<{
    cedula: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    municipality: string;
    parish: string;
    profile: UserProfileType;
    institution: string;
    password: string;
    birthDate: string;
    emailConsent: boolean;
  }>({
    cedula: '',
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    municipality: 'Maracaibo',
    parish: '',
    profile: 'Investigador',
    institution: defaultStaffInstitution,
    password: '',
    birthDate: '',
    emailConsent: false,
  });

  const activeRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  const filteredVisitors = useMemo(() => {
    const q = visitorSearch.trim().toLowerCase();
    return registeredUsers.filter((u) => {
      if (profileFilter !== 'Todos' && u.profile !== profileFilter) return false;
      if (!q) return true;
      return [
        u.id,
        u.cedula,
        u.firstName,
        u.lastName,
        u.email,
        u.municipality,
        u.parish,
        u.profile,
        u.institution || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [registeredUsers, visitorSearch, profileFilter]);

  const togglePermission = (
    moduleKey: PermissionModuleKey,
    action: 'view' | 'createEdit' | 'approveManage' | 'exportDelete'
  ) => {
    if (
      !activeRole ||
      activeRole.isProtected ||
      activeRole.id === 'role-superadmin' ||
      !canEditRoleMatrix
    ) {
      return;
    }
    onChangeRoles(
      roles.map((r) => {
        if (r.id !== activeRole.id) return r;
        const currentMod = resolveDisplayPermission(r.permissions, moduleKey);
        return {
          ...r,
          permissions: {
            ...r.permissions,
            [moduleKey]: {
              ...currentMod,
              [action]: !currentMod[action],
            },
          },
        };
      })
    );
  };

  const setRoleInstitutionScope = (scope: 'assigned' | 'all') => {
    if (
      !activeRole ||
      activeRole.isProtected ||
      activeRole.id === 'role-superadmin' ||
      !canEditRoleMatrix
    ) {
      return;
    }
    onChangeRoles(
      roles.map((r) =>
        r.id === activeRole.id ? { ...r, institutionScope: scope } : r
      )
    );
  };

  const handleExportVisitorsCsv = () => {
    if (!canDeleteExport) return;
    const headers = [
      'ID_Usuario',
      'Cedula',
      'Nombre',
      'Apellido',
      'Telefono',
      'Email',
      'Municipio',
      'Parroquia',
      'Institucion',
      'Perfil',
      'Fecha_Cumpleanos',
      'Autoriza_Emails',
      'Fecha_Baja_Email',
    ];
    const rows = filteredVisitors.map((u) =>
      [
        u.id,
        u.cedula,
        u.firstName,
        u.lastName,
        u.phone,
        u.email,
        u.municipality,
        u.parish,
        u.institution || 'Acervo Histórico',
        u.profile,
        u.birthDate || '',
        u.emailConsent === false ? 'No' : 'Sí',
        u.emailUnsubscribedAt || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const blob = new Blob(['\uFEFF' + [headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `investigadores_registrados_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Institutional Scope & Role Matrix Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 text-xs text-[#1A1A1A]">
          <Building2 className="w-4 h-4 text-[#B48A3E] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#0F2C59]">
              {hasGlobalInstitutionAccess
                ? 'Alcance global multi-institución:'
                : `Institución asignada: ${currentUser?.institution || defaultStaffInstitution}`}
            </span>{' '}
            <span className="text-[#4A5568]">
              {hasGlobalInstitutionAccess
                ? 'Gestiona personal de todas las instituciones y la matriz global de permisos.'
                : 'Solo visualiza y gestiona cuentas de personal pertenecientes a su institución (sin modificar roles globales).'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] shrink-0">
          <span
            className={`px-2 py-0.5 rounded border ${
              canCreateEdit
                ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                : 'bg-[#F1F5F9] text-[#4A5568] border-[#CBD5E1]'
            }`}
          >
            {canCreateEdit ? 'Crear / Editar activo' : 'Solo lectura altas'}
          </span>
          <span
            className={`px-2 py-0.5 rounded border ${
              canApproveManage
                ? 'bg-[#EFF6FF] text-[#0F2C59] border-[#BFDBFE]'
                : 'bg-[#F1F5F9] text-[#4A5568] border-[#CBD5E1]'
            }`}
          >
            {canApproveManage ? 'Aprobar / Gestionar activo' : 'Sin cambios de rol/estado'}
          </span>
          <span
            className={`px-2 py-0.5 rounded border ${
              canDeleteExport
                ? 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                : 'bg-[#F1F5F9] text-[#4A5568] border-[#CBD5E1]'
            }`}
          >
            {canDeleteExport ? 'Exportar / Eliminar activo' : 'Sin exportación/baja'}
          </span>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-2 inline-flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setSubTab('permissions')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'permissions'
              ? 'bg-[#0F2C59] text-white'
              : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
          }`}
        >
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          <span>Matriz de Permisos y Personal</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('visitors')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'visitors'
              ? 'bg-[#0F2C59] text-white'
              : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
          }`}
        >
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>Perfiles de Usuarios ({registeredUsers.length})</span>
        </button>
      </div>

      {/* SUB-TAB 1: PERMISSIONS MATRIX & STAFF */}
      {subTab === 'permissions' && (
        <div className="space-y-6">
          {/* Role Matrix Editor */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#1A1A1A]">
                  Matriz de Permisos por Rol Institucional
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
                  Defina los privilegios granulares de visualización, edición, aprobación y exportación para cada perfil operativo. El submódulo <span className="font-medium text-[#1A1A1A]">Usuarios y Permisos</span> se gestiona dentro de <span className="font-medium text-[#1A1A1A]">Configuración General</span> y conserva su control independiente en la matriz.
                </p>
              </div>
              {canEditRoleMatrix ? (
                <button
                  type="button"
                  disabled={savingRoles}
                  onClick={() => void onSaveRoles()}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer shrink-0"
                >
                  {savingRoles ? 'Guardando...' : 'Guardar matriz de permisos'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#4A5568] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md shrink-0">
                  <Lock className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>
                    {!hasGlobalInstitutionAccess
                      ? 'Solo perfiles rectores editan la matriz global'
                      : 'Requiere permiso «Aprobar / Gestionar»'}
                  </span>
                </span>
              )}
            </div>

            {/* Role Selector Tabs */}
            <div className="flex flex-wrap gap-2">
              {roles.map((role) => (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedRoleId(role.id)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    activeRole?.id === role.id
                      ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                      : 'bg-[#F9F9F7] text-[#1A1A1A] border-[#E2E8F0] hover:border-[#0F2C59]'
                  }`}
                >
                  {role.name}
                </button>
              ))}
            </div>

            {activeRole && (
              <div className="space-y-4">
                <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-[#4A5568]">
                    <span className="font-semibold text-[#1A1A1A]">{activeRole.name}:</span>{' '}
                    {activeRole.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                      Alcance en colecciones:
                    </span>
                    <select
                      aria-label={`Alcance institucional de ${activeRole.name}`}
                      value={
                        activeRole.id === 'role-superadmin'
                          ? 'all'
                          : activeRole.institutionScope === 'all'
                            ? 'all'
                            : 'assigned'
                      }
                      disabled={
                        Boolean(
                          activeRole.isProtected ||
                            activeRole.id === 'role-superadmin' ||
                            !canEditRoleMatrix
                        )
                      }
                      onChange={(e) =>
                        setRoleInstitutionScope(
                          e.target.value === 'all' ? 'all' : 'assigned'
                        )
                      }
                      className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded text-[#0F2C59] disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                      <option value="assigned">
                        Solo institución asignada al usuario
                      </option>
                      <option value="all">
                        Todas las instituciones (Ente Rector)
                      </option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto border border-[#E2E8F0] rounded-md">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                        <th className="py-3 px-5">Módulo del Sistema</th>
                        <th className="py-3 px-4 text-center">Ver</th>
                        <th className="py-3 px-4 text-center">Crear / Editar</th>
                        <th className="py-3 px-4 text-center">Aprobar / Gestionar</th>
                        <th className="py-3 px-4 text-center">Exportar / Eliminar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                      {MODULE_LABELS.map((mod) => {
                        const perm = resolveDisplayPermission(activeRole.permissions, mod.key);
                        const lockedRole = Boolean(
                          activeRole.isProtected ||
                            activeRole.id === 'role-superadmin' ||
                            !canEditRoleMatrix
                        );
                        return (
                          <tr
                            key={mod.key}
                            className={`hover:bg-[#F9F9F7] ${
                              mod.isSubModule ? 'bg-[#FCFCFA]' : ''
                            }`}
                          >
                            <td
                              className={`py-3 ${
                                mod.isSubModule
                                  ? 'pl-9 pr-5 border-l-4 border-l-[#B48A3E]/60'
                                  : 'px-5'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium text-[#1A1A1A]">
                                  {mod.isSubModule ? `↳ ${mod.label}` : mod.label}
                                </span>
                                {mod.isSubModule && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] rounded">
                                    Submódulo de {mod.subModuleOf || 'Configuración General'}
                                  </span>
                                )}
                              </div>
                              {mod.hint && (
                                <span className="text-[11px] text-[#4A5568] block mt-0.5">
                                  {mod.hint}
                                </span>
                              )}
                            </td>
                            {(
                              [
                                'view',
                                'createEdit',
                                'approveManage',
                                'exportDelete',
                              ] as const
                            ).map((act) => (
                              <td key={act} className="py-3 px-4 text-center">
                                <input
                                  type="checkbox"
                                  checked={perm[act]}
                                  disabled={lockedRole}
                                  aria-label={`${activeRole.name} - ${mod.label} - ${act}`}
                                  onChange={() => togglePermission(mod.key, act)}
                                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Institutional Staff Directory */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                  Personal Institucional y Asignación de Roles
                </h3>
                <p className="mt-0.5 text-xs text-[#4A5568]">
                  Funcionarios autorizados para operar áreas de archivo, sala de lectura y edición del Blog.
                </p>
              </div>
              {canCreateEdit ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!staffRole || !allowedCreationRoles.some((r) => r.id === staffRole)) {
                      setStaffRole(allowedCreationRoles[0]?.id ?? '');
                    }
                    setShowNewStaff((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Agregar funcionario</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#4A5568] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md shrink-0">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Alta restringida por rol</span>
                </span>
              )}
            </div>

            {canCreateEdit && showNewStaff && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const resolvedRoleId = allowedCreationRoles.some((r) => r.id === staffRole)
                    ? staffRole
                    : allowedCreationRoles[0]?.id ?? '';
                  if (!resolvedRoleId) return;
                  await onCreateStaff({
                    fullName: staffName,
                    cedula: staffCedula,
                    email: staffEmail,
                    department: staffDept,
                    institution: hasGlobalInstitutionAccess
                      ? staffInstitution
                      : defaultStaffInstitution,
                    roleId: resolvedRoleId,
                    password: staffPassword.trim() || undefined,
                    birthDate: staffBirthDate.trim() || undefined,
                  });
                  setStaffName('');
                  setStaffCedula('');
                  setStaffEmail('');
                  setStaffBirthDate('');
                  setStaffPassword('');
                  setShowNewStaff(false);
                }}
                className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Cédula *
                  </label>
                  <input
                    type="text"
                    required
                    value={staffCedula}
                    onChange={(e) => setStaffCedula(e.target.value)}
                    placeholder="V-18.000.000"
                    className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Correo electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Contraseña de acceso
                  </label>
                  <div className="relative">
                    <input
                      type={showNewStaffPassword ? 'text' : 'password'}
                      minLength={4}
                      maxLength={128}
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder="Mín. 4 caracteres"
                      className="w-full pl-3 pr-8 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewStaffPassword((prev) => !prev)}
                      aria-label="Mostrar u ocultar contraseña"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#4A5568] hover:text-[#0F2C59] cursor-pointer"
                    >
                      {showNewStaffPassword ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Institución *
                  </label>
                  <select
                    value={
                      hasGlobalInstitutionAccess
                        ? staffInstitution
                        : defaultStaffInstitution
                    }
                    disabled={!hasGlobalInstitutionAccess}
                    onChange={(e) => setStaffInstitution(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded disabled:opacity-70"
                  >
                    {hasGlobalInstitutionAccess && (
                      <option value="Todas las instituciones">
                        Todas las instituciones (Ente Rector)
                      </option>
                    )}
                    {selectableInstitutions.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Coordinación / Área *
                  </label>
                  <input
                    type="text"
                    required
                    value={staffDept}
                    onChange={(e) => setStaffDept(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Rol asignado *
                  </label>
                  <select
                    value={
                      allowedCreationRoles.some((r) => r.id === staffRole)
                        ? staffRole
                        : allowedCreationRoles[0]?.id ?? ''
                    }
                    onChange={(e) => setStaffRole(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                  >
                    {allowedCreationRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Fecha de cumpleaños
                  </label>
                  <input
                    type="date"
                    min="1900-01-01"
                    max={todayYmd}
                    value={staffBirthDate}
                    onChange={(e) => setStaffBirthDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <div className="md:col-span-1 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewStaff(false)}
                    className="px-3 py-1.5 text-xs border border-[#E2E8F0] bg-white rounded cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F2C59] rounded cursor-pointer"
                  >
                    Guardar
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto border border-[#E2E8F0] rounded-md">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-3 px-4">Funcionario</th>
                    <th className="py-3 px-4">Institución</th>
                    <th className="py-3 px-4">Coordinación</th>
                    <th className="py-3 px-4">Rol en Matriz</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4">Cumpleaños</th>
                    <th className="py-3 px-4">Contraseña</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                  {staffAccounts.map((st) => {
                    const isProtectedAccount = Boolean(
                      st.isProtected ||
                        st.email.toLowerCase() === 'edgar@morales.com' ||
                        st.roleId === 'role-superadmin'
                    );
                    const canEditStaffPassword =
                      (canCreateEdit || canApproveManage) &&
                      (!isProtectedAccount ||
                        currentUser?.id === st.id ||
                        Boolean(currentUser?.isProtected));
                    const canEditStaffBirthDate =
                      (canCreateEdit || canApproveManage) &&
                      (!isProtectedAccount ||
                        currentUser?.id === st.id ||
                        Boolean(currentUser?.isProtected));
                    const isEditingPassword = editingStaffPasswordId === st.id;
                    const isEditingBirthDate = editingStaffBirthDateId === st.id;
                    const staffBirthdayToday = isBirthdayToday(st.birthDate);
                    return (
                      <tr key={st.id} className="hover:bg-[#F9F9F7]">
                        <td className="py-2.5 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-[#1A1A1A]">{st.fullName}</p>
                            <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#0F2C59] bg-[#F1F5F9] border border-[#CBD5E1] rounded">
                              {st.staffCode || st.id}
                            </span>
                            {isProtectedAccount && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] rounded">
                                <Lock className="w-2.5 h-2.5 text-[#B48A3E]" aria-hidden="true" />
                                Protegido
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-xs text-[#4A5568]">
                            {st.cedula} · {st.email}
                          </p>
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={st.institution || 'Acervo Histórico'}
                            disabled={
                              isProtectedAccount ||
                              !hasGlobalInstitutionAccess ||
                              !canApproveManage
                            }
                            aria-label={`Institución de ${st.fullName}`}
                            onChange={(e) =>
                              void onUpdateStaff(st.id, {
                                institution: e.target.value,
                              })
                            }
                            className="px-2.5 py-1 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded disabled:opacity-75 disabled:cursor-not-allowed max-w-[200px]"
                          >
                            {(hasGlobalInstitutionAccess ||
                              st.institution === 'Todas las instituciones') && (
                              <option value="Todas las instituciones">
                                Todas las instituciones
                              </option>
                            )}
                            {Array.from(
                              new Set([
                                ...selectableInstitutions,
                                ...(st.institution &&
                                st.institution !== 'Todas las instituciones'
                                  ? [st.institution]
                                  : []),
                              ])
                            ).map((inst) => (
                              <option key={inst} value={inst}>
                                {inst}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#4A5568]">
                          {st.department}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={st.roleId}
                            disabled={isProtectedAccount || !canApproveManage}
                            aria-label={`Rol de ${st.fullName}`}
                            onChange={(e) =>
                              void onUpdateStaff(st.id, { roleId: e.target.value })
                            }
                            className="px-2.5 py-1 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded disabled:opacity-75 disabled:cursor-not-allowed"
                          >
                            {roles
                              .filter(
                                (r) =>
                                  hasGlobalInstitutionAccess ||
                                  (r.id !== 'role-superadmin' &&
                                    r.institutionScope !== 'all') ||
                                  r.id === st.roleId
                              )
                              .map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            disabled={isProtectedAccount || !canApproveManage}
                            onClick={() =>
                              void onUpdateStaff(st.id, {
                                status: st.status === 'Activo' ? 'Suspendido' : 'Activo',
                              })
                            }
                            className={`px-2.5 py-0.5 text-xs font-medium border rounded ${
                              isProtectedAccount || !canApproveManage
                                ? 'cursor-not-allowed opacity-75'
                                : 'cursor-pointer'
                            } ${
                              st.status === 'Activo'
                                ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                                : 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]'
                            }`}
                          >
                            {st.status}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {isEditingBirthDate ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                setSavingBirthDateId(st.id);
                                try {
                                  await onUpdateStaff(st.id, {
                                    birthDate: inlineStaffBirthDate.trim(),
                                  });
                                  setEditingStaffBirthDateId(null);
                                  setInlineStaffBirthDate('');
                                } finally {
                                  setSavingBirthDateId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1"
                            >
                              <input
                                type="date"
                                min="1900-01-01"
                                max={todayYmd}
                                autoFocus
                                value={inlineStaffBirthDate}
                                onChange={(e) => setInlineStaffBirthDate(e.target.value)}
                                aria-label={`Fecha de cumpleaños de ${st.fullName}`}
                                className="px-2 py-1 text-xs bg-white border border-[#0F2C59] rounded"
                              />
                              <button
                                type="submit"
                                disabled={savingBirthDateId === st.id}
                                title="Guardar cumpleaños"
                                className="p-1 text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStaffBirthDateId(null);
                                  setInlineStaffBirthDate('');
                                }}
                                title="Cancelar"
                                className="p-1 text-[#4A5568] bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </form>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              {staffBirthdayToday && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded">
                                  <Cake className="w-3 h-3 text-[#B48A3E]" aria-hidden="true" />
                                  Hoy
                                </span>
                              )}
                              <span
                                className={`text-xs font-mono ${
                                  st.birthDate ? 'text-[#1A1A1A]' : 'text-[#4A5568]'
                                }`}
                              >
                                {formatBirthDateShort(st.birthDate)}
                              </span>
                              {canEditStaffBirthDate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStaffBirthDateId(st.id);
                                    setInlineStaffBirthDate(st.birthDate || '');
                                  }}
                                  aria-label={`Editar fecha de cumpleaños de ${st.fullName}`}
                                  className="px-2 py-0.5 text-[11px] font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded cursor-pointer"
                                >
                                  {st.birthDate ? 'Editar' : 'Asignar'}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {isEditingPassword ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const trimmed = inlineStaffPassword.trim();
                                if (trimmed.length < 4) return;
                                setSavingPasswordId(st.id);
                                try {
                                  await onUpdateStaff(st.id, { password: trimmed });
                                  setEditingStaffPasswordId(null);
                                  setInlineStaffPassword('');
                                  setShowInlineStaffPassword(false);
                                } finally {
                                  setSavingPasswordId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1"
                            >
                              <div className="relative">
                                <input
                                  type={showInlineStaffPassword ? 'text' : 'password'}
                                  required
                                  minLength={4}
                                  maxLength={128}
                                  autoFocus
                                  value={inlineStaffPassword}
                                  onChange={(e) => setInlineStaffPassword(e.target.value)}
                                  placeholder="Nueva clave"
                                  aria-label={`Nueva contraseña para ${st.fullName}`}
                                  className="w-32 pl-2 pr-6 py-1 text-xs bg-white border border-[#0F2C59] rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowInlineStaffPassword((prev) => !prev)}
                                  aria-label="Mostrar u ocultar contraseña"
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#4A5568] hover:text-[#0F2C59] cursor-pointer"
                                >
                                  {showInlineStaffPassword ? (
                                    <EyeOff className="w-3 h-3" aria-hidden="true" />
                                  ) : (
                                    <Eye className="w-3 h-3" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                              <button
                                type="submit"
                                disabled={
                                  savingPasswordId === st.id ||
                                  inlineStaffPassword.trim().length < 4
                                }
                                title="Guardar contraseña"
                                className="p-1 text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStaffPasswordId(null);
                                  setInlineStaffPassword('');
                                  setShowInlineStaffPassword(false);
                                }}
                                title="Cancelar"
                                className="p-1 text-[#4A5568] bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </form>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 text-[11px] font-medium border rounded ${
                                  st.hasPassword
                                    ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                                    : 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]'
                                }`}
                              >
                                {st.hasPassword ? 'Configurada' : 'Sin clave'}
                              </span>
                              {canEditStaffPassword && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStaffPasswordId(st.id);
                                    setInlineStaffPassword('');
                                    setShowInlineStaffPassword(false);
                                  }}
                                  aria-label={`${st.hasPassword ? 'Cambiar' : 'Crear'} contraseña de ${st.fullName}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded cursor-pointer"
                                >
                                  <KeyRound className="w-3 h-3 text-[#B48A3E]" aria-hidden="true" />
                                  <span>{st.hasPassword ? 'Cambiar' : 'Crear'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {isProtectedAccount ? (
                            <span className="text-[11px] font-medium text-[#4A5568]">
                              No eliminable
                            </span>
                          ) : !canDeleteExport ? (
                            <span className="text-[11px] text-[#4A5568]">
                              Protegido por rol
                            </span>
                          ) : confirmDeleteStaffId === st.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteStaffId(null)}
                                className="px-2 py-1 text-[11px] bg-white border border-[#E2E8F0] rounded text-[#4A5568] cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteStaffId(null);
                                  void onDeleteStaff(st.id);
                                }}
                                className="px-2 py-1 text-[11px] font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded cursor-pointer"
                              >
                                Confirmar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStaffId(st.id)}
                              aria-label={`Eliminar cuenta de ${st.fullName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span>Eliminar</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: REGISTERED VISITORS / RESEARCHER PROFILES */}
      {subTab === 'visitors' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search
                  className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={visitorSearch}
                  onChange={(e) => setVisitorSearch(e.target.value)}
                  placeholder="Buscar por cédula, nombre, municipio o correo..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <select
                value={profileFilter}
                onChange={(e) =>
                  setProfileFilter(e.target.value as 'Todos' | UserProfileType)
                }
                className="px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
              >
                <option value="Todos">Todos los perfiles</option>
                {USER_PROFILES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canDeleteExport && (
                <button
                  type="button"
                  onClick={handleExportVisitorsCsv}
                  disabled={filteredVisitors.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md cursor-pointer shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Exportar CSV</span>
                </button>
              )}

              {canCreateEdit ? (
                <button
                  type="button"
                  onClick={() => setShowNewVisitor((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer shrink-0"
                >
                  <UserPlus className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                  <span>Registrar investigador</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[#4A5568] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Registro restringido por rol</span>
                </span>
              )}
            </div>
          </div>

          {canCreateEdit && showNewVisitor && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreateVisitorUser({
                  ...newVisitor,
                  institution: hasGlobalInstitutionAccess
                    ? newVisitor.institution
                    : defaultStaffInstitution,
                  password: newVisitor.password.trim() || undefined,
                  birthDate: newVisitor.birthDate.trim() || undefined,
                  emailConsent: newVisitor.emailConsent,
                });
                setNewVisitor({
                  cedula: '',
                  firstName: '',
                  lastName: '',
                  phone: '',
                  email: '',
                  municipality: 'Maracaibo',
                  parish: '',
                  profile: 'Investigador',
                  institution: defaultStaffInstitution,
                  password: '',
                  birthDate: '',
                  emailConsent: false,
                });
                setShowNewVisitorPassword(false);
                setShowNewVisitor(false);
              }}
              className="bg-white border border-[#E2E8F0] rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  N° de Cédula *
                </label>
                <input
                  type="text"
                  required
                  value={newVisitor.cedula}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, cedula: e.target.value })
                  }
                  placeholder="V-20.123.456"
                  className="w-full px-3 py-1.5 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Perfil de usuario *
                </label>
                <select
                  value={newVisitor.profile}
                  onChange={(e) =>
                    setNewVisitor({
                      ...newVisitor,
                      profile: e.target.value as UserProfileType,
                    })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                >
                  {USER_PROFILES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  value={newVisitor.firstName}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, firstName: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Apellido *
                </label>
                <input
                  type="text"
                  required
                  value={newVisitor.lastName}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, lastName: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Teléfono *
                </label>
                <input
                  type="text"
                  required
                  value={newVisitor.phone}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, phone: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  value={newVisitor.email}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, email: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Institución asociada *
                </label>
                <select
                  value={
                    hasGlobalInstitutionAccess
                      ? newVisitor.institution
                      : defaultStaffInstitution
                  }
                  disabled={!hasGlobalInstitutionAccess}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, institution: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  {selectableInstitutions.map((inst) => (
                    <option key={inst} value={inst}>
                      {inst}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Municipio *
                </label>
                <input
                  type="text"
                  required
                  value={newVisitor.municipality}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, municipality: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Parroquia *
                </label>
                <input
                  type="text"
                  required
                  value={newVisitor.parish}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, parish: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Fecha de cumpleaños
                </label>
                <input
                  type="date"
                  min="1900-01-01"
                  max={todayYmd}
                  value={newVisitor.birthDate}
                  onChange={(e) =>
                    setNewVisitor({ ...newVisitor, birthDate: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-2 flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Contraseña de acceso (opcional)
                  </label>
                  <div className="relative">
                    <input
                      type={showNewVisitorPassword ? 'text' : 'password'}
                      minLength={4}
                      maxLength={128}
                      value={newVisitor.password}
                      onChange={(e) =>
                        setNewVisitor({ ...newVisitor, password: e.target.value })
                      }
                      placeholder="Mín. 4 caracteres"
                      className="w-full pl-3 pr-8 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewVisitorPassword((prev) => !prev)}
                      aria-label="Mostrar u ocultar contraseña"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#4A5568] hover:text-[#0F2C59] cursor-pointer"
                    >
                      {showNewVisitorPassword ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F2C59] rounded cursor-pointer shrink-0"
                >
                  Guardar
                </button>
              </div>
              <div className="sm:col-span-2 lg:col-span-4 pt-1">
                <label className="flex items-start gap-2 p-2.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newVisitor.emailConsent}
                    onChange={(e) =>
                      setNewVisitor({ ...newVisitor, emailConsent: e.target.checked })
                    }
                    className="mt-0.5 rounded border-[#CBD5E1] text-[#0F2C59]"
                  />
                  <span className="text-xs text-[#1A1A1A] leading-snug">
                    <strong>Autoriza recepción de correos electrónicos (Anti-Spam):</strong>{' '}
                    Indique si el investigador autorizó al Acervo Histórico a enviarle correos informativos y entregas del Blog.
                  </span>
                </label>
              </div>
            </form>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-3 px-4">ID Usuario</th>
                    <th className="py-3 px-4">Cédula</th>
                    <th className="py-3 px-4">Investigador / Visitante</th>
                    <th className="py-3 px-4">Institución</th>
                    <th className="py-3 px-4">Contacto</th>
                    <th className="py-3 px-4">Municipio y Parroquia</th>
                    <th className="py-3 px-4">Perfil de Usuario</th>
                    <th className="py-3 px-4">Cumpleaños</th>
                    <th className="py-3 px-4">Autorización Email</th>
                    <th className="py-3 px-5">Contraseña</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                  {filteredVisitors.map((u) => {
                    const isEditingVisitorPw = editingVisitorPasswordId === u.id;
                    const isEditingVisitorBd = editingVisitorBirthDateId === u.id;
                    const visitorBirthdayToday = isBirthdayToday(u.birthDate);
                    return (
                      <tr key={u.id} className="hover:bg-[#F9F9F7]">
                        <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0F2C59] whitespace-nowrap">
                          {u.id}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-[#4A5568] whitespace-nowrap">
                          {u.cedula}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-[#1A1A1A]">
                          {u.firstName} {u.lastName}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#4A5568]">
                          {canCreateEdit && hasGlobalInstitutionAccess ? (
                            <select
                              value={u.institution || 'Acervo Histórico'}
                              aria-label={`Institución de ${u.firstName} ${u.lastName}`}
                              onChange={(e) =>
                                void onUpdateVisitorUser(u.id, {
                                  institution: e.target.value,
                                })
                              }
                              className="px-2 py-1 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A] max-w-[190px]"
                            >
                              {Array.from(
                                new Set([
                                  ...selectableInstitutions,
                                  ...(u.institution ? [u.institution] : []),
                                ])
                              ).map((inst) => (
                                <option key={inst} value={inst}>
                                  {inst}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span>{u.institution || 'Acervo Histórico'}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#4A5568]">
                          <p>{u.email}</p>
                          <p className="font-mono">{u.phone}</p>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#4A5568]">
                          {u.municipality} · {u.parish}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={u.profile}
                            disabled={!canCreateEdit}
                            aria-label={`Perfil de ${u.firstName} ${u.lastName}`}
                            onChange={(e) =>
                              void onUpdateVisitorUser(u.id, {
                                profile: e.target.value as UserProfileType,
                              })
                            }
                            className="px-2.5 py-1 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A] disabled:opacity-75 disabled:cursor-not-allowed"
                          >
                            {USER_PROFILES.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {isEditingVisitorBd ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                setSavingBirthDateId(u.id);
                                try {
                                  await onUpdateVisitorUser(u.id, {
                                    birthDate: inlineVisitorBirthDate.trim(),
                                  });
                                  setEditingVisitorBirthDateId(null);
                                  setInlineVisitorBirthDate('');
                                } finally {
                                  setSavingBirthDateId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1"
                            >
                              <input
                                type="date"
                                min="1900-01-01"
                                max={todayYmd}
                                autoFocus
                                value={inlineVisitorBirthDate}
                                onChange={(e) => setInlineVisitorBirthDate(e.target.value)}
                                aria-label={`Fecha de cumpleaños de ${u.firstName} ${u.lastName}`}
                                className="px-2 py-1 text-xs bg-white border border-[#0F2C59] rounded"
                              />
                              <button
                                type="submit"
                                disabled={savingBirthDateId === u.id}
                                title="Guardar cumpleaños"
                                className="p-1 text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVisitorBirthDateId(null);
                                  setInlineVisitorBirthDate('');
                                }}
                                title="Cancelar"
                                className="p-1 text-[#4A5568] bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </form>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              {visitorBirthdayToday && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded">
                                  <Cake className="w-3 h-3 text-[#B48A3E]" aria-hidden="true" />
                                  Hoy
                                </span>
                              )}
                              <span
                                className={`text-xs font-mono ${
                                  u.birthDate ? 'text-[#1A1A1A]' : 'text-[#4A5568]'
                                }`}
                              >
                                {formatBirthDateShort(u.birthDate)}
                              </span>
                              {canCreateEdit && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVisitorBirthDateId(u.id);
                                    setInlineVisitorBirthDate(u.birthDate || '');
                                  }}
                                  aria-label={`Editar fecha de cumpleaños de ${u.firstName} ${u.lastName}`}
                                  className="px-2 py-0.5 text-[11px] font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded cursor-pointer"
                                >
                                  {u.birthDate ? 'Editar' : 'Asignar'}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${
                                u.emailConsent === false
                                  ? u.emailUnsubscribedAt
                                    ? 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]'
                                    : 'text-[#4A5568] bg-[#F1F5F9] border-[#CBD5E1]'
                                  : 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                              }`}
                            >
                              {u.emailConsent === false
                                ? u.emailUnsubscribedAt
                                  ? 'Dado de baja'
                                  : 'No autoriza'
                                : 'Autorizado'}
                            </span>
                            {u.emailConsent === false && u.emailUnsubscribedAt && (
                              <span className="text-[10px] font-mono text-[#4A5568]">
                                Baja:{' '}
                                {new Date(u.emailUnsubscribedAt).toLocaleDateString(
                                  'es-VE'
                                )}
                              </span>
                            )}
                            {canCreateEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onUpdateVisitorUser(u.id, {
                                    emailConsent: u.emailConsent === false,
                                  })
                                }
                                className="text-[10px] font-medium text-[#0F2C59] hover:underline cursor-pointer"
                              >
                                {u.emailConsent === false
                                  ? 'Reactivar autorización'
                                  : 'Dar de baja'}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-5 whitespace-nowrap">
                          {isEditingVisitorPw ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const trimmed = inlineVisitorPassword.trim();
                                if (trimmed.length < 4) return;
                                setSavingPasswordId(u.id);
                                try {
                                  await onUpdateVisitorUser(u.id, { password: trimmed });
                                  setEditingVisitorPasswordId(null);
                                  setInlineVisitorPassword('');
                                  setShowInlineVisitorPassword(false);
                                } finally {
                                  setSavingPasswordId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1"
                            >
                              <div className="relative">
                                <input
                                  type={showInlineVisitorPassword ? 'text' : 'password'}
                                  required
                                  minLength={4}
                                  maxLength={128}
                                  autoFocus
                                  value={inlineVisitorPassword}
                                  onChange={(e) => setInlineVisitorPassword(e.target.value)}
                                  placeholder="Nueva clave"
                                  aria-label={`Nueva contraseña para ${u.firstName} ${u.lastName}`}
                                  className="w-32 pl-2 pr-6 py-1 text-xs bg-white border border-[#0F2C59] rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowInlineVisitorPassword((prev) => !prev)
                                  }
                                  aria-label="Mostrar u ocultar contraseña"
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#4A5568] hover:text-[#0F2C59] cursor-pointer"
                                >
                                  {showInlineVisitorPassword ? (
                                    <EyeOff className="w-3 h-3" aria-hidden="true" />
                                  ) : (
                                    <Eye className="w-3 h-3" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                              <button
                                type="submit"
                                disabled={
                                  savingPasswordId === u.id ||
                                  inlineVisitorPassword.trim().length < 4
                                }
                                title="Guardar contraseña"
                                className="p-1 text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVisitorPasswordId(null);
                                  setInlineVisitorPassword('');
                                  setShowInlineVisitorPassword(false);
                                }}
                                title="Cancelar"
                                className="p-1 text-[#4A5568] bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </form>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 text-[11px] font-medium border rounded ${
                                  u.hasPassword
                                    ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                                    : 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]'
                                }`}
                              >
                                {u.hasPassword ? 'Configurada' : 'Sin clave'}
                              </span>
                              {canCreateEdit && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVisitorPasswordId(u.id);
                                    setInlineVisitorPassword('');
                                    setShowInlineVisitorPassword(false);
                                  }}
                                  aria-label={`${u.hasPassword ? 'Cambiar' : 'Crear'} contraseña de ${u.firstName} ${u.lastName}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded cursor-pointer"
                                >
                                  <KeyRound className="w-3 h-3 text-[#B48A3E]" aria-hidden="true" />
                                  <span>{u.hasPassword ? 'Cambiar' : 'Crear'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
