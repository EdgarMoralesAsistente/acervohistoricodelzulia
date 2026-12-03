import { useMemo, useState } from 'react';
import { Lock, Plus, Search, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import type {
  AdminRoleDefinition,
  PermissionModuleKey,
  RegisteredUser,
  StaffAccount,
  UserProfileType,
} from '../../types/archive';

interface AdminUsersTabProps {
  roles: AdminRoleDefinition[];
  staffAccounts: StaffAccount[];
  registeredUsers: RegisteredUser[];
  savingRoles: boolean;
  onChangeRoles: (roles: AdminRoleDefinition[]) => void;
  onSaveRoles: () => Promise<void>;
  onCreateStaff: (payload: {
    fullName: string;
    cedula: string;
    email: string;
    department: string;
    roleId: string;
    password?: string;
  }) => Promise<void>;
  onUpdateStaff: (
    id: string,
    payload: { roleId?: string; status?: 'Activo' | 'Suspendido' }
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
  }) => Promise<void>;
  onUpdateVisitorUser: (
    id: string,
    payload: Partial<RegisteredUser>
  ) => Promise<void>;
}

const MODULE_LABELS: Array<{ key: PermissionModuleKey; label: string }> = [
  { key: 'dashboard', label: 'Dashboard e Indicadores' },
  { key: 'reservations', label: 'CRM de Reservaciones' },
  { key: 'loans', label: 'Préstamos en Sala' },
  { key: 'inventory', label: 'Base de Datos de Inventario' },
  { key: 'reports', label: 'Reportes de Gestión' },
  { key: 'blog', label: 'Blog (Boletín)' },
  { key: 'users', label: 'Usuarios y Permisos' },
  { key: 'config', label: 'Configuración General' },
];

const USER_PROFILES: UserProfileType[] = [
  'Estudiante de primaria',
  'Estudiante de secundaria',
  'Estudiante universitario',
  'Investigador',
  'Historiador',
];

export function AdminUsersTab({
  roles,
  staffAccounts,
  registeredUsers,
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

  // Staff creation form
  const [showNewStaff, setShowNewStaff] = useState<boolean>(false);
  const [staffName, setStaffName] = useState<string>('');
  const [staffCedula, setStaffCedula] = useState<string>('');
  const [staffEmail, setStaffEmail] = useState<string>('');
  const [staffPassword, setStaffPassword] = useState<string>('');
  const [staffDept, setStaffDept] = useState<string>('Sala de Lectura');
  const [staffRole, setStaffRole] = useState<string>(roles[0]?.id ?? '');

  // Visitors directory
  const [visitorSearch, setVisitorSearch] = useState<string>('');
  const [profileFilter, setProfileFilter] = useState<'Todos' | UserProfileType>('Todos');
  const [showNewVisitor, setShowNewVisitor] = useState<boolean>(false);
  const [newVisitor, setNewVisitor] = useState<{
    cedula: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    municipality: string;
    parish: string;
    profile: UserProfileType;
  }>({
    cedula: '',
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    municipality: 'Maracaibo',
    parish: '',
    profile: 'Investigador',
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
        u.cedula,
        u.firstName,
        u.lastName,
        u.email,
        u.municipality,
        u.parish,
        u.profile,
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
    if (!activeRole || activeRole.isProtected || activeRole.id === 'role-superadmin') return;
    onChangeRoles(
      roles.map((r) => {
        if (r.id !== activeRole.id) return r;
        const currentMod = r.permissions[moduleKey] ?? {
          view: false,
          createEdit: false,
          approveManage: false,
          exportDelete: false,
        };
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

  return (
    <div className="space-y-6">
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
                  Defina los privilegios granulares de visualización, edición, aprobación y exportación para cada perfil operativo.
                </p>
              </div>
              <button
                type="button"
                disabled={savingRoles}
                onClick={() => void onSaveRoles()}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer shrink-0"
              >
                {savingRoles ? 'Guardando...' : 'Guardar matriz de permisos'}
              </button>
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
                <p className="text-xs sm:text-sm text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] rounded-md px-4 py-2.5">
                  <span className="font-semibold text-[#1A1A1A]">{activeRole.name}:</span>{' '}
                  {activeRole.description}
                </p>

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
                        const perm = activeRole.permissions[mod.key] ?? {
                          view: false,
                          createEdit: false,
                          approveManage: false,
                          exportDelete: false,
                        };
                        const lockedRole = Boolean(
                          activeRole.isProtected || activeRole.id === 'role-superadmin'
                        );
                        return (
                          <tr key={mod.key} className="hover:bg-[#F9F9F7]">
                            <td className="py-3 px-5 font-medium text-[#1A1A1A]">
                              {mod.label}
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
                  Funcionarios autorizados para operar áreas de archivo, sala de lectura y edición del Boletín.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewStaff((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                <span>Agregar funcionario</span>
              </button>
            </div>

            {showNewStaff && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onCreateStaff({
                    fullName: staffName,
                    cedula: staffCedula,
                    email: staffEmail,
                    department: staffDept,
                    roleId: staffRole || roles[0]?.id,
                    password: staffPassword.trim() || undefined,
                  });
                  setStaffName('');
                  setStaffCedula('');
                  setStaffEmail('');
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
                  <input
                    type="password"
                    minLength={4}
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder="Mín. 4 caracteres"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                  />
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
                    value={staffRole || roles[0]?.id}
                    onChange={(e) => setStaffRole(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-3 flex justify-end gap-2">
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
                    <th className="py-3 px-4">Coordinación</th>
                    <th className="py-3 px-4">Rol en Matriz</th>
                    <th className="py-3 px-4">Estado</th>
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
                    return (
                      <tr key={st.id} className="hover:bg-[#F9F9F7]">
                        <td className="py-2.5 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-[#1A1A1A]">{st.fullName}</p>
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
                        <td className="py-2.5 px-4 text-xs text-[#4A5568]">
                          {st.department}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={st.roleId}
                            disabled={isProtectedAccount}
                            aria-label={`Rol de ${st.fullName}`}
                            onChange={(e) =>
                              void onUpdateStaff(st.id, { roleId: e.target.value })
                            }
                            className="px-2.5 py-1 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded disabled:opacity-75 disabled:cursor-not-allowed"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            disabled={isProtectedAccount}
                            onClick={() =>
                              void onUpdateStaff(st.id, {
                                status: st.status === 'Activo' ? 'Suspendido' : 'Activo',
                              })
                            }
                            className={`px-2.5 py-0.5 text-xs font-medium border rounded ${
                              isProtectedAccount ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
                            } ${
                              st.status === 'Activo'
                                ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                                : 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]'
                            }`}
                          >
                            {st.status}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {isProtectedAccount ? (
                            <span className="text-[11px] font-medium text-[#4A5568]">
                              No eliminable
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void onDeleteStaff(st.id)}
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

            <button
              type="button"
              onClick={() => setShowNewVisitor((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <span>Registrar investigador</span>
            </button>
          </div>

          {showNewVisitor && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreateVisitorUser(newVisitor);
                setNewVisitor({
                  cedula: '',
                  firstName: '',
                  lastName: '',
                  phone: '',
                  email: '',
                  municipality: 'Maracaibo',
                  parish: '',
                  profile: 'Investigador',
                });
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
              <div className="flex items-end gap-2">
                <div className="flex-1">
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
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F2C59] rounded cursor-pointer shrink-0"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-3 px-5">Cédula</th>
                    <th className="py-3 px-4">Investigador / Visitante</th>
                    <th className="py-3 px-4">Contacto</th>
                    <th className="py-3 px-4">Municipio y Parroquia</th>
                    <th className="py-3 px-5">Perfil de Usuario</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                  {filteredVisitors.map((u) => (
                    <tr key={u.id} className="hover:bg-[#F9F9F7]">
                      <td className="py-2.5 px-5 font-mono text-xs text-[#0F2C59] whitespace-nowrap">
                        {u.cedula}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#1A1A1A]">
                        {u.firstName} {u.lastName}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#4A5568]">
                        <p>{u.email}</p>
                        <p className="font-mono">{u.phone}</p>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#4A5568]">
                        {u.municipality} · {u.parish}
                      </td>
                      <td className="py-2.5 px-5">
                        <select
                          value={u.profile}
                          aria-label={`Perfil de ${u.firstName} ${u.lastName}`}
                          onChange={(e) =>
                            void onUpdateVisitorUser(u.id, {
                              profile: e.target.value as UserProfileType,
                            })
                          }
                          className="px-2.5 py-1 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
                        >
                          {USER_PROFILES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
