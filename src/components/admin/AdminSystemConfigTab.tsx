import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Database,
  Edit3,
  ExternalLink,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_ARCHIVE_NETWORK } from '../../data/collections';
import type {
  AdminRoleDefinition,
  ArchiveNetworkMember,
  AuthenticatedStaffProfile,
  AvailabilityConfig,
  ExternalGazettesAnalyticsResponse,
  ExternalSheetSchemaType,
  ExternalSheetSourceConfig,
  GoogleSheetsConfig,
  InventoryAccessibilityOption,
  MessageTemplate,
  MessageTemplateChannel,
  RegisteredUser,
  StaffAccount,
  SystemGeneralConfig,
  UserProfileType,
} from '../../types/archive';
import {
  getInstitutionSiglas,
  normalizeInstitutionSiglas,
  suggestInstitutionSiglas,
} from '../../utils/institutionIds';
import { AdminMessageTemplatesPanel } from './AdminMessageTemplatesPanel';
import { AdminUsersTab } from './AdminUsersTab';

export type ConfigSection = 'general' | 'calendar' | 'sheets' | 'templates' | 'users';

interface AdminSystemConfigTabProps {
  authToken?: string;
  systemConfig: SystemGeneralConfig;
  availability: AvailabilityConfig;
  sheetsConfig: GoogleSheetsConfig;
  hasGlobalInstitutionAccess?: boolean;
  canViewSystemSections?: boolean;
  canCreateEditSystem?: boolean;
  canApproveManageSystem?: boolean;
  canDeleteExportSystem?: boolean;
  canViewUsersSection?: boolean;
  canCreateEditUsers?: boolean;
  canApproveManageUsers?: boolean;
  canDeleteExportUsers?: boolean;
  canViewTemplates?: boolean;
  canCreateEditTemplates?: boolean;
  canDeleteExportTemplates?: boolean;
  requestedSubTab?: ConfigSection | null;
  onClearRequestedSubTab?: () => void;
  savingSystem: boolean;
  savingCalendar: boolean;
  savingSheets: boolean;
  syncingSheets: boolean;
  pullingSheets?: boolean;
  mailTransport?: {
    configured: boolean;
    senderEmail: string;
    providerLabel: string;
  };
  testingEmail?: boolean;
  onChangeSystemConfig: (next: SystemGeneralConfig, immediate?: boolean) => void;
  onChangeAvailability: (
    next: AvailabilityConfig,
    immediate?: boolean,
    skipPersist?: boolean
  ) => void;
  onChangeSheetsConfig: (next: GoogleSheetsConfig) => void;
  onSaveSystemConfig: (overrideConfig?: SystemGeneralConfig) => Promise<boolean | void>;
  onSaveAvailability: (overrideAvailability?: AvailabilityConfig) => Promise<void>;
  onSaveSheetsConfig: () => Promise<void>;
  onSyncAllSheets: () => Promise<void>;
  onPullAllSheets?: () => Promise<void>;
  onTestEmailDelivery?: () => Promise<void>;
  messageTemplates?: MessageTemplate[];
  onCreateTemplate?: (payload: {
    name: string;
    channel: MessageTemplateChannel;
    subject?: string;
    description?: string;
    body: string;
  }) => Promise<boolean>;
  onUpdateTemplate?: (
    id: string,
    payload: {
      name: string;
      channel: MessageTemplateChannel;
      subject?: string;
      description?: string;
      body: string;
    }
  ) => Promise<boolean>;
  onDeleteTemplate?: (id: string) => Promise<boolean>;
  roles: AdminRoleDefinition[];
  staffAccounts: StaffAccount[];
  registeredUsers: RegisteredUser[];
  currentUser: AuthenticatedStaffProfile | null;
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

const WEEKDAYS = [
  { id: 1, label: 'Lunes' },
  { id: 2, label: 'Martes' },
  { id: 3, label: 'Miércoles' },
  { id: 4, label: 'Jueves' },
  { id: 5, label: 'Viernes' },
  { id: 6, label: 'Sábado' },
  { id: 0, label: 'Domingo' },
];

const APPS_SCRIPT_TEMPLATE = `var ALL_SHEETS = [
  'Reservaciones',
  'Inventario',
  'Prestamos',
  'Usuarios',
  'Blog',
  'Prensa',
  'Suscriptores',
  'Campanas',
  'Campanas_Prensa',
  'Personal',
  'Roles',
  'Configuracion',
  'Plantillas',
  'Informes_Patrimonio',
  'Visitas_Guiadas'
];

function autorizarEnvioCorreos() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var quota = MailApp.getRemainingDailyQuota();
  Logger.log('Permisos activos en "' + ss.getName() + '". Cuota diaria de correo disponible: ' + quota);
  return { ok: true, sheet: ss.getName(), remainingQuota: quota };
}

function readSheetRows_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var values = sheet.getDataRange().getDisplayValues();
  if (!values || values.length <= 1) return [];
  var headers = values[0];
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowArr = values[r];
    var hasValue = false;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var h = String(headers[c] || '').trim();
      if (!h) continue;
      var val = String(rowArr[c] || '');
      if (val !== '') hasValue = true;
      obj[h] = val;
    }
    if (hasValue) rows.push(obj);
  }
  return rows;
}

function doGet(e) {
  var action = e && e.parameter ? e.parameter.action : '';
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'read_all') {
    var data = {};
    ALL_SHEETS.forEach(function(name) {
      data[name] = readSheetRows_(ss, name);
    });
    var existingSheets = ss.getSheets().map(function(sh) {
      return sh.getName();
    });
    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        readSupported: true,
        existingSheets: existingSheets,
        data: data
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'read_sheet' && e.parameter.sheetName) {
    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        readSupported: true,
        sheetName: e.parameter.sheetName,
        rows: readSheetRows_(ss, e.parameter.sheetName)
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var mailAuthorized = false;
  var mailQuota = 0;
  var mailError = '';
  try {
    mailQuota = MailApp.getRemainingDailyQuota();
    mailAuthorized = true;
  } catch (err) {
    mailError = String(err && err.message ? err.message : err);
  }

  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      readSupported: true,
      mailSupported: true,
      mailAuthorized: mailAuthorized,
      mailQuota: mailQuota,
      mailError: mailError,
      service: 'Webhook Acervo Histórico del Estado Zulia activo',
      sheets: ALL_SHEETS
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function upsertSheetData_(ss, cfg) {
  if (!cfg || !cfg.sheetName || !cfg.headers || !cfg.headers.length) return 0;
  var sheet = ss.getSheetByName(cfg.sheetName) || ss.insertSheet(cfg.sheetName);
  var headers = cfg.headers;
  var rows = cfg.rows || [];
  var replaceAll = Boolean(cfg.replaceAll);

  if (replaceAll) {
    sheet.clearContents();
    sheet.getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight('bold')
      .setBackground('#0F2C59')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);

    if (rows.length > 0) {
      var matrix = rows.map(function(row) {
        return headers.map(function(h) {
          var v = row[h];
          return v === undefined || v === null ? '' : v;
        });
      });
      if (cfg.sheetName === 'Configuracion' && headers.length >= 2) {
        sheet.getRange(2, 2, matrix.length, 1).setNumberFormat('@');
      }
      sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
    }
    SpreadsheetApp.flush();
    return rows.length;
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight('bold')
      .setBackground('#0F2C59')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < headers.length) {
    sheet.getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight('bold')
      .setBackground('#0F2C59')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }

  var keyField = cfg.keyField || headers[0];
  var keyColIndex = headers.indexOf(keyField);
  if (keyColIndex < 0) keyColIndex = 0;

  var existingMap = {};
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var existingKeys = sheet.getRange(2, keyColIndex + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < existingKeys.length; i++) {
      var k = String(existingKeys[i][0] || '');
      if (k) existingMap[k] = i + 2;
    }
  }

  var toAppend = [];
  rows.forEach(function(row) {
    var rowArray = headers.map(function(h) {
      var v = row[h];
      return v === undefined || v === null ? '' : v;
    });
    var keyVal = String(row[keyField] || '');
    if (keyVal && existingMap[keyVal]) {
      sheet.getRange(existingMap[keyVal], 1, 1, headers.length).setValues([rowArray]);
    } else {
      toAppend.push(rowArray);
    }
  });

  if (toAppend.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, toAppend.length, headers.length).setValues(toAppend);
  }
  SpreadsheetApp.flush();
  return rows.length;
}

function deleteRowsFromSheet_(ss, sheetName, keyField, keys) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1 || !keys || !keys.length) return 0;
  var headerRow = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var keyColIndex = headerRow.indexOf(keyField);
  if (keyColIndex < 0) keyColIndex = 0;

  var keySet = {};
  keys.forEach(function(k) { keySet[String(k)] = true; });

  var values = sheet.getRange(2, keyColIndex + 1, sheet.getLastRow() - 1, 1).getValues();
  var deleted = 0;
  for (var i = values.length - 1; i >= 0; i--) {
    var cellKey = String(values[i][0] || '');
    if (keySet[cellKey]) {
      sheet.deleteRow(i + 2);
      deleted++;
    }
  }
  return deleted;
}

function doPost(e) {
  if (!e || !e.postData || !e.postData.contents) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: 'Sin datos POST' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var payload = JSON.parse(e.postData.contents || '{}');
  var action = payload.action || 'upsert_reservations';

  if (action === 'read_all') {
    var dataMap = {};
    ALL_SHEETS.forEach(function(name) {
      dataMap[name] = readSheetRows_(ss, name);
    });
    var existingPostSheets = ss.getSheets().map(function(sh) {
      return sh.getName();
    });
    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        readSupported: true,
        existingSheets: existingPostSheets,
        data: dataMap
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'sync_all' && payload.sheets && payload.sheets.length) {
    var totalRows = 0;
    payload.sheets.forEach(function(sheetCfg) {
      totalRows += upsertSheetData_(ss, sheetCfg);
    });
    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        syncedSheets: payload.sheets.length,
        totalRows: totalRows,
        message: 'Sincronizadas ' + payload.sheets.length + ' hojas (' + totalRows + ' filas).'
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'upsert_sheet' && payload.sheet) {
    var count = upsertSheetData_(ss, payload.sheet);
    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        sheetName: payload.sheet.sheetName,
        count: count,
        message: 'Hoja "' + payload.sheet.sheetName + '" actualizada (' + count + ' filas).'
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'delete_rows' && payload.sheetName) {
    var deleted = deleteRowsFromSheet_(ss, payload.sheetName, payload.keyField, payload.keys || []);
    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        deleted: deleted,
        message: 'Eliminadas ' + deleted + ' filas de "' + payload.sheetName + '".'
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'append_external_rows' && payload.spreadsheetId) {
    try {
      var extSs = SpreadsheetApp.openById(String(payload.spreadsheetId || '').trim());
      var extSheetName = String(payload.sheetName || '').trim();
      var extSheet = extSheetName ? extSs.getSheetByName(extSheetName) : extSs.getSheets()[0];
      if (!extSheet) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'Pestaña no encontrada en el archivo destino: ' + extSheetName }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var extRows = Array.isArray(payload.rows) ? payload.rows : [];
      var extLastCol = extSheet.getLastColumn();
      if (extLastCol === 0 || extRows.length === 0) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'Encabezados o filas vacías.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var normExtKey_ = function(v) {
        return String(v || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9]/g, '');
      };
      var extHeaders = extSheet.getRange(1, 1, 1, extLastCol).getDisplayValues()[0].map(function(h) {
        return String(h || '').trim();
      });
      var extHeaderNorms = extHeaders.map(normExtKey_);
      var extAliases = {
        imagendelacagetaoficial: ['imagendelagacetaoficial', 'imagendelagaceta'],
        imagendelagacetaoficial: ['imagendelacagetaoficial', 'imagendelagaceta'],
        imagendelagaceta: ['imagendelacagetaoficial', 'imagendelagacetaoficial']
      };
      var extMatrix = extRows.map(function(rowObj) {
        var objNorm = {};
        Object.keys(rowObj || {}).forEach(function(k) {
          var nk = normExtKey_(k);
          if (nk) objNorm[nk] = String(rowObj[k] == null ? '' : rowObj[k]);
        });
        return extHeaders.map(function(h, idx) {
          if (rowObj && Object.prototype.hasOwnProperty.call(rowObj, h)) {
            return String(rowObj[h] == null ? '' : rowObj[h]);
          }
          var hn = extHeaderNorms[idx];
          if (hn && Object.prototype.hasOwnProperty.call(objNorm, hn)) return objNorm[hn];
          var alts = extAliases[hn] || [];
          for (var a = 0; a < alts.length; a++) {
            if (Object.prototype.hasOwnProperty.call(objNorm, alts[a])) return objNorm[alts[a]];
          }
          return '';
        });
      });
      var extLastRowRaw = extSheet.getLastRow();
      var extLastColRaw = extSheet.getLastColumn();
      var extNonEmpty = 0;
      var extLastContentRow = 1;
      if (extLastRowRaw > 1 && extLastColRaw > 0) {
        for (var exStart = 2; exStart <= extLastRowRaw; exStart += 20000) {
          var exNum = Math.min(20000, extLastRowRaw - exStart + 1);
          var exVals = extSheet.getRange(exStart, 1, exNum, extLastColRaw).getValues();
          for (var exR = 0; exR < exVals.length; exR++) {
            var exRow = exVals[exR];
            var exHas = false;
            for (var exC = 0; exC < exRow.length; exC++) {
              var exCell = exRow[exC];
              if (exCell !== '' && exCell !== null && exCell !== undefined && String(exCell).trim() !== '') {
                exHas = true;
                break;
              }
            }
            if (exHas) {
              extNonEmpty++;
              extLastContentRow = exStart + exR;
            }
          }
        }
      }
      var extStartRow = Math.max(2, extLastContentRow + 1);
      extSheet.getRange(extStartRow, 1, extMatrix.length, extHeaders.length).setValues(extMatrix);
      SpreadsheetApp.flush();
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: true,
          writeSupported: true,
          accurateCount: true,
          sheetName: extSheet.getName(),
          appendedCount: extMatrix.length,
          startRow: extStartRow,
          totalRows: extNonEmpty + extMatrix.length
        }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (extErr) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: String(extErr && extErr.message ? extErr.message : extErr) }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (action === 'test_email') {
    var testTo = String(payload.testEmail || '').trim();
    var testSender = String(payload.senderName || 'Acervo Histórico del Estado Zulia');
    if (!testTo) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, mailSupported: true, error: 'Indique un correo de prueba.' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    try {
      MailApp.sendEmail({
        to: testTo,
        subject: 'Prueba de envío — ' + testSender,
        body: 'Confirmación: su Google Apps Script tiene permisos activos para enviar correos del Blog del Acervo Histórico.\\n\\n---\\nDiseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)',
        htmlBody: '<div style="font-family:Arial,sans-serif;color:#1A1A1A;padding:18px;border:1px solid #E2E8F0;border-radius:6px;background:#F9F9F7;"><p style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#B48A3E;margin:0 0 8px;">' + testSender + '</p><p style="font-size:14px;line-height:1.6;margin:0 0 14px;">Confirmación: su Google Apps Script tiene permisos activos para enviar correos del Acervo Histórico.</p><p style="font-size:11px;color:#64748B;border-top:1px solid #E2E8F0;padding-top:10px;margin:0;">Diseño y desarrollo de la plataforma: <a href="mailto:edgarmorales.asistente@gmail.com" style="color:#0F2C59;text-decoration:underline;">Lcdo. Edgar Morales</a></p></div>',
        name: testSender
      });
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: true,
          mailSupported: true,
          message: 'Correo de prueba enviado correctamente a ' + testTo + '.'
        }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: false,
          mailSupported: true,
          error: String(err && err.message ? err.message : err)
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (action === 'send_newsletter') {
    var recipients = payload.recipients || [];
    var subject = String(payload.subject || 'Blog Acervo Histórico del Estado Zulia');
    var htmlBody = String(payload.htmlBody || '');
    var textBody = String(payload.textBody || '');
    var senderName = String(payload.senderName || 'Acervo Histórico del Estado Zulia');
    var sentCount = 0;
    var failedCount = 0;
    var lastError = '';

    recipients.forEach(function(rec) {
      var email = rec && rec.email ? String(rec.email).trim() : '';
      if (!email) return;
      var recSubject = rec && rec.subject ? String(rec.subject) : subject;
      var recTextBody = rec && rec.textBody ? String(rec.textBody) : textBody;
      var recHtmlBody = rec && rec.htmlBody ? String(rec.htmlBody) : htmlBody;
      try {
        MailApp.sendEmail({
          to: email,
          subject: recSubject,
          body: recTextBody || recSubject,
          htmlBody: recHtmlBody || undefined,
          name: senderName
        });
        sentCount++;
      } catch (err) {
        failedCount++;
        lastError = String(err && err.message ? err.message : err);
      }
    });

    return ContentService
      .createTextOutput(JSON.stringify({
        ok: sentCount > 0,
        mailSupported: true,
        sentCount: sentCount,
        failedCount: failedCount,
        message: sentCount > 0
          ? 'Blog enviado a ' + sentCount + ' suscriptor(es)' + (failedCount > 0 ? ' (' + failedCount + ' con error).' : '.')
          : 'No se pudo enviar el blog: ' + (lastError || 'sin destinatarios válidos.')
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var legacyHeaders = [
    'ID_Reserva', 'Fecha_Cita', 'Hora_Cita', 'Estado',
    'Nombre_Investigador', 'Cedula', 'Correo', 'Telefono',
    'Municipio', 'Parroquia', 'Perfil_Usuario',
    'Institucion', 'Tema_Consulta', 'Cantidad_Items',
    'Signaturas_Solicitadas', 'Titulos_Solicitados', 'Fecha_Creacion'
  ];
  var legacyCount = upsertSheetData_(ss, {
    sheetName: 'Reservaciones',
    keyField: 'ID_Reserva',
    headers: legacyHeaders,
    rows: payload.rows || [],
    replaceAll: false
  });

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, count: legacyCount }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

const EXTERNAL_GAZETTES_APPS_SCRIPT_TEMPLATE = `// Google Apps Script para Bases Externas (Gacetas Oficiales y Artículos Científicos)
function normExtText_(v) {
  return String(v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .trim();
}

function getSheetNonEmptyStats_(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    return { nonEmptyRows: 0, lastContentRow: 1, rawLastRow: lastRow };
  }
  var nonEmptyRows = 0;
  var lastContentRow = 1;
  var chunkSize = 20000;
  for (var start = 2; start <= lastRow; start += chunkSize) {
    var numRows = Math.min(chunkSize, lastRow - start + 1);
    var values = sheet.getRange(start, 1, numRows, lastCol).getValues();
    for (var r = 0; r < values.length; r++) {
      var rowArr = values[r];
      var hasVal = false;
      for (var c = 0; c < rowArr.length; c++) {
        var cell = rowArr[c];
        if (cell !== '' && cell !== null && cell !== undefined && String(cell).trim() !== '') {
          hasVal = true;
          break;
        }
      }
      if (hasVal) {
        nonEmptyRows++;
        lastContentRow = start + r;
      }
    }
  }
  return {
    nonEmptyRows: nonEmptyRows,
    lastContentRow: lastContentRow,
    rawLastRow: lastRow
  };
}

function doGet(e) {
  var p = e && e.parameter ? e.parameter : {};
  var action = String(p.action || 'info');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetName = String(p.sheetName || '').trim();
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];

  if (!sheet) {
    var sheetsAll = ss.getSheets();
    if (sheetsAll.length === 1 && sheetsAll[0].getLastRow() === 0 && sheetsAll[0].getLastColumn() === 0) {
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: true,
          infoSupported: true,
          searchSupported: true,
          statsSupported: true,
          sheetName: sheetName || sheetsAll[0].getName(),
          headers: [],
          totalRows: 0,
          totalMatched: 0,
          sampleRows: [],
          rows: [],
          topYears: [],
          topEntities: [],
          topPublications: [],
          topSubjects: [],
          publicationTypeBreakdown: []
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: 'Pestaña no encontrada: ' + sheetName }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        infoSupported: true,
        searchSupported: true,
        statsSupported: true,
        sheetName: sheet.getName(),
        headers: [],
        totalRows: 0,
        totalMatched: 0,
        sampleRows: [],
        rows: [],
        topYears: [],
        topEntities: [],
        topPublications: [],
        topSubjects: [],
        publicationTypeBreakdown: []
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0]
    .map(function(h) { return String(h || '').trim(); });

  if (action === 'info') {
    var infoStats = getSheetNonEmptyStats_(sheet);
    var sampleScanCount = Math.min(25, lastRow - 1);
    var sampleMatrix = sampleScanCount > 0 ? sheet.getRange(2, 1, sampleScanCount, lastCol).getDisplayValues() : [];
    var sampleRows = [];
    for (var si = 0; si < sampleMatrix.length && sampleRows.length < 3; si++) {
      var arr = sampleMatrix[si];
      var hasSampleVal = false;
      for (var sck = 0; sck < arr.length; sck++) {
        if (String(arr[sck] || '').trim()) { hasSampleVal = true; break; }
      }
      if (!hasSampleVal) continue;
      var obj = { _rowNumber: si + 2 };
      for (var c = 0; c < headers.length; c++) {
        if (headers[c]) obj[headers[c]] = String(arr[c] || '');
      }
      sampleRows.push(obj);
    }
    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        infoSupported: true,
        accurateCount: true,
        sheetName: sheet.getName(),
        headers: headers.filter(Boolean),
        totalRows: infoStats.nonEmptyRows,
        rawLastRow: infoStats.rawLastRow,
        lastContentRow: infoStats.lastContentRow,
        sampleRows: sampleRows
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var headerNormsGlobal = headers.map(function(h) {
    return normExtText_(h).replace(/[^a-z0-9]/g, '');
  });
  var findCol_ = function(aliases) {
    for (var a = 0; a < aliases.length; a++) {
      var idx = headerNormsGlobal.indexOf(aliases[a]);
      if (idx !== -1) return idx;
    }
    return -1;
  };
  var toBuckets_ = function(mapObj) {
    return Object.keys(mapObj)
      .map(function(k) { return { label: k, count: mapObj[k] }; })
      .sort(function(a, b) { return b.count - a.count; })
      .slice(0, 6);
  };

  if (action === 'stats') {
    var schemaTypeStats = String(p.schemaType || '').trim();
    var allValuesStats = sheet.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();

    if (schemaTypeStats === 'scientific_articles') {
      var pubTypeColS = findCol_(['tipodepublicacion', 'tipopublicacion', 'tipo']);
      var pubNameColS = findCol_(['nombredelapublicacion', 'publicacion', 'revista', 'boletin']);
      var authorColS = findCol_(['autores', 'autor', 'investigadores']);
      var subjectColS = findCol_(['areatematicadisciplina', 'areatematica', 'disciplina', 'tema']);
      var yearColSci = findCol_(['ano', 'anodepublicacion', 'fechadepublicacion', 'fecha']);
      var imgColSci = findCol_(['urldelaimagen', 'imagen', 'portada']);
      var pdfColSci = findCol_(['urldelarticulopdf', 'urldelarticulo', 'urlpdf', 'pdf']);

      var uniquePubsMap = {};
      var uniquePubsCount = 0;
      var uniqueAuthorsMap = {};
      var uniqueAuthorsCount = 0;
      var withImageSci = 0;
      var withPdfSci = 0;
      var sciYearsMap = {};
      var sciPubsMap = {};
      var sciSubjectsMap = {};
      var sciPubTypesMap = {};
      var sciAuthorsMap = {};
      var totalSciRows = 0;

      for (var sr0 = 0; sr0 < allValuesStats.length; sr0++) {
        var rowS0 = allValuesStats[sr0];
        var hasS0 = false;
        for (var sc0 = 0; sc0 < rowS0.length; sc0++) {
          if (String(rowS0[sc0] || '').trim()) { hasS0 = true; break; }
        }
        if (!hasS0) continue;
        totalSciRows++;

        if (imgColSci !== -1 && String(rowS0[imgColSci] || '').trim()) withImageSci++;
        if (pdfColSci !== -1 && String(rowS0[pdfColSci] || '').trim()) withPdfSci++;

        if (pubNameColS !== -1) {
          var pn = String(rowS0[pubNameColS] || '').trim();
          if (pn) {
            var pnk = pn.toLowerCase();
            if (!uniquePubsMap[pnk]) { uniquePubsMap[pnk] = true; uniquePubsCount++; }
            sciPubsMap[pn] = (sciPubsMap[pn] || 0) + 1;
          }
        }
        if (pubTypeColS !== -1) {
          var pt = String(rowS0[pubTypeColS] || '').trim() || 'Publicación Seriada';
          sciPubTypesMap[pt] = (sciPubTypesMap[pt] || 0) + 1;
        }
        if (subjectColS !== -1) {
          var sj = String(rowS0[subjectColS] || '').trim();
          if (sj) sciSubjectsMap[sj] = (sciSubjectsMap[sj] || 0) + 1;
        }
        if (authorColS !== -1) {
          var auRaw = String(rowS0[authorColS] || '').trim();
          if (auRaw) {
            var parts = auRaw.split(/[;\\n]+/);
            for (var ap = 0; ap < parts.length; ap++) {
              var au = String(parts[ap] || '').trim();
              if (!au) continue;
              var auk = au.toLowerCase();
              if (!uniqueAuthorsMap[auk]) { uniqueAuthorsMap[auk] = true; uniqueAuthorsCount++; }
              sciAuthorsMap[au] = (sciAuthorsMap[au] || 0) + 1;
            }
          }
        }
        if (yearColSci !== -1) {
          var ym0 = String(rowS0[yearColSci] || '').match(/\\b(1[89]\\d{2}|20\\d{2})\\b/);
          if (ym0 && ym0[1]) sciYearsMap[ym0[1]] = (sciYearsMap[ym0[1]] || 0) + 1;
        }
      }

      var sciYearKeys = Object.keys(sciYearsMap).sort();
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: true,
          statsSupported: true,
          sheetName: sheet.getName(),
          totalRows: totalSciRows,
          uniqueGazettesCount: 0,
          ordinaryCount: 0,
          extraordinaryCount: 0,
          otherTypeCount: 0,
          withImageCount: withImageSci,
          withPdfCount: withPdfSci,
          uniquePublicationsCount: uniquePubsCount,
          uniqueAuthorsCount: uniqueAuthorsCount,
          yearMin: sciYearKeys.length ? sciYearKeys[0] : '',
          yearMax: sciYearKeys.length ? sciYearKeys[sciYearKeys.length - 1] : '',
          topYears: toBuckets_(sciYearsMap),
          topEntities: toBuckets_(sciAuthorsMap),
          topPublications: toBuckets_(sciPubsMap),
          topSubjects: toBuckets_(sciSubjectsMap),
          publicationTypeBreakdown: toBuckets_(sciPubTypesMap)
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var gacetaColStats = findCol_(['ngaceta', 'nogaceta', 'nrogaceta', 'ndegacetaoficial', 'nodegacetaoficial', 'gaceta']);
    var typeColStats = findCol_(['ordinariaextraordinaria', 'tipodegacetaoficial', 'tipo']);
    var yearColStats = findCol_(['fecha', 'anodegacetaoficial', 'anodelagacetaoficial', 'fechadelagacetaoficial', 'anogaceta', 'ano']);
    var imgColStats = findCol_(['imagendelagaceta', 'imagendelacagetaoficial', 'imagendelagacetaoficial', 'imagen']);
    var enteColStats = findCol_(['ente', 'institucion', 'organismo']);
    var transcriptorColStats = findCol_(['transcriptor', 'analista']);
    var entityColStats = schemaTypeStats === 'naturalizations' ? transcriptorColStats : enteColStats;

    var uniqueGazettesMap = {};
    var uniqueGazettesCount = 0;
    var ordinaryCount = 0;
    var extraordinaryCount = 0;
    var otherTypeCount = 0;
    var withImageCount = 0;
    var yearCountsMap = {};
    var entityCountsMap = {};

    var totalGazetteRows = 0;

    for (var sr = 0; sr < allValuesStats.length; sr++) {
      var sRow = allValuesStats[sr];
      var sHasContent = false;
      for (var sc = 0; sc < sRow.length; sc++) {
        if (String(sRow[sc] || '').trim()) {
          sHasContent = true;
          break;
        }
      }
      if (!sHasContent) continue;
      totalGazetteRows++;

      if (typeColStats !== -1) {
        var tv = normExtText_(sRow[typeColStats]);
        if (tv.indexOf('extraordin') !== -1) extraordinaryCount++;
        else if (tv.indexOf('ordin') !== -1) ordinaryCount++;
        else if (tv) otherTypeCount++;
      }

      if (gacetaColStats !== -1) {
        var gv = String(sRow[gacetaColStats] || '').trim().toLowerCase();
        if (gv && !uniqueGazettesMap[gv]) {
          uniqueGazettesMap[gv] = true;
          uniqueGazettesCount++;
        }
      }

      if (imgColStats !== -1 && String(sRow[imgColStats] || '').trim()) {
        withImageCount++;
      }

      if (yearColStats !== -1) {
        var ym = String(sRow[yearColStats] || '').match(/\\b(1[89]\\d{2}|20\\d{2})\\b/);
        if (ym && ym[1]) {
          yearCountsMap[ym[1]] = (yearCountsMap[ym[1]] || 0) + 1;
        }
      }

      if (entityColStats !== -1) {
        var ev = String(sRow[entityColStats] || '').trim();
        if (ev) {
          entityCountsMap[ev] = (entityCountsMap[ev] || 0) + 1;
        }
      }
    }

    var yearsKeys = Object.keys(yearCountsMap).sort();

    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        statsSupported: true,
        accurateCount: true,
        sheetName: sheet.getName(),
        totalRows: totalGazetteRows,
        uniqueGazettesCount: uniqueGazettesCount,
        ordinaryCount: ordinaryCount,
        extraordinaryCount: extraordinaryCount,
        otherTypeCount: otherTypeCount,
        withImageCount: withImageCount,
        yearMin: yearsKeys.length ? yearsKeys[0] : '',
        yearMax: yearsKeys.length ? yearsKeys[yearsKeys.length - 1] : '',
        topYears: toBuckets_(yearCountsMap),
        topEntities: toBuckets_(entityCountsMap)
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'search') {
    var qTokens = normExtText_(p.q || '').split(/\\s+/).filter(Boolean);
    var schemaType = String(p.schemaType || '').trim();
    var searchMode = String(p.searchMode || '').trim();
    var isAdminSciFullSearch = schemaType === 'scientific_articles' && searchMode === 'admin_all';
    var typeNorm = normExtText_(p.gazetteType || '');
    var pubTypeNorm = normExtText_(p.publicationType || '');
    var pubNameNorm = normExtText_(p.publicationName || '');
    var yearNorm = normExtText_(p.year || '');
    var limit = Math.max(1, Math.min(50, Number(p.limit || 25)));
    var offset = Math.max(0, Number(p.offset || 0));

    var sumarioCol = findCol_(['sumario', 'resumen', 'descripcion']);
    var personCol = findCol_(['nombredelapersona', 'nombrepersona', 'nombre', 'persona', 'ciudadano']);
    var articleCol = findCol_(['articulo', 'textodelarticulo', 'transcripcion']);
    var typeCol = findCol_(['ordinariaextraordinaria', 'tipodegacetaoficial', 'tipo']);
    var fechaCol = findCol_(['fecha', 'anofecha', 'anodegacetaoficial', 'anodelagacetaoficial', 'fechadelagacetaoficial', 'anogaceta', 'ano', 'anodepublicacion', 'fechadepublicacion']);
    var transcriptorCol = findCol_(['transcriptor', 'analista', 'catalogador']);
    var pubTypeCol = findCol_(['tipodepublicacion', 'tipopublicacion', 'tipo']);
    var pubNameCol = findCol_(['nombredelapublicacion', 'publicacion', 'revista', 'boletin']);
    var subjectCol = findCol_(['areatematicadisciplina', 'areatematica', 'disciplina', 'tema']);
    var editorialCol = findCol_(['institucioneditora', 'editorial', 'institucion']);
    var titleCol = findCol_(['titulodelarticulo', 'tituloarticulo', 'titulo']);
    var authorsCol = findCol_(['autores', 'autor', 'autoresdelarticulo']);
    var affiliationCol = findCol_(['filiacioninstituciondelautor', 'filiacion', 'afiliacion']);
    var keywordsCol = findCol_(['palabrasclave', 'descriptores', 'etiquetas']);
    var summaryCol = findCol_(['resumen', 'sumario']);
    var abstractCol = findCol_(['abstract']);
    var doiCol = findCol_(['doicodigodereferencia', 'doi', 'codigodereferencia']);
    var issnCol = findCol_(['issn']);

    var targetTextCol = -1;
    if (schemaType === 'decrees' || (schemaType === '' && sumarioCol !== -1 && personCol === -1 && pubNameCol === -1 && articleCol === -1)) {
      targetTextCol = sumarioCol;
    } else if (schemaType === 'naturalizations' || (schemaType === '' && personCol !== -1 && pubNameCol === -1)) {
      targetTextCol = personCol;
    } else if (schemaType === 'scientific_articles' || (schemaType === '' && articleCol !== -1)) {
      targetTextCol = articleCol;
    }

    if ((schemaType === 'naturalizations' || schemaType === 'decrees' || (schemaType === 'scientific_articles' && !isAdminSciFullSearch)) && targetTextCol === -1) {
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: false,
          error: schemaType === 'naturalizations'
            ? 'No se encontró la columna "Nombre de la Persona" en la pestaña seleccionada.'
            : schemaType === 'scientific_articles'
              ? 'No se encontró la columna "Artículo" en la pestaña seleccionada.'
              : 'No se encontró la columna "SUMARIO" en la pestaña seleccionada.'
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
    var totalNonEmptySearchRows = 0;
    var matched = [];
    for (var r = 0; r < values.length; r++) {
      var rowArr = values[r];
      var rowHasContent = false;
      for (var c = 0; c < rowArr.length; c++) {
        if (String(rowArr[c] || '').trim()) {
          rowHasContent = true;
          break;
        }
      }
      if (!rowHasContent) continue;
      totalNonEmptySearchRows++;

      if (typeNorm) {
        var typeHay = typeCol !== -1 ? normExtText_(rowArr[typeCol]) : normExtText_(rowArr.join(' '));
        if (typeHay.indexOf(typeNorm) === -1) continue;
      }
      if (pubTypeNorm) {
        var pubTypeHay = pubTypeCol !== -1 ? normExtText_(rowArr[pubTypeCol]) : '';
        if (pubTypeHay.indexOf(pubTypeNorm) === -1) continue;
      }
      if (pubNameNorm) {
        var pubHay = [
          pubNameCol !== -1 ? rowArr[pubNameCol] : '',
          subjectCol !== -1 ? rowArr[subjectCol] : '',
          editorialCol !== -1 ? rowArr[editorialCol] : ''
        ].join(' ');
        if (normExtText_(pubHay).indexOf(pubNameNorm) === -1) continue;
      }
      if (yearNorm) {
        var yearHay = fechaCol !== -1 ? normExtText_(rowArr[fechaCol]) : normExtText_(rowArr.join(' '));
        if (yearHay.indexOf(yearNorm) === -1) continue;
      }

      if (qTokens.length > 0) {
        var textHay = '';
        if (isAdminSciFullSearch) {
          var sciCols = [titleCol, authorsCol, affiliationCol, pubNameCol, pubTypeCol, editorialCol, issnCol, subjectCol, keywordsCol, summaryCol, abstractCol, articleCol, doiCol, fechaCol];
          var sciParts = [];
          for (var sc = 0; sc < sciCols.length; sc++) {
            var ci = sciCols[sc];
            if (ci !== -1 && rowArr[ci]) sciParts.push(rowArr[ci]);
          }
          textHay = sciParts.length > 0 ? normExtText_(sciParts.join(' ')) : normExtText_(rowArr.join(' '));
        } else if (targetTextCol !== -1) {
          textHay = normExtText_(rowArr[targetTextCol]);
        } else {
          var genericParts = [];
          for (var gc = 0; gc < rowArr.length; gc++) {
            if (gc === transcriptorCol) continue;
            if (rowArr[gc]) genericParts.push(rowArr[gc]);
          }
          textHay = normExtText_(genericParts.join(' '));
        }
        var okTokens = true;
        for (var t = 0; t < qTokens.length; t++) {
          if (textHay.indexOf(qTokens[t]) === -1) {
            okTokens = false;
            break;
          }
        }
        if (!okTokens) continue;
      }

      matched.push({ idx: r, arr: rowArr });
    }

    var pageItems = matched.slice(offset, offset + limit).map(function(m) {
      var obj = { _rowNumber: m.idx + 2 };
      for (var c = 0; c < headers.length; c++) {
        if (headers[c]) obj[headers[c]] = String(m.arr[c] || '');
      }
      return obj;
    });

    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        searchSupported: true,
        fieldScopedSearch: true,
        articleScopedSearch: schemaType === 'scientific_articles' && targetTextCol !== -1,
        adminFullSearchSupported: isAdminSciFullSearch,
        sheetName: sheet.getName(),
        totalRows: totalNonEmptySearchRows,
        totalMatched: matched.length,
        rows: pageItems
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, service: 'Conector Externo AHEZ activo' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function resolveOrCreateExternalTargetSheet_(ss, sheetName) {
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  var createdSheet = false;
  if (!sheet && sheetName) {
    var allSheets = ss.getSheets();
    if (allSheets.length === 1 && allSheets[0].getLastRow() === 0 && allSheets[0].getLastColumn() === 0) {
      allSheets[0].setName(sheetName);
      sheet = allSheets[0];
      createdSheet = true;
    } else {
      sheet = ss.insertSheet(sheetName);
      createdSheet = true;
    }
  }
  return { sheet: sheet, createdSheet: createdSheet };
}

function prepareSheetHeadersAndMap_(sheet, sampleObj) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0 || sheet.getLastRow() === 0) {
    var initialHeaders = Object.keys(sampleObj || {});
    if (initialHeaders.length === 0) {
      return { ok: false, error: 'La hoja no tiene encabezados en la fila 1.' };
    }
    sheet.getRange(1, 1, 1, initialHeaders.length).setValues([initialHeaders]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    lastCol = initialHeaders.length;
  }

  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0]
    .map(function(h) { return String(h || '').trim(); });
  var headerNorms = headers.map(function(h) {
    return normExtText_(h).replace(/[^a-z0-9]/g, '');
  });

  var aliasMap = {
    imagendelacagetaoficial: ['imagendelagacetaoficial', 'imagendelagaceta'],
    imagendelagacetaoficial: ['imagendelacagetaoficial', 'imagendelagaceta'],
    imagendelagaceta: ['imagendelacagetaoficial', 'imagendelagacetaoficial']
  };

  var sampleKeys = Object.keys(sampleObj || {});
  var missingHeaders = [];
  for (var sk = 0; sk < sampleKeys.length; sk++) {
    var rawKey = String(sampleKeys[sk] || '').trim();
    if (!rawKey) continue;
    var normKey = normExtText_(rawKey).replace(/[^a-z0-9]/g, '');
    if (!normKey) continue;
    var existsInHeaders = headerNorms.indexOf(normKey) !== -1;
    if (!existsInHeaders) {
      var keyAlts = aliasMap[normKey] || [];
      for (var ka = 0; ka < keyAlts.length; ka++) {
        if (headerNorms.indexOf(keyAlts[ka]) !== -1) {
          existsInHeaders = true;
          break;
        }
      }
    }
    if (!existsInHeaders) {
      missingHeaders.push(rawKey);
      headers.push(rawKey);
      headerNorms.push(normKey);
    }
  }
  if (missingHeaders.length > 0) {
    sheet.getRange(1, lastCol + 1, 1, missingHeaders.length).setValues([missingHeaders]).setFontWeight('bold');
  }

  return {
    ok: true,
    headers: headers,
    headerNorms: headerNorms,
    aliasMap: aliasMap
  };
}

function mapRowObjToSheetArray_(rowObj, headers, headerNorms, aliasMap) {
  var objNorm = {};
  var keys = Object.keys(rowObj || {});
  for (var k = 0; k < keys.length; k++) {
    var nk = normExtText_(keys[k]).replace(/[^a-z0-9]/g, '');
    if (nk) objNorm[nk] = String(rowObj[keys[k]] == null ? '' : rowObj[keys[k]]);
  }
  return headers.map(function(h, idx) {
    if (rowObj && Object.prototype.hasOwnProperty.call(rowObj, h)) {
      return String(rowObj[h] == null ? '' : rowObj[h]);
    }
    var hn = headerNorms[idx];
    if (hn && Object.prototype.hasOwnProperty.call(objNorm, hn)) {
      return objNorm[hn];
    }
    var alts = aliasMap[hn] || [];
    for (var a = 0; a < alts.length; a++) {
      if (Object.prototype.hasOwnProperty.call(objNorm, alts[a])) {
        return objNorm[alts[a]];
      }
    }
    return '';
  });
}

function verifyExpectedRowTitle_(sheet, rowNumber, expectedTitle) {
  var expectedNorm = normExtText_(expectedTitle || '');
  if (!expectedNorm) return true;
  var lastCol = sheet.getLastColumn();
  if (lastCol <= 0) return true;
  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0]
    .map(function(h) { return normExtText_(h).replace(/[^a-z0-9]/g, ''); });
  var candidateNames = ['titulodelarticulo', 'tituloarticulo', 'titulo', 'nombredelapersona', 'sumario', 'decreton'];
  var matchCol = -1;
  for (var i = 0; i < candidateNames.length; i++) {
    var idx = headers.indexOf(candidateNames[i]);
    if (idx !== -1) {
      matchCol = idx;
      break;
    }
  }
  if (matchCol === -1) return true;
  var currentVal = String(sheet.getRange(rowNumber, matchCol + 1).getDisplayValue() || '');
  return normExtText_(currentVal) === expectedNorm;
}

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(payload.action || 'append_rows');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheetName = String(payload.sheetName || '').trim();

    if (action === 'init_sheet') {
      var resolvedInit = resolveOrCreateExternalTargetSheet_(ss, sheetName);
      var initSheet = resolvedInit.sheet;
      if (!initSheet) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'Pestaña no encontrada: ' + sheetName }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var expectedHeaders = Array.isArray(payload.headers)
        ? payload.headers.map(function(h) { return String(h || '').trim(); }).filter(Boolean)
        : [];
      var createdHeaders = false;
      var addedHeadersCount = 0;

      var initLastCol = initSheet.getLastColumn();
      var initLastRow = initSheet.getLastRow();
      if ((initLastCol === 0 || initLastRow === 0) && expectedHeaders.length > 0) {
        initSheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]).setFontWeight('bold');
        initSheet.setFrozenRows(1);
        createdHeaders = true;
        initLastCol = expectedHeaders.length;
        initLastRow = 1;
      } else if (initLastCol > 0 && expectedHeaders.length > 0) {
        var existingHeaders = initSheet.getRange(1, 1, 1, initLastCol).getDisplayValues()[0]
          .map(function(h) { return String(h || '').trim(); });
        var existingNorms = existingHeaders.map(function(h) {
          return normExtText_(h).replace(/[^a-z0-9]/g, '');
        });
        var extraHeaders = [];
        for (var eh = 0; eh < expectedHeaders.length; eh++) {
          var cand = expectedHeaders[eh];
          var candNorm = normExtText_(cand).replace(/[^a-z0-9]/g, '');
          if (candNorm && existingNorms.indexOf(candNorm) === -1) {
            extraHeaders.push(cand);
            existingNorms.push(candNorm);
          }
        }
        if (extraHeaders.length > 0) {
          initSheet.getRange(1, initLastCol + 1, 1, extraHeaders.length).setValues([extraHeaders]).setFontWeight('bold');
          addedHeadersCount = extraHeaders.length;
          initLastCol += extraHeaders.length;
        }
      }

      SpreadsheetApp.flush();
      var finalHeaders = initLastCol > 0
        ? initSheet.getRange(1, 1, 1, initLastCol).getDisplayValues()[0].map(function(h) { return String(h || '').trim(); }).filter(Boolean)
        : [];

      var initStats = getSheetNonEmptyStats_(initSheet);

      return ContentService
        .createTextOutput(JSON.stringify({
          ok: true,
          initSupported: true,
          accurateCount: true,
          createdSheet: resolvedInit.createdSheet,
          createdHeaders: createdHeaders,
          addedHeadersCount: addedHeadersCount,
          sheetName: initSheet.getName(),
          headers: finalHeaders,
          totalRows: initStats.nonEmptyRows,
          rawLastRow: initStats.rawLastRow,
          lastContentRow: initStats.lastContentRow
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'update_row') {
      var targetSheetUpd = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
      if (!targetSheetUpd) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'Pestaña no encontrada: ' + sheetName }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var rowNumUpd = Number(payload.rowNumber || 0);
      var lastRowUpd = targetSheetUpd.getLastRow();
      if (!rowNumUpd || rowNumUpd < 2 || rowNumUpd > lastRowUpd) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'La fila #' + rowNumUpd + ' no existe en la hoja.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      if (payload.expectedTitle && !verifyExpectedRowTitle_(targetSheetUpd, rowNumUpd, payload.expectedTitle)) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'La fila #' + rowNumUpd + ' cambió de posición en Google Sheets. Actualice el inventario e intente nuevamente.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var rowObjUpd = payload.row || (Array.isArray(payload.rows) && payload.rows[0]) || null;
      if (!rowObjUpd || typeof rowObjUpd !== 'object') {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'No se recibieron los datos actualizados del registro.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var prepUpd = prepareSheetHeadersAndMap_(targetSheetUpd, rowObjUpd);
      if (!prepUpd.ok) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: prepUpd.error }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var updValues = mapRowObjToSheetArray_(rowObjUpd, prepUpd.headers, prepUpd.headerNorms, prepUpd.aliasMap);
      targetSheetUpd.getRange(rowNumUpd, 1, 1, prepUpd.headers.length).setValues([updValues]);
      SpreadsheetApp.flush();
      var updStats = getSheetNonEmptyStats_(targetSheetUpd);
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: true,
          writeSupported: true,
          updateSupported: true,
          accurateCount: true,
          sheetName: targetSheetUpd.getName(),
          rowNumber: rowNumUpd,
          totalRows: updStats.nonEmptyRows
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'delete_row') {
      var targetSheetDel = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
      if (!targetSheetDel) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'Pestaña no encontrada: ' + sheetName }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var rowNumDel = Number(payload.rowNumber || 0);
      var lastRowDel = targetSheetDel.getLastRow();
      if (!rowNumDel || rowNumDel < 2 || rowNumDel > lastRowDel) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'La fila #' + rowNumDel + ' no existe en la hoja.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      if (payload.expectedTitle && !verifyExpectedRowTitle_(targetSheetDel, rowNumDel, payload.expectedTitle)) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, error: 'La fila #' + rowNumDel + ' cambió de posición en Google Sheets. Actualice el inventario antes de eliminar.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      targetSheetDel.deleteRow(rowNumDel);
      SpreadsheetApp.flush();
      var delStats = getSheetNonEmptyStats_(targetSheetDel);
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: true,
          writeSupported: true,
          deleteSupported: true,
          accurateCount: true,
          sheetName: targetSheetDel.getName(),
          deletedRowNumber: rowNumDel,
          totalRows: delStats.nonEmptyRows
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action !== 'append_rows') {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'Acción no soportada: ' + action }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var resolvedWrite = resolveOrCreateExternalTargetSheet_(ss, sheetName);
    var sheet = resolvedWrite.sheet;
    if (!sheet) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'Pestaña no encontrada: ' + sheetName }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var incomingRows = Array.isArray(payload.rows) ? payload.rows : [];
    if (incomingRows.length === 0) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'No se recibieron registros para guardar.' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var prepAppend = prepareSheetHeadersAndMap_(sheet, incomingRows[0]);
    if (!prepAppend.ok) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: prepAppend.error }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var matrix = incomingRows.map(function(rowObj) {
      return mapRowObjToSheetArray_(rowObj, prepAppend.headers, prepAppend.headerNorms, prepAppend.aliasMap);
    });

    var beforeAppendStats = getSheetNonEmptyStats_(sheet);
    var startRow = Math.max(2, beforeAppendStats.lastContentRow + 1);
    sheet.getRange(startRow, 1, matrix.length, prepAppend.headers.length).setValues(matrix);
    SpreadsheetApp.flush();

    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        writeSupported: true,
        accurateCount: true,
        sheetName: sheet.getName(),
        appendedCount: matrix.length,
        startRow: startRow,
        totalRows: beforeAppendStats.nonEmptyRows + matrix.length
      }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

function formatTime12h(hhmm: string): string {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return hhmm;
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr);
  const suffix = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

function buildSlotRangeLabel(startTime: string, endTime?: string): string {
  if (endTime && /^\d{2}:\d{2}$/.test(endTime)) {
    return `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`;
  }
  return formatTime12h(startTime);
}

function normalizeSlotLabel(value: string): string {
  return value
    .replace(/a\.\s*m\./gi, 'a. m.')
    .replace(/p\.\s*m\./gi, 'p. m.')
    .replace(/\s+/g, ' ')
    .trim();
}

const DEFAULT_INSTITUTION_OPTIONS = [
  'Acervo Histórico',
  'Casa de la Capitulación',
  'Museo Histórico Rafael Urdaneta',
];
const DEFAULT_INSTITUTION_SIGLAS: Record<string, string> = {
  'Acervo Histórico': 'AH',
  'Casa de la Capitulación': 'CC',
  'Museo Histórico Rafael Urdaneta': 'MHRU',
};
const DEFAULT_CLASS_OPTIONS = [
  'Libro',
  'Revista',
  'Documento',
  'Foto',
  'Mapa',
  'Plano',
];
const DEFAULT_COLLECTION_OPTIONS = [
  'Archivo Histórico',
  'Biblioteca de Temas Zulianos',
  'Hemeroteca y Gacetas Oficiales',
  'Preservación y Digitalización',
];
const DEFAULT_CONSERVATION_STATES = [
  'Óptimo',
  'Estable — Consulta supervisada',
  'Digitalizado',
  'Delicado — Requiere estabilización',
  'En restauración',
];
const DEFAULT_ACCESSIBILITY_OPTIONS: InventoryAccessibilityOption[] = [
  {
    id: 'acc-libre',
    name: 'Consulta libre',
    description:
      'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
  },
  {
    id: 'acc-limitada',
    name: 'Consulta limitada',
    description:
      'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
  },
  {
    id: 'acc-restringida',
    name: 'Consulta restringida',
    description:
      'Acceso reservado por fragilidad física o disposición normativa; requiere autorización previa de la Dirección.',
  },
  {
    id: 'acc-digital',
    name: 'Solo reproducción digital',
    description:
      'Original resguardado en bóveda por preservación; disponible únicamente mediante facsímil o copia digitalizada.',
  },
];
const DEFAULT_BLOG_THEMATIC_LINES = [
  'Paleografía y Diplomática',
  'Cartografía y Economía',
  'Hemerografía',
  'Conservación Científica',
  'Historia Urbana',
];
const DEFAULT_BLOG_AUTHORS = [
  'MSc. Rafael Ángel Bracho',
  'Dra. Mariela Quintero Vílchez',
  'Lic. Sofía Urdaneta Morales',
  'Ing. Teresa Mavárez Villasmil',
  'Dr. Carlos Eduardo Parra',
  'Equipo Editorial AHEZ',
];
const DEFAULT_PRESS_CATEGORIES = [
  'Nota de Prensa',
  'Coloquio y Jornada',
  'Exposición Documental',
  'Comunicado Oficial',
  'Convocatoria',
];
const DEFAULT_PRESS_AUTHORS = [
  'Coordinación de Prensa AHEZ',
  'Equipo de Divulgación Cultural',
  'Dirección General AHEZ',
  'Red de Archivos del Zulia',
];

interface InstitutionsSiglasPanelProps {
  title: string;
  description: string;
  institutions: string[];
  institutionSiglas?: Record<string, string>;
  readOnly?: boolean;
  onUpdateInstitutions: (
    nextInstitutions: string[],
    nextSiglas: Record<string, string>
  ) => void;
}

function InstitutionsSiglasPanel({
  title,
  description,
  institutions,
  institutionSiglas,
  readOnly = false,
  onUpdateInstitutions,
}: InstitutionsSiglasPanelProps) {
  const [newName, setNewName] = useState<string>('');
  const [newSiglas, setNewSiglas] = useState<string>('');
  const [siglasManuallyEdited, setSiglasManuallyEdited] = useState<boolean>(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [editingSiglas, setEditingSiglas] = useState<string>('');
  const [error, setError] = useState<string>('');

  const buildCompleteSiglasMap = (
    instList: string[],
    overrides: Record<string, string> = {}
  ): Record<string, string> => {
    const merged: Record<string, string> = {};
    for (const inst of instList) {
      merged[inst] =
        overrides[inst] ??
        getInstitutionSiglas(inst, {
          ...DEFAULT_INSTITUTION_SIGLAS,
          ...(institutionSiglas ?? {}),
        });
    }
    return merged;
  };

  const handleAdd = () => {
    if (readOnly) return;
    const cleanName = newName.trim().slice(0, 80);
    if (!cleanName) {
      setError('Escriba el nombre de la institución antes de agregar.');
      return;
    }
    if (institutions.some((item) => item.toLowerCase() === cleanName.toLowerCase())) {
      setError('Esta institución ya se encuentra registrada en la lista.');
      return;
    }

    const cleanSiglas = normalizeInstitutionSiglas(
      newSiglas || suggestInstitutionSiglas(cleanName)
    );
    if (cleanSiglas.length < 2) {
      setError('Las siglas deben tener entre 2 y 10 caracteres alfanuméricos.');
      return;
    }

    const currentMap = buildCompleteSiglasMap(institutions);
    const conflict = institutions.find(
      (inst) => (currentMap[inst] || '').toUpperCase() === cleanSiglas
    );
    if (conflict) {
      setError(
        `Las siglas «${cleanSiglas}» ya están asignadas a «${conflict}». Indique unas siglas únicas.`
      );
      return;
    }

    const nextInstitutions = [...institutions, cleanName];
    const nextSiglas = {
      ...currentMap,
      [cleanName]: cleanSiglas,
    };

    setError('');
    setNewName('');
    setNewSiglas('');
    setSiglasManuallyEdited(false);
    onUpdateInstitutions(nextInstitutions, nextSiglas);
  };

  const handleStartEdit = (idx: number) => {
    const inst = institutions[idx] ?? '';
    setError('');
    setEditingIndex(idx);
    setEditingName(inst);
    setEditingSiglas(
      getInstitutionSiglas(inst, {
        ...DEFAULT_INSTITUTION_SIGLAS,
        ...(institutionSiglas ?? {}),
      })
    );
  };

  const handleSaveEdit = () => {
    if (editingIndex === null) return;
    const oldName = institutions[editingIndex] ?? '';
    const cleanName = editingName.trim().slice(0, 80);
    if (!cleanName) {
      setError('El nombre de la institución no puede quedar vacío.');
      return;
    }
    if (
      institutions.some(
        (item, idx) => idx !== editingIndex && item.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      setError('Ya existe otra institución con ese mismo nombre.');
      return;
    }

    const cleanSiglas = normalizeInstitutionSiglas(editingSiglas);
    if (cleanSiglas.length < 2) {
      setError('Las siglas deben tener entre 2 y 10 caracteres alfanuméricos.');
      return;
    }

    const currentMap = buildCompleteSiglasMap(institutions);
    const conflict = institutions.find(
      (inst, idx) =>
        idx !== editingIndex && (currentMap[inst] || '').toUpperCase() === cleanSiglas
    );
    if (conflict) {
      setError(
        `Las siglas «${cleanSiglas}» ya están asignadas a «${conflict}». Cada institución debe tener siglas únicas.`
      );
      return;
    }

    const nextInstitutions = institutions.map((item, idx) =>
      idx === editingIndex ? cleanName : item
    );
    const nextSiglas: Record<string, string> = {};
    for (let i = 0; i < nextInstitutions.length; i += 1) {
      const inst = nextInstitutions[i];
      if (i === editingIndex) {
        nextSiglas[inst] = cleanSiglas;
      } else {
        nextSiglas[inst] = currentMap[inst] ?? getInstitutionSiglas(inst, institutionSiglas);
      }
    }
    if (oldName !== cleanName) {
      delete nextSiglas[oldName];
    }

    setError('');
    setEditingIndex(null);
    setEditingName('');
    setEditingSiglas('');
    onUpdateInstitutions(nextInstitutions, nextSiglas);
  };

  const handleDelete = (idx: number) => {
    if (institutions.length <= 1) {
      setError('Debe conservar al menos una institución activa en el desplegable.');
      return;
    }
    const targetName = institutions[idx] ?? '';
    setError('');
    if (editingIndex === idx) {
      setEditingIndex(null);
      setEditingName('');
      setEditingSiglas('');
    } else if (editingIndex !== null && idx < editingIndex) {
      setEditingIndex(editingIndex - 1);
    }

    const nextInstitutions = institutions.filter((_, i) => i !== idx);
    const nextSiglas = buildCompleteSiglasMap(nextInstitutions);
    delete nextSiglas[targetName];
    onUpdateInstitutions(nextInstitutions, nextSiglas);
  };

  return (
    <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[#1A1A1A]">{title}</h4>
          <p className="mt-0.5 text-xs text-[#4A5568]">{description}</p>
        </div>
        <span className="font-mono text-[11px] font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] px-2 py-0.5 rounded shrink-0 tabular-nums">
          {institutions.length} {institutions.length === 1 ? 'opción' : 'opciones'}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input
          id="cfg-new-inventory-institution"
          type="text"
          maxLength={80}
          disabled={readOnly}
          value={newName}
          onChange={(e) => {
            const val = e.target.value;
            setNewName(val);
            if (!siglasManuallyEdited) {
              setNewSiglas(val.trim() ? suggestInstitutionSiglas(val) : '');
            }
            if (error) setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder="Ej. Archivo Municipal de Cabimas..."
          className="flex-1 min-w-0 px-3 py-1.5 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59] disabled:opacity-60"
        />
        <div className="flex items-center gap-2 shrink-0">
          <input
            id="cfg-new-inventory-institution-siglas"
            type="text"
            maxLength={10}
            disabled={readOnly}
            aria-label="Siglas de la nueva institución"
            value={newSiglas}
            onChange={(e) => {
              const cleaned = normalizeInstitutionSiglas(e.target.value);
              setNewSiglas(cleaned);
              setSiglasManuallyEdited(cleaned.length > 0);
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="Siglas (Ej. AMC)"
            className="w-28 px-2.5 py-1.5 text-xs sm:text-sm font-mono uppercase bg-white border border-[#E2E8F0] rounded-md text-[#0F2C59] focus:border-[#0F2C59] disabled:opacity-60"
          />
          <button
            type="button"
            disabled={readOnly}
            onClick={handleAdd}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Agregar</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-1.5">
          {error}
        </p>
      )}

      <ul className="divide-y divide-[#E2E8F0] bg-white border border-[#E2E8F0] rounded-md max-h-64 overflow-y-auto">
        {institutions.map((institution, idx) => {
          const isEditing = editingIndex === idx;
          const activeSiglas = getInstitutionSiglas(institution, {
            ...DEFAULT_INSTITUTION_SIGLAS,
            ...(institutionSiglas ?? {}),
          });
          return (
            <li
              key={`${institution}-${idx}`}
              className="px-3 py-2 flex items-center justify-between gap-2 text-xs sm:text-sm"
            >
              {isEditing ? (
                <>
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingIndex(null);
                          setEditingName('');
                          setEditingSiglas('');
                          setError('');
                        }
                      }}
                      aria-label={`Editar nombre de ${institution}`}
                      className="flex-1 min-w-0 px-2.5 py-1 text-xs sm:text-sm bg-[#F9F9F7] border border-[#0F2C59] rounded text-[#1A1A1A]"
                    />
                    <input
                      type="text"
                      maxLength={10}
                      value={editingSiglas}
                      onChange={(e) =>
                        setEditingSiglas(normalizeInstitutionSiglas(e.target.value))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingIndex(null);
                          setEditingName('');
                          setEditingSiglas('');
                          setError('');
                        }
                      }}
                      aria-label={`Editar siglas de ${institution}`}
                      placeholder="SIGLAS"
                      className="w-24 px-2 py-1 text-xs sm:text-sm font-mono uppercase bg-[#F9F9F7] border border-[#0F2C59] rounded text-[#0F2C59]"
                    />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      aria-label="Guardar cambio"
                      title="Guardar"
                      className="p-1.5 text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIndex(null);
                        setEditingName('');
                        setEditingSiglas('');
                        setError('');
                      }}
                      aria-label="Cancelar edición"
                      title="Cancelar"
                      className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] border border-[#E2E8F0] rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] font-semibold uppercase text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] px-1.5 py-0.5 rounded shrink-0">
                      {activeSiglas}
                    </span>
                    <span className="text-[#1A1A1A] font-medium truncate">
                      {institution}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => handleStartEdit(idx)}
                      aria-label={`Editar ${institution}`}
                      title="Editar institución y siglas"
                      className="p-1.5 text-[#4A5568] hover:text-[#0F2C59] disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(idx)}
                      disabled={readOnly || institutions.length <= 1}
                      aria-label={`Eliminar ${institution}`}
                      title="Eliminar institución"
                      className="p-1.5 text-[#4A5568] hover:text-[#991B1B] disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>

      <p className="text-[11px] text-[#4A5568] leading-snug">
        Las siglas definidas (2–10 caracteres alfanuméricos) identifican cada institución en los códigos{' '}
        <span className="font-mono text-[#0F2C59]">INV-SIGLAS-AAAA-0001</span>, códigos QR y plantillas .xlsx.
      </p>
    </div>
  );
}

interface CatalogOptionsPanelProps {
  title: string;
  description: string;
  inputId: string;
  placeholder: string;
  options: string[];
  readOnly?: boolean;
  onUpdateOptions: (nextOptions: string[]) => void;
}

function CatalogOptionsPanel({
  title,
  description,
  inputId,
  placeholder,
  options,
  readOnly = false,
  onUpdateOptions,
}: CatalogOptionsPanelProps) {
  const [newValue, setNewValue] = useState<string>('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');
  const [error, setError] = useState<string>('');

  const handleAdd = () => {
    if (readOnly) return;
    const clean = newValue.trim().slice(0, 80);
    if (!clean) {
      setError('Escriba el nombre de la opción antes de agregar.');
      return;
    }
    const exists = options.some(
      (item) => item.toLowerCase() === clean.toLowerCase()
    );
    if (exists) {
      setError('Esta opción ya se encuentra registrada en la lista.');
      return;
    }
    setError('');
    setNewValue('');
    onUpdateOptions([...options, clean]);
  };

  const handleStartEdit = (idx: number) => {
    setError('');
    setEditingIndex(idx);
    setEditingValue(options[idx] ?? '');
  };

  const handleSaveEdit = () => {
    if (editingIndex === null) return;
    const clean = editingValue.trim().slice(0, 80);
    if (!clean) {
      setError('El nombre de la opción no puede quedar vacío.');
      return;
    }
    const duplicate = options.some(
      (item, idx) =>
        idx !== editingIndex && item.toLowerCase() === clean.toLowerCase()
    );
    if (duplicate) {
      setError('Ya existe otra opción con ese mismo nombre.');
      return;
    }
    const next = options.map((item, idx) => (idx === editingIndex ? clean : item));
    setError('');
    setEditingIndex(null);
    setEditingValue('');
    onUpdateOptions(next);
  };

  const handleDelete = (idx: number) => {
    if (options.length <= 1) {
      setError('Debe conservar al menos una opción activa en el desplegable.');
      return;
    }
    setError('');
    if (editingIndex === idx) {
      setEditingIndex(null);
      setEditingValue('');
    } else if (editingIndex !== null && idx < editingIndex) {
      setEditingIndex(editingIndex - 1);
    }
    onUpdateOptions(options.filter((_, i) => i !== idx));
  };

  return (
    <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[#1A1A1A]">{title}</h4>
          <p className="mt-0.5 text-xs text-[#4A5568]">{description}</p>
        </div>
        <span className="font-mono text-[11px] font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] px-2 py-0.5 rounded shrink-0 tabular-nums">
          {options.length} {options.length === 1 ? 'opción' : 'opciones'}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <input
          id={inputId}
          type="text"
          maxLength={80}
          disabled={readOnly}
          value={newValue}
          onChange={(e) => {
            setNewValue(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 px-3 py-1.5 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59] disabled:opacity-60"
        />
        <button
          type="button"
          disabled={readOnly}
          onClick={handleAdd}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Agregar</span>
        </button>
      </div>

      {error && (
        <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-1.5">
          {error}
        </p>
      )}

      <ul className="divide-y divide-[#E2E8F0] bg-white border border-[#E2E8F0] rounded-md max-h-64 overflow-y-auto">
        {options.map((option, idx) => {
          const isEditing = editingIndex === idx;
          return (
            <li
              key={`${option}-${idx}`}
              className="px-3 py-2 flex items-center justify-between gap-2 text-xs sm:text-sm"
            >
              {isEditing ? (
                <>
                  <input
                    type="text"
                    maxLength={80}
                    autoFocus
                    value={editingValue}
                    onChange={(e) => setEditingValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveEdit();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingIndex(null);
                        setEditingValue('');
                        setError('');
                      }
                    }}
                    aria-label={`Editar opción ${option}`}
                    className="flex-1 min-w-0 px-2.5 py-1 text-xs sm:text-sm bg-[#F9F9F7] border border-[#0F2C59] rounded text-[#1A1A1A]"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      aria-label="Guardar cambio"
                      title="Guardar"
                      className="p-1.5 text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIndex(null);
                        setEditingValue('');
                        setError('');
                      }}
                      aria-label="Cancelar edición"
                      title="Cancelar"
                      className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] border border-[#E2E8F0] rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-[#1A1A1A] font-medium truncate">
                    {option}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => handleStartEdit(idx)}
                      aria-label={`Editar ${option}`}
                      title="Editar opción"
                      className="p-1.5 text-[#4A5568] hover:text-[#0F2C59] disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(idx)}
                      disabled={readOnly || options.length <= 1}
                      aria-label={`Eliminar ${option}`}
                      title={
                        options.length <= 1
                          ? 'Debe permanecer al menos una opción'
                          : 'Eliminar opción'
                      }
                      className="p-1.5 text-[#4A5568] hover:text-[#991B1B] disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface AccessibilityOptionsPanelProps {
  title: string;
  description: string;
  options: InventoryAccessibilityOption[];
  readOnly?: boolean;
  onUpdateOptions: (nextOptions: InventoryAccessibilityOption[]) => void;
}

function AccessibilityOptionsPanel({
  title,
  description,
  options,
  readOnly = false,
  onUpdateOptions,
}: AccessibilityOptionsPanelProps) {
  const [newName, setNewName] = useState<string>('');
  const [newDescription, setNewDescription] = useState<string>('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [editingDescription, setEditingDescription] = useState<string>('');
  const [error, setError] = useState<string>('');

  const handleAdd = () => {
    if (readOnly) return;
    const cleanName = newName.trim().slice(0, 80);
    const cleanDesc = newDescription.trim().slice(0, 320);
    if (!cleanName) {
      setError('Escriba el nombre del tipo de consulta antes de agregar.');
      return;
    }
    if (!cleanDesc) {
      setError('Escriba una descripción breve sobre lo que implica esta opción.');
      return;
    }
    if (options.some((item) => item.name.toLowerCase() === cleanName.toLowerCase())) {
      setError('Ya existe una opción de accesibilidad con ese mismo nombre.');
      return;
    }

    const nextItem: InventoryAccessibilityOption = {
      id: `acc-${Date.now()}`,
      name: cleanName,
      description: cleanDesc,
    };
    setError('');
    setNewName('');
    setNewDescription('');
    onUpdateOptions([...options, nextItem]);
  };

  const handleStartEdit = (idx: number) => {
    const target = options[idx];
    if (!target) return;
    setError('');
    setEditingIndex(idx);
    setEditingName(target.name);
    setEditingDescription(target.description);
  };

  const handleSaveEdit = () => {
    if (editingIndex === null) return;
    const cleanName = editingName.trim().slice(0, 80);
    const cleanDesc = editingDescription.trim().slice(0, 320);
    if (!cleanName) {
      setError('El nombre del tipo de consulta no puede quedar vacío.');
      return;
    }
    if (!cleanDesc) {
      setError('La descripción breve no puede quedar vacía.');
      return;
    }
    const duplicate = options.some(
      (item, idx) =>
        idx !== editingIndex && item.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setError('Ya existe otra opción con ese mismo nombre.');
      return;
    }

    const next = options.map((item, idx) =>
      idx === editingIndex
        ? { ...item, name: cleanName, description: cleanDesc }
        : item
    );
    setError('');
    setEditingIndex(null);
    setEditingName('');
    setEditingDescription('');
    onUpdateOptions(next);
  };

  const handleDelete = (idx: number) => {
    if (options.length <= 1) {
      setError('Debe conservar al menos una opción activa de accesibilidad y consulta.');
      return;
    }
    setError('');
    if (editingIndex === idx) {
      setEditingIndex(null);
      setEditingName('');
      setEditingDescription('');
    } else if (editingIndex !== null && idx < editingIndex) {
      setEditingIndex(editingIndex - 1);
    }
    onUpdateOptions(options.filter((_, i) => i !== idx));
  };

  return (
    <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[#1A1A1A]">{title}</h4>
          <p className="mt-0.5 text-xs text-[#4A5568]">{description}</p>
        </div>
        <span className="font-mono text-[11px] font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] px-2 py-0.5 rounded shrink-0 tabular-nums">
          {options.length} {options.length === 1 ? 'opción' : 'opciones'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-start">
        <div className="md:col-span-4">
          <label
            htmlFor="cfg-new-accessibility-name"
            className="block text-[11px] font-medium text-[#4A5568] mb-1"
          >
            Nombre / Tipo de consulta
          </label>
          <input
            id="cfg-new-accessibility-name"
            type="text"
            maxLength={80}
            disabled={readOnly}
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="Ej. Consulta libre, Limitada..."
            className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59] disabled:opacity-60"
          />
        </div>

        <div className="md:col-span-6">
          <label
            htmlFor="cfg-new-accessibility-desc"
            className="block text-[11px] font-medium text-[#4A5568] mb-1"
          >
            Descripción breve (qué implica esta opción)
          </label>
          <input
            id="cfg-new-accessibility-desc"
            type="text"
            maxLength={320}
            disabled={readOnly}
            value={newDescription}
            onChange={(e) => {
              setNewDescription(e.target.value);
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="Ej. Requiere guantes de nitrilo, atril y supervisión en sala."
            className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59] disabled:opacity-60"
          />
        </div>

        <div className="md:col-span-2 md:pt-5">
          <button
            type="button"
            disabled={readOnly}
            onClick={handleAdd}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Agregar</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-1.5">
          {error}
        </p>
      )}

      <ul className="divide-y divide-[#E2E8F0] bg-white border border-[#E2E8F0] rounded-md max-h-72 overflow-y-auto">
        {options.map((opt, idx) => {
          const isEditing = editingIndex === idx;
          return (
            <li
              key={`${opt.id}-${idx}`}
              className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs sm:text-sm"
            >
              {isEditing ? (
                <>
                  <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingIndex(null);
                          setEditingName('');
                          setEditingDescription('');
                          setError('');
                        }
                      }}
                      aria-label={`Editar nombre de ${opt.name}`}
                      placeholder="Nombre / Tipo de consulta"
                      className="w-full px-2.5 py-1 text-xs sm:text-sm bg-[#F9F9F7] border border-[#0F2C59] rounded text-[#1A1A1A]"
                    />
                    <input
                      type="text"
                      maxLength={320}
                      value={editingDescription}
                      onChange={(e) => setEditingDescription(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingIndex(null);
                          setEditingName('');
                          setEditingDescription('');
                          setError('');
                        }
                      }}
                      aria-label={`Editar descripción de ${opt.name}`}
                      placeholder="Descripción breve"
                      className="w-full px-2.5 py-1 text-xs sm:text-sm bg-[#F9F9F7] border border-[#0F2C59] rounded text-[#1A1A1A]"
                    />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      aria-label="Guardar cambio"
                      title="Guardar"
                      className="p-1.5 text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIndex(null);
                        setEditingName('');
                        setEditingDescription('');
                        setError('');
                      }}
                      aria-label="Cancelar edición"
                      title="Cancelar"
                      className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] border border-[#E2E8F0] rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-[#0F2C59]">{opt.name}</p>
                    <p className="mt-0.5 text-xs text-[#4A5568] leading-snug">
                      {opt.description || 'Sin descripción registrada.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => handleStartEdit(idx)}
                      aria-label={`Editar ${opt.name}`}
                      title="Editar opción y descripción"
                      className="p-1.5 text-[#4A5568] hover:text-[#0F2C59] disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(idx)}
                      disabled={readOnly || options.length <= 1}
                      aria-label={`Eliminar ${opt.name}`}
                      title={
                        options.length <= 1
                          ? 'Debe permanecer al menos una opción'
                          : 'Eliminar opción'
                      }
                      className="p-1.5 text-[#4A5568] hover:text-[#991B1B] disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface ArchiveNetworkLogoThumbProps {
  logoUrl: string;
  siglas: string;
  name: string;
}

function ArchiveNetworkLogoThumb({
  logoUrl,
  siglas,
  name,
}: ArchiveNetworkLogoThumbProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  if (!logoUrl.trim() || failed) {
    return (
      <div className="w-12 h-12 rounded-md border border-[#E2E8F0] bg-white flex flex-col items-center justify-center text-[#0F2C59] shrink-0">
        <Building2 className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
        <span className="font-mono text-[9px] font-semibold tracking-wider mt-0.5">
          {siglas || 'ARC'}
        </span>
      </div>
    );
  }

  return (
    <div className="w-12 h-12 rounded-md border border-[#E2E8F0] bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
      <img
        src={logoUrl}
        alt={`Logo de ${name || siglas}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain grayscale"
      />
    </div>
  );
}

interface ArchiveNetworkConfigPanelProps {
  members: ArchiveNetworkMember[];
  readOnly?: boolean;
  onUpdateMembers: (nextMembers: ArchiveNetworkMember[]) => void;
}

function isValidLogoOrSiteUrl(value: string): boolean {
  const clean = value.trim();
  if (!clean) return false;
  if (clean.startsWith('/')) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function ArchiveNetworkConfigPanel({
  members,
  readOnly = false,
  onUpdateMembers,
}: ArchiveNetworkConfigPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [siglas, setSiglas] = useState('');
  const [city, setCity] = useState('');
  const [custodialScope, setCustodialScope] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSiglas('');
    setCity('');
    setCustodialScope('');
    setLogoUrl('');
    setWebsiteUrl('');
    setDescription('');
    setError('');
  };

  const handleStartEdit = (member: ArchiveNetworkMember) => {
    if (readOnly) return;
    setEditingId(member.id);
    setName(member.name);
    setSiglas(member.siglas);
    setCity(member.city);
    setCustodialScope(member.custodialScope);
    setLogoUrl(member.logoUrl);
    setWebsiteUrl(member.websiteUrl || '');
    setDescription(member.description);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;

    const cleanName = name.trim();
    const cleanSiglas =
      siglas.trim().toUpperCase() ||
      cleanName
        .split(/\s+/)
        .map((w) => w[0] || '')
        .join('')
        .toUpperCase()
        .slice(0, 6);
    const cleanCity = city.trim();
    const cleanScope = custodialScope.trim();
    const cleanLogo = logoUrl.trim();
    const cleanWebsite = websiteUrl.trim();
    const cleanDesc = description.trim();

    if (cleanName.length < 3) {
      setError('Ingrese el nombre completo del archivo o institución.');
      return;
    }
    if (!cleanSiglas || cleanSiglas.length < 2) {
      setError('Ingrese las siglas identificativas (mínimo 2 caracteres).');
      return;
    }
    if (!isValidLogoOrSiteUrl(cleanLogo)) {
      setError(
        'Ingrese una URL válida para el logo (ej. https://ejemplo.org/logo.png o ruta /logos/...).'
      );
      return;
    }
    if (cleanWebsite && !/^https?:\/\//i.test(cleanWebsite)) {
      setError('El enlace institucional debe iniciar por http:// o https://.');
      return;
    }
    if (cleanDesc.length < 10) {
      setError('Incluya una breve descripción institucional o fondos custodiados.');
      return;
    }

    const payload: ArchiveNetworkMember = {
      id: editingId || `red-${Date.now()}`,
      name: cleanName,
      siglas: cleanSiglas.slice(0, 14),
      city: cleanCity || 'Estado Zulia, Venezuela',
      custodialScope: cleanScope || 'Archivo Miembro de la Red',
      description: cleanDesc,
      logoUrl: cleanLogo,
      ...(cleanWebsite ? { websiteUrl: cleanWebsite } : {}),
    };

    if (editingId) {
      onUpdateMembers(members.map((m) => (m.id === editingId ? payload : m)));
    } else {
      onUpdateMembers([...members, payload]);
    }
    resetForm();
  };

  const handleDelete = (targetId: string) => {
    if (readOnly) return;
    if (members.length <= 1) {
      setError('Debe permanecer al menos un archivo en la Red de Archivos.');
      return;
    }
    if (editingId === targetId) {
      resetForm();
    } else {
      setError('');
    }
    onUpdateMembers(members.filter((m) => m.id !== targetId));
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-[#1A1A1A]">
              {editingId ? 'Editar archivo integrante de la red' : 'Agregar nuevo archivo a la red'}
            </h4>
            <p className="text-xs text-[#4A5568]">
              Pegue el enlace directo (URL) del logotipo; se mostrará automáticamente en escala de grises dentro de la cinta continua del Portal Público.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:text-[#1A1A1A] rounded-md cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancelar edición</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          <div className="md:col-span-6">
            <label
              htmlFor="cfg-red-name"
              className="block text-xs font-medium text-[#1A1A1A] mb-1"
            >
              Nombre de la institución o archivo *
            </label>
            <input
              id="cfg-red-name"
              type="text"
              disabled={readOnly}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ej. Archivo Arquidiocesano de Maracaibo"
              className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="cfg-red-siglas"
              className="block text-xs font-medium text-[#1A1A1A] mb-1"
            >
              Siglas *
            </label>
            <input
              id="cfg-red-siglas"
              type="text"
              disabled={readOnly}
              maxLength={14}
              value={siglas}
              onChange={(e) => {
                setSiglas(e.target.value.toUpperCase());
                if (error) setError('');
              }}
              placeholder="Ej. AAM"
              className="w-full px-3 py-2 text-xs sm:text-sm font-mono uppercase bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="cfg-red-city"
              className="block text-xs font-medium text-[#1A1A1A] mb-1"
            >
              Ciudad / Sede
            </label>
            <input
              id="cfg-red-city"
              type="text"
              disabled={readOnly}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ej. Maracaibo, Estado Zulia"
              className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="cfg-red-scope"
              className="block text-xs font-medium text-[#1A1A1A] mb-1"
            >
              Especialidad / Ámbito documental
            </label>
            <input
              id="cfg-red-scope"
              type="text"
              disabled={readOnly}
              value={custodialScope}
              onChange={(e) => setCustodialScope(e.target.value)}
              placeholder="Ej. Documentación Eclesiástica y Parroquial"
              className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-7">
            <label
              htmlFor="cfg-red-logo-url"
              className="block text-xs font-medium text-[#1A1A1A] mb-1"
            >
              URL del logotipo (imagen) *
            </label>
            <div className="flex items-center gap-2.5">
              <ArchiveNetworkLogoThumb
                logoUrl={logoUrl}
                siglas={siglas || 'LOGO'}
                name={name}
              />
              <input
                id="cfg-red-logo-url"
                type="text"
                disabled={readOnly}
                value={logoUrl}
                onChange={(e) => {
                  setLogoUrl(e.target.value);
                  if (error) setError('');
                }}
                placeholder="https://institucion.gob.ve/assets/logo-archivo.png"
                className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-50"
              />
            </div>
          </div>

          <div className="md:col-span-8">
            <label
              htmlFor="cfg-red-desc"
              className="block text-xs font-medium text-[#1A1A1A] mb-1"
            >
              Información institucional y fondos custodiados *
            </label>
            <textarea
              id="cfg-red-desc"
              rows={2}
              disabled={readOnly}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (error) setError('');
              }}
              placeholder="Describa los fondos documentales, cobertura cronológica o cooperación dentro de la Red de Archivos."
              className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-4 flex flex-col justify-between gap-2">
            <div>
              <label
                htmlFor="cfg-red-website"
                className="block text-xs font-medium text-[#1A1A1A] mb-1"
              >
                Sitio web institucional (opcional)
              </label>
              <input
                id="cfg-red-website"
                type="url"
                disabled={readOnly}
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-50"
              />
            </div>

            {!readOnly && (
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                {editingId ? (
                  <>
                    <Check className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
                    <span>Guardar archivo</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
                    <span>Agregar a la Red</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[#991B1B]">
            {error}
          </p>
        )}
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {members.map((member) => (
          <div
            key={member.id}
            className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 transition-colors ${
              editingId === member.id
                ? 'bg-[#EFF6FF]/60 border-[#0F2C59]'
                : 'bg-[#F9F9F7] border-[#E2E8F0]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <ArchiveNetworkLogoThumb
                logoUrl={member.logoUrl}
                siglas={member.siglas}
                name={member.name}
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#4A5568]">
                  <span className="font-mono font-semibold text-[#0F2C59]">
                    {member.siglas}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{member.city}</span>
                  {member.custodialScope && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#B48A3E] font-medium">
                        {member.custodialScope}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-sm font-semibold text-[#1A1A1A] leading-snug">
                  {member.name}
                </p>
                <p className="text-xs text-[#4A5568] line-clamp-2 leading-relaxed">
                  {member.description}
                </p>
                {member.websiteUrl && (
                  <a
                    href={member.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F2C59] hover:underline"
                  >
                    <span>{member.websiteUrl}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={readOnly}
                onClick={() => handleStartEdit(member)}
                aria-label={`Editar ${member.name}`}
                title="Editar archivo y logo"
                className="p-1.5 text-[#4A5568] hover:text-[#0F2C59] disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={readOnly || members.length <= 1}
                onClick={() => handleDelete(member.id)}
                aria-label={`Eliminar ${member.name}`}
                title={
                  members.length <= 1
                    ? 'Debe permanecer al menos un archivo en la red'
                    : 'Eliminar archivo de la red'
                }
                className="p-1.5 text-[#4A5568] hover:text-[#991B1B] disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminSystemConfigTab({
  authToken = '',
  systemConfig,
  availability,
  sheetsConfig,
  hasGlobalInstitutionAccess = true,
  canViewSystemSections = true,
  canCreateEditSystem = true,
  canApproveManageSystem = true,
  canDeleteExportSystem = true,
  canViewUsersSection = true,
  canCreateEditUsers = true,
  canApproveManageUsers = true,
  canDeleteExportUsers = true,
  canViewTemplates,
  canCreateEditTemplates,
  canDeleteExportTemplates,
  requestedSubTab = null,
  onClearRequestedSubTab,
  savingSystem,
  savingCalendar,
  savingSheets,
  syncingSheets,
  pullingSheets = false,
  mailTransport,
  testingEmail = false,
  onChangeSystemConfig,
  onChangeAvailability,
  onChangeSheetsConfig,
  onSaveSystemConfig,
  onSaveAvailability,
  onSaveSheetsConfig,
  onSyncAllSheets,
  onPullAllSheets,
  onTestEmailDelivery,
  messageTemplates = [],
  onCreateTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  roles,
  staffAccounts,
  registeredUsers,
  currentUser,
  savingRoles,
  onChangeRoles,
  onSaveRoles,
  onCreateStaff,
  onUpdateStaff,
  onDeleteStaff,
  onCreateVisitorUser,
  onUpdateVisitorUser,
}: AdminSystemConfigTabProps) {
  const effectiveCanViewTemplates = canViewTemplates ?? canViewSystemSections;
  const effectiveCanCreateEditTemplates = canCreateEditTemplates ?? canCreateEditSystem;
  const effectiveCanDeleteExportTemplates = canDeleteExportTemplates ?? canDeleteExportSystem;

  const [subTab, setSubTab] = useState<ConfigSection>(() => {
    if (requestedSubTab === 'users' && canViewUsersSection) return 'users';
    if (requestedSubTab === 'templates' && effectiveCanViewTemplates) return 'templates';
    if (canViewSystemSections) {
      return requestedSubTab && requestedSubTab !== 'users' && requestedSubTab !== 'templates'
        ? requestedSubTab
        : 'general';
    }
    if (effectiveCanViewTemplates) return 'templates';
    return canViewUsersSection ? 'users' : 'general';
  });
  const [newSlotTime, setNewSlotTime] = useState<string>('15:00');
  const [newSlotEndTime, setNewSlotEndTime] = useState<string>('16:30');
  const [newSlotLabel, setNewSlotLabel] = useState<string>(() =>
    buildSlotRangeLabel('15:00', '16:30')
  );
  const [newSlotLabelManual, setNewSlotLabelManual] = useState<boolean>(false);
  const [newSlotCapacity, setNewSlotCapacity] = useState<number>(3);
  const [newSlotError, setNewSlotError] = useState<string>('');
  const [draftSlotDirty, setDraftSlotDirty] = useState<boolean>(false);
  const [newBlockedDate, setNewBlockedDate] = useState<string>('');
  const [newBlockedReason, setNewBlockedReason] = useState<string>('');
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [copiedExternalScript, setCopiedExternalScript] = useState<boolean>(false);
  const [showExternalScript, setShowExternalScript] = useState<boolean>(false);
  const [testingExternalId, setTestingExternalId] = useState<string | null>(null);
  const [externalSaveFeedback, setExternalSaveFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [externalTestFeedback, setExternalTestFeedback] = useState<
    Record<
      string,
      {
        ok: boolean;
        message: string;
        headers?: string[];
      }
    >
  >({});
  const [liveExternalStats, setLiveExternalStats] = useState<
    Record<
      string,
      {
        totalRows: number;
        sheetName?: string;
        error?: string;
      }
    >
  >({});
  const [refreshingExternalCounts, setRefreshingExternalCounts] = useState<boolean>(false);

  const connectedExternalKey = useMemo(
    () =>
      (systemConfig.externalGazetteSources ?? [])
        .filter((s) => Boolean(s.sourceUrl?.trim()))
        .map((s) => `${s.id}|${s.sourceUrl.trim()}|${s.sheetName.trim()}`)
        .join(';;'),
    [systemConfig.externalGazetteSources]
  );

  const refreshLiveExternalCounts = useCallback(
    async (forceRefresh = true) => {
      if (!authToken || !connectedExternalKey) return;
      setRefreshingExternalCounts(true);
      try {
        const qs = forceRefresh ? '?refresh=1' : '';
        const res = await fetch(`/api/admin/external-sheets/analytics${qs}`, {
          headers: { Authorization: `Bearer ${authToken}` },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as ExternalGazettesAnalyticsResponse;
        if (!data.ok || !Array.isArray(data.sources)) return;

        const nextLive: Record<string, { totalRows: number; sheetName?: string; error?: string }> =
          {};
        for (const s of data.sources) {
          if (
            s.configured &&
            !s.error &&
            (s.statsGranularity === 'full' || s.statsGranularity === 'count_only')
          ) {
            nextLive[s.sourceId] = {
              totalRows: s.totalRows,
              sheetName: s.sheetName,
            };
          } else if (s.configured && s.error) {
            nextLive[s.sourceId] = {
              totalRows: s.totalRows,
              sheetName: s.sheetName,
              error: s.error,
            };
          }
        }
        setLiveExternalStats(nextLive);
      } catch {
        // Non-blocking live check
      } finally {
        setRefreshingExternalCounts(false);
      }
    },
    [authToken, connectedExternalKey]
  );

  useEffect(() => {
    if (subTab === 'sheets' && authToken && connectedExternalKey) {
      void refreshLiveExternalCounts(true);
    }
  }, [subTab, authToken, connectedExternalKey, refreshLiveExternalCounts]);

  const persistExternalSourcesConfig = async (
    nextConfig: SystemGeneralConfig,
    successMessage = 'Fuentes externas de Google Sheets guardadas correctamente.'
  ) => {
    setExternalSaveFeedback(null);
    const saved = await onSaveSystemConfig(nextConfig);
    if (saved === false) {
      setExternalSaveFeedback({
        ok: false,
        message:
          'No se pudieron guardar los enlaces. Verifique que las URLs empiecen por https://docs.google.com/spreadsheets o https://script.google.com y vuelva a intentarlo.',
      });
      return false;
    }
    setExternalSaveFeedback({
      ok: true,
      message: successMessage,
    });
    return true;
  };

  useEffect(() => {
    if (!requestedSubTab) return;
    if (requestedSubTab === 'users' && canViewUsersSection) {
      setSubTab('users');
    } else if (requestedSubTab === 'templates' && effectiveCanViewTemplates) {
      setSubTab('templates');
    } else if (
      requestedSubTab !== 'users' &&
      requestedSubTab !== 'templates' &&
      canViewSystemSections
    ) {
      setSubTab(requestedSubTab);
    }
    onClearRequestedSubTab?.();
  }, [
    requestedSubTab,
    canViewSystemSections,
    effectiveCanViewTemplates,
    canViewUsersSection,
    onClearRequestedSubTab,
  ]);

  useEffect(() => {
    if (subTab === 'users' && !canViewUsersSection) {
      setSubTab(
        canViewSystemSections ? 'general' : effectiveCanViewTemplates ? 'templates' : 'general'
      );
    } else if (subTab === 'templates' && !effectiveCanViewTemplates) {
      setSubTab(canViewSystemSections ? 'general' : canViewUsersSection ? 'users' : 'general');
    } else if (
      subTab !== 'users' &&
      subTab !== 'templates' &&
      !canViewSystemSections
    ) {
      setSubTab(
        effectiveCanViewTemplates ? 'templates' : canViewUsersSection ? 'users' : 'general'
      );
    }
  }, [subTab, canViewSystemSections, effectiveCanViewTemplates, canViewUsersSection]);

  const enabledSlots = availability.timeSlots
    .filter((s) => s.enabled)
    .sort((a, b) => a.time.localeCompare(b.time));
  const serviceStart = enabledSlots[0]?.time;
  const serviceEnd = enabledSlots.reduce<string>((latest, slot) => {
    const candidate = slot.endTime || slot.time;
    return !latest || candidate > latest ? candidate : latest;
  }, '');

  const hasInvalidExistingSlot = availability.timeSlots.some((slot) =>
    Boolean(slot.endTime && /^\d{2}:\d{2}$/.test(slot.endTime) && slot.endTime <= slot.time)
  );

  const handleSaveCalendarClick = () => {
    if (hasInvalidExistingSlot) {
      setNewSlotError(
        'Revise los bloques horarios: en cada bloque la hora final debe ser posterior a la hora de inicio.'
      );
      return;
    }
    let nextAvailability = availability;
    if (draftSlotDirty) {
      if (!/^\d{2}:\d{2}$/.test(newSlotTime) || !/^\d{2}:\d{2}$/.test(newSlotEndTime)) {
        setNewSlotError('Indique una hora de inicio y una hora final válidas.');
        return;
      }
      if (newSlotEndTime <= newSlotTime) {
        setNewSlotError('La hora final debe ser posterior a la hora de inicio.');
        return;
      }
      nextAvailability = {
        ...availability,
        timeSlots: [
          ...availability.timeSlots,
          {
            id: `slot-${Date.now()}`,
            time: newSlotTime,
            endTime: newSlotEndTime,
            label:
              newSlotLabel.trim() ||
              buildSlotRangeLabel(newSlotTime, newSlotEndTime),
            enabled: true,
            capacity: newSlotCapacity,
          },
        ].sort((a, b) => a.time.localeCompare(b.time)),
      };
      setDraftSlotDirty(false);
      setNewSlotLabelManual(false);
      setNewSlotError('');
      onChangeAvailability(nextAvailability, false, true);
    } else {
      setNewSlotError('');
    }
    void onSaveAvailability(nextAvailability);
  };

  return (
    <div className="space-y-6">
      {/* Segmented Config Sub-navigation */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-2 inline-flex flex-wrap gap-1">
        {canViewSystemSections && (
          <>
            <button
              type="button"
              onClick={() => setSubTab('general')}
              className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'general'
                  ? 'bg-[#0F2C59] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
              }`}
            >
              Datos Institucionales y Sala
            </button>
            <button
              type="button"
              onClick={() => setSubTab('calendar')}
              className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'calendar'
                  ? 'bg-[#0F2C59] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
              }`}
            >
              Agenda y Horarios (Calendly)
            </button>
            <button
              type="button"
              onClick={() => setSubTab('sheets')}
              className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'sheets'
                  ? 'bg-[#0F2C59] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
              }`}
            >
              Integración Google Sheets
            </button>
          </>
        )}
        {effectiveCanViewTemplates && (
          <button
            type="button"
            onClick={() => setSubTab('templates')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'templates'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>Plantillas de Mensajes</span>
          </button>
        )}
        {canViewUsersSection && (
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'users'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>Usuarios y Permisos</span>
          </button>
        )}
      </div>

      {/* SUB-TAB 1: GENERAL SYSTEM SETTINGS */}
      {subTab === 'general' && canViewSystemSections && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onSaveSystemConfig();
            }}
            className="space-y-6"
          >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#1A1A1A]">
                Configuración General del Sistema
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
                Parámetros institucionales, reglas operativas de la Sala de Lectura y flujos automáticos con préstamos y reservaciones.
              </p>
            </div>
            {canCreateEditSystem ? (
              <button
                type="submit"
                disabled={savingSystem}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {savingSystem ? 'Guardando...' : 'Guardar configuración'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#4A5568] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md shrink-0">
                <Lock className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                <span>Solo lectura por rol</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="cfg-inst-name"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Nombre de la institución
              </label>
              <input
                id="cfg-inst-name"
                type="text"
                value={systemConfig.institutionName}
                onChange={(e) =>
                  onChangeSystemConfig({ ...systemConfig, institutionName: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-inst-sub"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Lema / Subtítulo institucional
              </label>
              <input
                id="cfg-inst-sub"
                type="text"
                value={systemConfig.subtitle}
                onChange={(e) =>
                  onChangeSystemConfig({ ...systemConfig, subtitle: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-inst-email"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Correo oficial de atención
              </label>
              <input
                id="cfg-inst-email"
                type="email"
                value={systemConfig.email}
                onChange={(e) =>
                  onChangeSystemConfig({ ...systemConfig, email: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-inst-phone"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Teléfono institucional
              </label>
              <input
                id="cfg-inst-phone"
                type="text"
                value={systemConfig.phone}
                onChange={(e) =>
                  onChangeSystemConfig({ ...systemConfig, phone: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="cfg-inst-address"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Dirección de la sede
              </label>
              <input
                id="cfg-inst-address"
                type="text"
                value={systemConfig.address}
                onChange={(e) =>
                  onChangeSystemConfig({ ...systemConfig, address: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-inst-hours"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Horario visible en portal
              </label>
              <input
                id="cfg-inst-hours"
                type="text"
                value={systemConfig.hours}
                onChange={(e) =>
                  onChangeSystemConfig({ ...systemConfig, hours: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-max-hours"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Duración máxima de préstamo en sala (horas)
              </label>
              <input
                id="cfg-max-hours"
                type="number"
                min={1}
                max={8}
                value={systemConfig.maxLoanHoursInRoom}
                onChange={(e) =>
                  onChangeSystemConfig({
                    ...systemConfig,
                    maxLoanHoursInRoom: Math.max(1, Math.min(8, Number(e.target.value) || 4)),
                  })
                }
                className="w-32 px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
              />
            </div>
          </div>

          {/* Operational & Preservation Toggles */}
          <div className="pt-5 border-t border-[#E2E8F0] space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
              Políticas de Circulación y Preservación en Sala
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  key: 'publicReservationsEnabled' as const,
                  label: 'Permitir nuevas reservaciones desde el portal público',
                },
                {
                  key: 'guidedToursEnabled' as const,
                  label: 'Habilitar solicitudes públicas de Visitas Guiadas',
                },
                {
                  key: 'autoCreateLoanOnCheckIn' as const,
                  label: 'Crear préstamo automático al pasar una reserva a «En sala»',
                },
                {
                  key: 'requireIdDocument' as const,
                  label: 'Exigir documento de identidad vigente al ingresar',
                },
                {
                  key: 'pencilOnly' as const,
                  label: 'Uso exclusivo de lápiz de grafito en mesa de consulta',
                },
                {
                  key: 'noFlashPhotography' as const,
                  label: 'Prohibir fotografía con flash o escáneres de contacto',
                },
                {
                  key: 'glovesForPre1900' as const,
                  label: 'Exigir guantes y atril en documentos anteriores a 1900',
                },
              ].map((rule) => (
                <label
                  key={rule.key}
                  className="flex items-start gap-3 p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={
                      rule.key === 'guidedToursEnabled'
                        ? systemConfig.guidedToursEnabled !== false
                        : Boolean(systemConfig[rule.key])
                    }
                    onChange={(e) =>
                      onChangeSystemConfig({
                        ...systemConfig,
                        [rule.key]: e.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                  />
                  <span className="text-xs sm:text-sm text-[#1A1A1A] leading-snug">
                    {rule.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
          </form>

          {/* Configurable Inventory Dropdowns */}
          <div className="pt-5 border-t border-[#E2E8F0] space-y-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                Catálogos Desplegables de Inventario
              </h3>
              <p className="mt-1 text-xs text-[#4A5568]">
                Agregue, edite o elimine las opciones disponibles en «Institución», «Tipo de Registro», «Sub-Fondo», «Estado de conservación» y «Accesibilidad y Consulta» del módulo de Inventario y las fichas públicas.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <InstitutionsSiglasPanel
                title="Opciones y Siglas de «Institución»"
                description="Entidades y archivos adscritos junto con sus siglas institucionales para ID de inventario y QR."
                readOnly={!hasGlobalInstitutionAccess || !canCreateEditSystem}
                institutions={
                  systemConfig.inventoryInstitutions &&
                  systemConfig.inventoryInstitutions.length > 0
                    ? systemConfig.inventoryInstitutions
                    : DEFAULT_INSTITUTION_OPTIONS
                }
                institutionSiglas={systemConfig.institutionSiglas}
                onUpdateInstitutions={(nextInstitutions, nextSiglas) =>
                  onChangeSystemConfig(
                    {
                      ...systemConfig,
                      inventoryInstitutions: nextInstitutions,
                      institutionSiglas: nextSiglas,
                    },
                    true
                  )
                }
              />

              <CatalogOptionsPanel
                title="Opciones del campo «Tipo de Registro»"
                description="Formato o tipología del registro (Libro, Revista, Documento, Foto, Mapa, Plano...)."
                inputId="cfg-new-inventory-class"
                placeholder="Ej. Folleto, Partitura, Microfilm..."
                readOnly={!canCreateEditSystem}
                options={
                  systemConfig.inventoryClasses &&
                  systemConfig.inventoryClasses.length > 0
                    ? systemConfig.inventoryClasses
                    : DEFAULT_CLASS_OPTIONS
                }
                onUpdateOptions={(nextClasses) =>
                  onChangeSystemConfig(
                    { ...systemConfig, inventoryClasses: nextClasses },
                    true
                  )
                }
              />

              <CatalogOptionsPanel
                title="Opciones del campo «Sub-Fondo»"
                description="Sub-Fondos, secciones patrimoniales o fondos disponibles al catalogar."
                inputId="cfg-new-inventory-collection"
                placeholder="Ej. Cartografía Histórica, Folletos Zulianos..."
                readOnly={!canCreateEditSystem}
                options={
                  systemConfig.inventoryCollections &&
                  systemConfig.inventoryCollections.length > 0
                    ? systemConfig.inventoryCollections
                    : DEFAULT_COLLECTION_OPTIONS
                }
                onUpdateOptions={(nextCollections) =>
                  onChangeSystemConfig(
                    { ...systemConfig, inventoryCollections: nextCollections },
                    true
                  )
                }
              />

              <CatalogOptionsPanel
                title="Opciones del campo «Estado de conservación»"
                description="Condición física o de preservación registrada en el inventario y la ficha técnica."
                inputId="cfg-new-conservation-state"
                placeholder="Ej. Óptimo, Delicado, En restauración..."
                readOnly={!canCreateEditSystem}
                options={
                  systemConfig.inventoryConservationStates &&
                  systemConfig.inventoryConservationStates.length > 0
                    ? systemConfig.inventoryConservationStates
                    : DEFAULT_CONSERVATION_STATES
                }
                onUpdateOptions={(nextStates) =>
                  onChangeSystemConfig(
                    { ...systemConfig, inventoryConservationStates: nextStates },
                    true
                  )
                }
              />
            </div>

            <AccessibilityOptionsPanel
              title="Opciones del campo «Accesibilidad y Consulta»"
              description="Defina cada nivel de acceso (Consulta libre, Limitada, Restringida, etc.) junto con una descripción breve sobre sus condiciones."
              readOnly={!canCreateEditSystem}
              options={
                systemConfig.inventoryAccessibilityOptions &&
                systemConfig.inventoryAccessibilityOptions.length > 0
                  ? systemConfig.inventoryAccessibilityOptions
                  : DEFAULT_ACCESSIBILITY_OPTIONS
              }
              onUpdateOptions={(nextAccessOptions) =>
                onChangeSystemConfig(
                  {
                    ...systemConfig,
                    inventoryAccessibilityOptions: nextAccessOptions,
                  },
                  true
                )
              }
            />
          </div>

          {/* Configurable Blog Dropdown: Línea Temática */}
          <div className="pt-5 border-t border-[#E2E8F0] space-y-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                Catálogos Desplegables del Blog
              </h3>
              <p className="mt-1 text-xs text-[#4A5568]">
                Agregue, edite o elimine las opciones disponibles en los campos desplegables «Línea Temática» y «Autor(es)» al redactar nuevos artículos del Blog.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <CatalogOptionsPanel
                title="Opciones del campo «Línea Temática»"
                description="Líneas editoriales y áreas de investigación disponibles en el módulo Blog."
                inputId="cfg-new-blog-thematic-line"
                placeholder="Ej. Genealogía y Heráldica, Historia Eclesiástica..."
                readOnly={!canCreateEditSystem}
                options={
                  systemConfig.blogThematicLines &&
                  systemConfig.blogThematicLines.length > 0
                    ? systemConfig.blogThematicLines
                    : DEFAULT_BLOG_THEMATIC_LINES
                }
                onUpdateOptions={(nextLines) =>
                  onChangeSystemConfig(
                    { ...systemConfig, blogThematicLines: nextLines },
                    true
                  )
                }
              />

              <CatalogOptionsPanel
                title="Opciones del campo «Autor(es)»"
                description="Investigadores, autores y comités editoriales disponibles en el selector del Blog."
                inputId="cfg-new-blog-author"
                placeholder="Ej. Dra. Mariela Quintero Vílchez, Equipo Editorial..."
                readOnly={!canCreateEditSystem}
                options={
                  systemConfig.blogAuthors &&
                  systemConfig.blogAuthors.length > 0
                    ? systemConfig.blogAuthors
                    : DEFAULT_BLOG_AUTHORS
                }
                onUpdateOptions={(nextAuthors) =>
                  onChangeSystemConfig(
                    { ...systemConfig, blogAuthors: nextAuthors },
                    true
                  )
                }
              />
            </div>
          </div>

          {/* Configurable Press Dropdowns */}
          <div id="cfg-press-catalogs" className="pt-5 border-t border-[#E2E8F0] space-y-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                Catálogos Desplegables de Prensa y Eventos
              </h3>
              <p className="mt-1 text-xs text-[#4A5568]">
                Administre las opciones disponibles en «Categoría de Prensa / Evento» y «Vocería / Redacción» al publicar notas desde el módulo Prensa y Eventos.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <CatalogOptionsPanel
                title="Opciones del campo «Categoría de Prensa / Evento»"
                description="Tipos de notas de prensa, comunicados y eventos públicos disponibles en la sección Prensa."
                inputId="cfg-new-press-category"
                placeholder="Ej. Rueda de Prensa, Jornada Archivística..."
                readOnly={!canCreateEditSystem}
                options={
                  systemConfig.pressCategories &&
                  systemConfig.pressCategories.length > 0
                    ? systemConfig.pressCategories
                    : DEFAULT_PRESS_CATEGORIES
                }
                onUpdateOptions={(nextCats) =>
                  onChangeSystemConfig(
                    { ...systemConfig, pressCategories: nextCats },
                    true
                  )
                }
              />

              <CatalogOptionsPanel
                title="Opciones del campo «Vocería / Redacción»"
                description="Periodistas, voceros y coordinaciones disponibles en el módulo Prensa y Eventos."
                inputId="cfg-new-press-author"
                placeholder="Ej. Lic. Adriana Parra (Prensa AHEZ)..."
                readOnly={!canCreateEditSystem}
                options={
                  systemConfig.pressAuthors &&
                  systemConfig.pressAuthors.length > 0
                    ? systemConfig.pressAuthors
                    : DEFAULT_PRESS_AUTHORS
                }
                onUpdateOptions={(nextPressAuthors) =>
                  onChangeSystemConfig(
                    { ...systemConfig, pressAuthors: nextPressAuthors },
                    true
                  )
                }
              />
            </div>
          </div>

          {/* Configurable Red de Archivos (Logos + Institutional Information) */}
          <div className="pt-5 border-t border-[#E2E8F0] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                  Red de Archivos (Franja de Logos e Información Institucional)
                </h3>
                <p className="mt-1 text-xs text-[#4A5568]">
                  Agregue archivos integrantes subiendo la URL de su logotipo, edite su información institucional o elimínelos. Los logos se muestran en escala de grises dentro de la cinta continua de la sección «Red de Archivos» del Portal Público.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#0F2C59] shrink-0">
                {(systemConfig.archiveNetwork && systemConfig.archiveNetwork.length > 0
                  ? systemConfig.archiveNetwork
                  : DEFAULT_ARCHIVE_NETWORK
                ).length}{' '}
                archivos en red
              </span>
            </div>

            <ArchiveNetworkConfigPanel
              readOnly={!canCreateEditSystem}
              members={
                systemConfig.archiveNetwork && systemConfig.archiveNetwork.length > 0
                  ? systemConfig.archiveNetwork
                  : DEFAULT_ARCHIVE_NETWORK
              }
              onUpdateMembers={(nextMembers) =>
                onChangeSystemConfig(
                  { ...systemConfig, archiveNetwork: nextMembers },
                  true
                )
              }
            />
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CALENDLY-STYLE AGENDA */}
      {subTab === 'calendar' && canViewSystemSections && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#1A1A1A]">
                Agenda de Sala de Lectura y Cupos
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
                Configure días laborables, límite de ítems por turno (máx. 10), bloques horarios y feriados bloqueados.
              </p>
            </div>
            {canCreateEditSystem ? (
              <button
                type="button"
                disabled={savingCalendar}
                onClick={handleSaveCalendarClick}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer shrink-0"
              >
                {savingCalendar ? 'Guardando...' : 'Guardar disponibilidad'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#4A5568] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md shrink-0">
                <Lock className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                <span>Solo lectura por rol</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                  Días laborables habilitados
                </h3>
                <span className="text-[11px] font-medium text-[#0F2C59]">
                  {availability.enabledWeekdays.length === 0
                    ? 'Ningún día habilitado'
                    : `Activos: ${WEEKDAYS.filter((w) =>
                        availability.enabledWeekdays.includes(w.id)
                      )
                        .map((w) => w.label)
                        .join(', ')}`}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((wd) => {
                  const enabled = availability.enabledWeekdays.includes(wd.id);
                  return (
                    <button
                      key={wd.id}
                      type="button"
                      onClick={() => {
                        const order = [1, 2, 3, 4, 5, 6, 0];
                        const nextSet = new Set(
                          enabled
                            ? availability.enabledWeekdays.filter((d) => d !== wd.id)
                            : [...availability.enabledWeekdays, wd.id]
                        );
                        const next = order.filter((d) => nextSet.has(d));
                        onChangeAvailability(
                          { ...availability, enabledWeekdays: next },
                          true
                        );
                      }}
                      className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        enabled
                          ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                          : 'bg-[#F9F9F7] text-[#4A5568] border-[#E2E8F0]'
                      }`}
                    >
                      {wd.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-2">
              <label
                htmlFor="admin-max-items"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4A5568]"
              >
                Límite de piezas por turno
              </label>
              <input
                id="admin-max-items"
                type="number"
                min={1}
                max={10}
                value={availability.maxItemsPerReservation}
                onChange={(e) =>
                  onChangeAvailability({
                    ...availability,
                    maxItemsPerReservation: Math.max(
                      1,
                      Math.min(10, Number(e.target.value) || 5)
                    ),
                  })
                }
                className="w-28 px-3 py-2 text-sm font-mono tabular-nums bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
              />

              <div className="pt-3 border-t border-[#E2E8F0]">
                <label
                  htmlFor="admin-max-tour-attendees"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4A5568]"
                >
                  Cupo máximo por horario (Visitas Guiadas)
                </label>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <input
                    id="admin-max-tour-attendees"
                    type="number"
                    min={5}
                    max={250}
                    disabled={!canCreateEditSystem}
                    value={systemConfig.maxGuidedTourAttendeesPerSlot ?? 40}
                    onChange={(e) =>
                      onChangeSystemConfig(
                        {
                          ...systemConfig,
                          maxGuidedTourAttendeesPerSlot: Math.max(
                            5,
                            Math.min(250, Number(e.target.value) || 40)
                          ),
                        },
                        true
                      )
                    }
                    className="w-28 px-3 py-2 text-sm font-mono tabular-nums bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-60"
                  />
                  <span className="text-xs text-[#4A5568]">personas / turno</span>
                </div>
                <label className="mt-2.5 flex items-center gap-2 text-xs text-[#1A1A1A] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canCreateEditSystem}
                    checked={systemConfig.guidedToursEnabled !== false}
                    onChange={(e) =>
                      onChangeSystemConfig(
                        {
                          ...systemConfig,
                          guidedToursEnabled: e.target.checked,
                        },
                        true
                      )
                    }
                    className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                  />
                  <span>Recibir solicitudes públicas de visitas guiadas</span>
                </label>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-[#E2E8F0] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                Bloques horarios y cupo máximo de investigadores
              </h3>
              {serviceStart && serviceEnd && (
                <p className="text-xs font-medium text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-1 rounded">
                  Horario de atención visible en reservas y sala:{' '}
                  <span className="font-mono tabular-nums font-semibold">
                    {formatTime12h(serviceStart)} – {formatTime12h(serviceEnd)}
                  </span>
                </p>
              )}
            </div>

            <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md">
              {availability.timeSlots.map((slot) => {
                const slotHasInvalidRange = Boolean(
                  slot.endTime &&
                    /^\d{2}:\d{2}$/.test(slot.endTime) &&
                    slot.endTime <= slot.time
                );
                return (
                  <div
                    key={slot.id}
                    className={`p-3.5 space-y-2 ${slotHasInvalidRange ? 'bg-[#FEF2F2]/60' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          type="checkbox"
                          checked={slot.enabled}
                          aria-label={`Habilitar bloque ${slot.label}`}
                          onChange={(e) => {
                            const nextSlots = availability.timeSlots.map((s) =>
                              s.id === slot.id ? { ...s, enabled: e.target.checked } : s
                            );
                            const stillInvalid = nextSlots.some((s) =>
                              Boolean(s.endTime && /^\d{2}:\d{2}$/.test(s.endTime) && s.endTime <= s.time)
                            );
                            onChangeAvailability(
                              { ...availability, timeSlots: nextSlots },
                              !stillInvalid,
                              stillInvalid
                            );
                          }}
                          className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                        />

                        <label className="text-[11px] text-[#4A5568] flex items-center gap-1.5">
                          <span>Inicio:</span>
                          <input
                            type="time"
                            value={slot.time}
                            aria-label={`Hora de inicio de ${slot.label}`}
                            onChange={(e) => {
                              const nextStart = e.target.value;
                              if (!/^\d{2}:\d{2}$/.test(nextStart)) return;
                              const nextSlots = availability.timeSlots.map((s) => {
                                if (s.id !== slot.id) return s;
                                const prevAuto = buildSlotRangeLabel(s.time, s.endTime);
                                const shouldUpdateLabel =
                                  !s.label.trim() ||
                                  normalizeSlotLabel(s.label) === normalizeSlotLabel(prevAuto);
                                const nextInvalid = Boolean(
                                  s.endTime &&
                                    /^\d{2}:\d{2}$/.test(s.endTime) &&
                                    s.endTime <= nextStart
                                );
                                return {
                                  ...s,
                                  time: nextStart,
                                  label:
                                    shouldUpdateLabel && !nextInvalid
                                      ? buildSlotRangeLabel(nextStart, s.endTime)
                                      : s.label,
                                };
                              });
                              const anyInvalid = nextSlots.some((s) =>
                                Boolean(s.endTime && /^\d{2}:\d{2}$/.test(s.endTime) && s.endTime <= s.time)
                              );
                              if (!anyInvalid) setNewSlotError('');
                              onChangeAvailability(
                                { ...availability, timeSlots: nextSlots },
                                false,
                                anyInvalid
                              );
                            }}
                            className="px-2 py-1 text-xs font-mono tabular-nums bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
                          />
                        </label>

                        <label className="text-[11px] text-[#4A5568] flex items-center gap-1.5">
                          <span>Fin:</span>
                          <input
                            type="time"
                            value={slot.endTime || ''}
                            aria-label={`Hora final de ${slot.label}`}
                            onChange={(e) => {
                              const nextEnd = e.target.value;
                              const normalizedEnd =
                                /^\d{2}:\d{2}$/.test(nextEnd) ? nextEnd : undefined;
                              const nextSlots = availability.timeSlots.map((s) => {
                                if (s.id !== slot.id) return s;
                                const prevAuto = buildSlotRangeLabel(s.time, s.endTime);
                                const shouldUpdateLabel =
                                  !s.label.trim() ||
                                  normalizeSlotLabel(s.label) === normalizeSlotLabel(prevAuto);
                                const nextInvalid = Boolean(
                                  normalizedEnd && normalizedEnd <= s.time
                                );
                                return {
                                  ...s,
                                  endTime: normalizedEnd,
                                  label:
                                    shouldUpdateLabel && !nextInvalid
                                      ? buildSlotRangeLabel(s.time, normalizedEnd)
                                      : s.label,
                                };
                              });
                              const anyInvalid = nextSlots.some((s) =>
                                Boolean(s.endTime && /^\d{2}:\d{2}$/.test(s.endTime) && s.endTime <= s.time)
                              );
                              if (!anyInvalid) setNewSlotError('');
                              onChangeAvailability(
                                { ...availability, timeSlots: nextSlots },
                                false,
                                anyInvalid
                              );
                            }}
                            className={`px-2 py-1 text-xs font-mono tabular-nums bg-[#F9F9F7] border rounded text-[#1A1A1A] ${
                              slotHasInvalidRange ? 'border-[#DC2626]' : 'border-[#E2E8F0]'
                            }`}
                          />
                        </label>

                        <input
                          type="text"
                          value={slot.label}
                          aria-label="Etiqueta visible del bloque"
                          onChange={(e) => {
                            const nextSlots = availability.timeSlots.map((s) =>
                              s.id === slot.id ? { ...s, label: e.target.value } : s
                            );
                            const anyInvalid = nextSlots.some((s) =>
                              Boolean(s.endTime && /^\d{2}:\d{2}$/.test(s.endTime) && s.endTime <= s.time)
                            );
                            onChangeAvailability(
                              { ...availability, timeSlots: nextSlots },
                              false,
                              anyInvalid
                            );
                          }}
                          className="w-48 px-2.5 py-1 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
                        />
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="text-xs text-[#4A5568] flex items-center gap-2">
                          <span>Cupos:</span>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={slot.capacity}
                            onChange={(e) => {
                              const nextSlots = availability.timeSlots.map((s) =>
                                s.id === slot.id
                                  ? {
                                      ...s,
                                      capacity: Math.max(
                                        1,
                                        Math.min(30, Number(e.target.value) || 1)
                                      ),
                                    }
                                  : s
                              );
                              const anyInvalid = nextSlots.some((s) =>
                                Boolean(s.endTime && /^\d{2}:\d{2}$/.test(s.endTime) && s.endTime <= s.time)
                              );
                              onChangeAvailability(
                                { ...availability, timeSlots: nextSlots },
                                false,
                                anyInvalid
                              );
                            }}
                            className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                          />
                        </label>

                        <button
                          type="button"
                          aria-label={`Eliminar bloque ${slot.label}`}
                          onClick={() => {
                            const nextSlots = availability.timeSlots.filter(
                              (s) => s.id !== slot.id
                            );
                            const anyInvalid = nextSlots.some((s) =>
                              Boolean(s.endTime && /^\d{2}:\d{2}$/.test(s.endTime) && s.endTime <= s.time)
                            );
                            if (!anyInvalid) setNewSlotError('');
                            onChangeAvailability(
                              { ...availability, timeSlots: nextSlots },
                              !anyInvalid,
                              anyInvalid
                            );
                          }}
                          className="p-1.5 text-[#4A5568] hover:text-[#991B1B] rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    {slotHasInvalidRange && (
                      <p className="text-[11px] text-[#991B1B]">
                        La hora final debe ser posterior a la hora de inicio.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                    Hora inicio (24h)
                  </label>
                  <input
                    type="time"
                    value={newSlotTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewSlotTime(val);
                      setDraftSlotDirty(true);
                      setNewSlotError('');
                      if (!newSlotLabelManual) {
                        setNewSlotLabel(buildSlotRangeLabel(val, newSlotEndTime));
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                    Hora final (24h)
                  </label>
                  <input
                    type="time"
                    value={newSlotEndTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewSlotEndTime(val);
                      setDraftSlotDirty(true);
                      setNewSlotError('');
                      if (!newSlotLabelManual) {
                        setNewSlotLabel(buildSlotRangeLabel(newSlotTime, val));
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                    Etiqueta visible
                  </label>
                  <input
                    type="text"
                    value={newSlotLabel}
                    onChange={(e) => {
                      setNewSlotLabel(e.target.value);
                      setDraftSlotDirty(true);
                      setNewSlotLabelManual(e.target.value.trim().length > 0);
                    }}
                    placeholder="03:00 p. m. – 04:30 p. m."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                    Cupos
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={newSlotCapacity}
                    onChange={(e) => {
                      setNewSlotCapacity(Number(e.target.value) || 3);
                      setDraftSlotDirty(true);
                    }}
                    className="w-20 px-3 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!/^\d{2}:\d{2}$/.test(newSlotTime) || !/^\d{2}:\d{2}$/.test(newSlotEndTime)) {
                      setNewSlotError('Indique una hora de inicio y una hora final válidas.');
                      return;
                    }
                    if (newSlotEndTime <= newSlotTime) {
                      setNewSlotError('La hora final debe ser posterior a la hora de inicio.');
                      return;
                    }
                    setNewSlotError('');
                    onChangeAvailability(
                      {
                        ...availability,
                        timeSlots: [
                          ...availability.timeSlots,
                          {
                            id: `slot-${Date.now()}`,
                            time: newSlotTime,
                            endTime: newSlotEndTime,
                            label:
                              newSlotLabel.trim() ||
                              buildSlotRangeLabel(newSlotTime, newSlotEndTime),
                            enabled: true,
                            capacity: newSlotCapacity,
                          },
                        ].sort((a, b) => a.time.localeCompare(b.time)),
                      },
                      true
                    );
                    setDraftSlotDirty(false);
                    setNewSlotLabelManual(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Agregar bloque</span>
                </button>
              </div>
              {draftSlotDirty && !newSlotError && (
                <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded px-3 py-1.5">
                  Tienes un nuevo bloque preparado. Pulsa «Agregar bloque» o «Guardar disponibilidad» para incluirlo.
                </p>
              )}
              {newSlotError && (
                <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-1.5">
                  {newSlotError}
                </p>
              )}
            </div>
          </div>

          <div className="pt-5 border-t border-[#E2E8F0] space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
              Fechas cerradas o bloqueadas
            </h3>

            <div className="flex flex-wrap items-end gap-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={newBlockedDate}
                  onChange={(e) => setNewBlockedDate(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Motivo institucional
                </label>
                <input
                  type="text"
                  value={newBlockedReason}
                  onChange={(e) => setNewBlockedReason(e.target.value)}
                  placeholder="Ej. Jornada de conservación preventiva"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(newBlockedDate)) return;
                  const filtered = availability.blockedDates.filter(
                    (b) => b.date !== newBlockedDate
                  );
                  onChangeAvailability(
                    {
                      ...availability,
                      blockedDates: [
                        ...filtered,
                        {
                          date: newBlockedDate,
                          reason:
                            newBlockedReason.trim() || 'Fecha bloqueada por administración',
                        },
                      ].sort((a, b) => a.date.localeCompare(b.date)),
                    },
                    true
                  );
                  setNewBlockedDate('');
                  setNewBlockedReason('');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bloquear fecha</span>
              </button>
            </div>

            {availability.blockedDates.length > 0 && (
              <ul className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md">
                {availability.blockedDates.map((b) => (
                  <li
                    key={b.date}
                    className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs sm:text-sm"
                  >
                    <div>
                      <span className="font-mono tabular-nums font-medium text-[#0F2C59]">
                        {b.date}
                      </span>
                      <span className="mx-2 text-[#CBD5E1]">·</span>
                      <span className="text-[#4A5568]">{b.reason}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAvailability(
                          {
                            ...availability,
                            blockedDates: availability.blockedDates.filter(
                              (item) => item.date !== b.date
                            ),
                          },
                          true
                        )
                      }
                      className="text-xs text-[#991B1B] hover:underline cursor-pointer"
                    >
                      Habilitar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: GOOGLE SHEETS */}
      {subTab === 'sheets' && canViewSystemSections && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#1A1A1A]">
                Conexión con Google Sheets (Base de Datos Completa)
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#4A5568] leading-relaxed">
                Conecte su hoja de cálculo mediante Google Apps Script para crear y respaldar automáticamente las 15 tablas del sistema: Reservaciones, Inventario (manual y carga masiva), Préstamos, Usuarios, Blog, Prensa, Suscriptores, Campañas, Campañas Prensa, Personal, Roles, Configuración, Plantillas, Informes Patrimoniales y Visitas Guiadas, además de habilitar el envío de correos del Blog y Prensa y Eventos.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onSaveSheetsConfig();
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="sheets-webhook-url"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                >
                  URL del Web App de Google Apps Script (HTTPS)
                </label>
                <input
                  id="sheets-webhook-url"
                  type="url"
                  value={sheetsConfig.webhookUrl}
                  onChange={(e) => {
                    const nextUrl = e.target.value;
                    onChangeSheetsConfig({
                      ...sheetsConfig,
                      webhookUrl: nextUrl,
                      autoSync:
                        !sheetsConfig.webhookUrl && nextUrl.trim()
                          ? true
                          : sheetsConfig.autoSync,
                    });
                  }}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full px-3.5 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <input
                  id="sheets-auto-sync"
                  type="checkbox"
                  checked={sheetsConfig.autoSync}
                  onChange={(e) =>
                    onChangeSheetsConfig({ ...sheetsConfig, autoSync: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                />
                <label
                  htmlFor="sheets-auto-sync"
                  className="text-xs sm:text-sm text-[#1A1A1A] cursor-pointer"
                >
                  Sincronizar automáticamente cada alta, edición o carga masiva en todos los módulos
                </label>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                {canCreateEditSystem && (
                  <button
                    type="submit"
                    disabled={savingSheets}
                    className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
                  >
                    {savingSheets ? 'Guardando...' : 'Guardar conexión'}
                  </button>
                )}
                {canApproveManageSystem && (
                  <>
                    <button
                      type="button"
                      disabled={syncingSheets || !sheetsConfig.webhookUrl}
                      onClick={() => void onSyncAllSheets()}
                      className="px-4 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {syncingSheets
                        ? 'Sincronizando todas las hojas...'
                        : 'Enviar todo a Sheets (15 hojas)'}
                    </button>
                    {onPullAllSheets && (
                      <button
                        type="button"
                        disabled={pullingSheets || !sheetsConfig.webhookUrl}
                        onClick={() => void onPullAllSheets()}
                        className="px-4 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {pullingSheets
                          ? 'Recuperando desde Sheets...'
                          : 'Recuperar desde Google Sheets'}
                      </button>
                    )}
                    {onTestEmailDelivery && (
                      <button
                        type="button"
                        disabled={
                          testingEmail ||
                          (!mailTransport?.configured && !sheetsConfig.webhookUrl)
                        }
                        onClick={() => void onTestEmailDelivery()}
                        className="px-4 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {testingEmail
                          ? 'Enviando prueba...'
                          : 'Probar envío de correo'}
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="p-3.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-xs space-y-1.5">
                <p className="font-semibold text-[#0F2C59]">
                  Motor de envío de correos (Email Marketing)
                </p>
                {mailTransport?.configured ? (
                  <p className="text-[#166534]">
                    Envío directo desde Gmail/SMTP activo ({mailTransport.senderEmail}). Los correos salen directamente sin depender de permisos en Google Apps Script.
                  </p>
                ) : (
                  <p className="text-[#4A5568] leading-relaxed">
                    Actualmente usa <strong>Google Apps Script</strong>. Si aparece error de permisos en <code>MailApp.sendEmail</code>, pegue el script actualizado de la derecha, ejecute la función <strong className="font-mono text-[#0F2C59]">autorizarEnvioCorreos</strong> para aprobar el permiso y publique una <strong>Nueva versión</strong>. Alternativamente, configure las variables <code className="font-mono">GMAIL_USER</code> y <code className="font-mono">GMAIL_APP_PASSWORD</code> en Vercel.
                  </p>
                )}
              </div>

              {sheetsConfig.lastSyncStatus && (
                <p className="text-xs text-[#4A5568] pt-2 border-t border-[#E2E8F0]">
                  Último estado: <span className="font-medium text-[#1A1A1A]">{sheetsConfig.lastSyncStatus}</span>
                </p>
              )}
            </form>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                  Código Google Apps Script (Multi-Hoja)
                </h3>
                <p className="mt-0.5 text-[11px] text-[#4A5568]">
                  Reemplace el código completo, ejecute <strong className="font-mono text-[#0F2C59]">autorizarEnvioCorreos</strong> para aprobar el correo y publique una <strong>Nueva versión</strong> en Implementar → Administrar implementaciones.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
                    setCopiedScript(true);
                    window.setTimeout(() => setCopiedScript(false), 2000);
                  } catch {
                    setCopiedScript(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] rounded hover:border-[#0F2C59] cursor-pointer"
              >
                {copiedScript ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar script</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 text-[11px] leading-relaxed font-mono bg-[#0F172A] text-[#E2E8F0] rounded-md overflow-x-auto max-h-80">
              {APPS_SCRIPT_TEMPLATE}
            </pre>
          </div>

          {/* EXTERNAL GOOGLE SHEETS DATABASES (GACETAS OFICIALES Y FUTURAS HOJAS) */}
          <div className="lg:col-span-12 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                  <Database className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bases de Datos Externas Conectadas (Consulta y Registro en Google Sheets)</span>
                </div>
                <h3 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
                  Google Sheets Adicionales: Gacetas Oficiales, Artículos Científicos y Futuras Colecciones
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-[#4A5568] leading-relaxed">
                  Conecte hojas de cálculo independientes (como <strong>Gacetas Oficiales - Decretos</strong>,{' '}
                  <strong>Gacetas Oficiales - Nacionalización</strong> o <strong>Artículos Científicos</strong> de revistas arbitradas) para que el{' '}
                  <strong>Catálogo Digital público</strong> y los módulos administrativos consulten y guarden registros directamente sin duplicar la plataforma. Para poder registrar artículos o gacetas desde la plataforma y crear la pestaña/columnas automáticamente, pegue el enlace de un Web App de Apps Script (<code>/exec</code>) y pulse <strong>Probar y guardar conexión</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {authToken && connectedExternalKey && (
                  <button
                    type="button"
                    disabled={refreshingExternalCounts}
                    onClick={() => void refreshLiveExternalCounts(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[#0F2C59] ${
                        refreshingExternalCounts ? 'animate-spin' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {refreshingExternalCounts
                        ? 'Consultando Sheets...'
                        : 'Actualizar conteos en vivo'}
                    </span>
                  </button>
                )}

                {canCreateEditSystem && (
                  <>
                    {!(systemConfig.externalGazetteSources ?? []).some(
                      (s) => s.schemaType === 'scientific_articles'
                    ) && (
                      <button
                        type="button"
                        onClick={() => {
                          const currentSources = systemConfig.externalGazetteSources ?? [];
                          const sciSource: ExternalSheetSourceConfig = {
                            id: 'ext-articulos-cientificos',
                            name: 'Artículos Científicos',
                            schemaType: 'scientific_articles',
                            sourceUrl: '',
                            sheetName: 'Artículos Científicos',
                            institution:
                              systemConfig.inventoryInstitutions?.[0] || 'Acervo Histórico',
                            enabledInPublicCatalog: true,
                            description:
                              'Índice hemerográfico de artículos científicos publicados en revistas arbitradas, boletines y anuarios.',
                          };
                          const nextConfig: SystemGeneralConfig = {
                            ...systemConfig,
                            externalGazetteSources: [...currentSources, sciSource],
                          };
                          onChangeSystemConfig(nextConfig);
                          void persistExternalSourcesConfig(
                            nextConfig,
                            'Se agregó la ficha de Artículos Científicos. Ahora pegue su enlace /exec y pulse «Probar y guardar conexión».'
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#FFFBEB] border border-[#F59E0B] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                        <span>Agregar Artículos Científicos</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const currentSources = systemConfig.externalGazetteSources ?? [];
                        const newSource: ExternalSheetSourceConfig = {
                          id: `ext-sheet-${Date.now()}`,
                          name: `Nueva Base Externa ${currentSources.length + 1}`,
                          schemaType: 'generic',
                          sourceUrl: '',
                          sheetName: '',
                          institution:
                            systemConfig.inventoryInstitutions?.[0] || 'Acervo Histórico',
                          enabledInPublicCatalog: true,
                          description: '',
                        };
                        setExternalSaveFeedback(null);
                        onChangeSystemConfig({
                          ...systemConfig,
                          externalGazetteSources: [...currentSources, newSource],
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                      <span>Agregar otro Google Sheet</span>
                    </button>

                    <button
                      type="button"
                      disabled={savingSystem}
                      onClick={() => void persistExternalSourcesConfig(systemConfig)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                      <span>{savingSystem ? 'Guardando...' : 'Guardar fuentes externas'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {externalSaveFeedback && (
              <div
                role={externalSaveFeedback.ok ? 'status' : 'alert'}
                className={`px-4 py-2.5 rounded-md border text-xs flex items-center gap-2 ${
                  externalSaveFeedback.ok
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{externalSaveFeedback.message}</span>
              </div>
            )}

            <div className="space-y-4">
              {(systemConfig.externalGazetteSources ?? []).map((src, index) => {
                const testState = externalTestFeedback[src.id];
                const isTesting = testingExternalId === src.id;
                const updateSourceField = (patch: Partial<ExternalSheetSourceConfig>) => {
                  const list = [...(systemConfig.externalGazetteSources ?? [])];
                  list[index] = { ...src, ...patch };
                  setExternalSaveFeedback(null);
                  onChangeSystemConfig({
                    ...systemConfig,
                    externalGazetteSources: list,
                  });
                };

                const looksLikeScientificButGeneric =
                  src.schemaType === 'generic' &&
                  /art[ií]cul|cient[ií]f|revista|bolet[ií]n|publicaci[oó]n/i.test(
                    `${src.name} ${src.sheetName}`
                  );

                const handleTestSource = async () => {
                  if (!authToken) return;
                  setTestingExternalId(src.id);
                  setExternalSaveFeedback(null);
                  try {
                    const res = await fetch('/api/admin/external-sheets/test', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${authToken}`,
                      },
                      body: JSON.stringify(src),
                    });
                    const data = (await res.json()) as {
                      ok?: boolean;
                      totalRows?: number;
                      headers?: string[];
                      message?: string;
                      error?: string;
                    };
                    setExternalTestFeedback((prev) => ({
                      ...prev,
                      [src.id]: {
                        ok: Boolean(data.ok),
                        message:
                          data.message ||
                          data.error ||
                          'No se pudo verificar la conexión.',
                        headers: data.headers,
                      },
                    }));
                    if (data.ok) {
                      setLiveExternalStats((prev) => ({
                        ...prev,
                        [src.id]: {
                          totalRows: data.totalRows ?? prev[src.id]?.totalRows ?? 0,
                          sheetName: src.sheetName,
                        },
                      }));
                      const updatedPatch: Partial<ExternalSheetSourceConfig> = {
                        lastRowCount: data.totalRows ?? src.lastRowCount,
                        lastStatus: (data.message || '').slice(0, 200),
                        lastTestedAt: new Date().toISOString(),
                      };
                      const list = [...(systemConfig.externalGazetteSources ?? [])];
                      list[index] = { ...src, ...updatedPatch };
                      const nextConfig: SystemGeneralConfig = {
                        ...systemConfig,
                        externalGazetteSources: list,
                      };
                      onChangeSystemConfig(nextConfig);
                      if (canCreateEditSystem) {
                        await persistExternalSourcesConfig(
                          nextConfig,
                          `«${src.name}» verificada y guardada correctamente en la plataforma.`
                        );
                      }
                    }
                  } catch {
                    setExternalTestFeedback((prev) => ({
                      ...prev,
                      [src.id]: {
                        ok: false,
                        message: 'Error de red al probar la conexión con Google Sheets.',
                      },
                    }));
                  } finally {
                    setTestingExternalId(null);
                  }
                };

                return (
                  <div
                    key={src.id}
                    className="p-4 sm:p-5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-[#4A5568]">
                          #{index + 1}
                        </span>
                        <h4 className="font-serif text-base font-semibold text-[#0F2C59]">
                          {src.name}
                        </h4>
                        <span
                          className={`text-[11px] font-medium ${
                            src.sourceUrl.trim() ? 'text-[#166534]' : 'text-[#92400E]'
                          }`}
                        >
                          {src.sourceUrl.trim() ? '· Enlace cargado' : '· Sin enlace todavía'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isTesting || savingSystem || !src.sourceUrl.trim()}
                          onClick={() => void handleTestSource()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <span>
                            {isTesting
                              ? 'Conectando y preparando hoja...'
                              : 'Probar y guardar conexión'}
                          </span>
                        </button>

                        {canCreateEditSystem && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextList = (
                                systemConfig.externalGazetteSources ?? []
                              ).filter((item) => item.id !== src.id);
                              setExternalSaveFeedback(null);
                              onChangeSystemConfig({
                                ...systemConfig,
                                externalGazetteSources: nextList,
                              });
                            }}
                            aria-label={`Eliminar fuente ${src.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#991B1B] bg-white border border-[#E2E8F0] hover:border-[#991B1B] rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Quitar</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {looksLikeScientificButGeneric && canCreateEditSystem && (
                      <div className="px-3.5 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-md flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
                        <span>
                          Esta fuente está en <strong>Tabla Genérica</strong>. Para que aparezca en el módulo <strong>Artículos Científicos</strong>, cambie su estructura a <strong>Artículos Científicos Arbitrados</strong>.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const list = [...(systemConfig.externalGazetteSources ?? [])];
                            list[index] = {
                              ...src,
                              schemaType: 'scientific_articles',
                              sheetName: src.sheetName.trim() || 'Artículos Científicos',
                            };
                            const nextConfig: SystemGeneralConfig = {
                              ...systemConfig,
                              externalGazetteSources: list,
                            };
                            onChangeSystemConfig(nextConfig);
                            void persistExternalSourcesConfig(
                              nextConfig,
                              `«${src.name}» configurada como Artículos Científicos Arbitrados y guardada.`
                            );
                          }}
                          className="px-2.5 py-1 bg-white border border-[#F59E0B] text-[#92400E] font-medium rounded hover:bg-[#FEF3C7] cursor-pointer"
                        >
                          Cambiar a Artículos Científicos y guardar
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                          Nombre de la base en el portal
                        </label>
                        <input
                          type="text"
                          value={src.name}
                          disabled={!canCreateEditSystem}
                          onChange={(e) => updateSourceField({ name: e.target.value })}
                          placeholder="Ej. Gacetas Oficiales - Decretos"
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                        />
                      </div>

                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                          Estructura de columnas
                        </label>
                        <select
                          value={src.schemaType}
                          disabled={!canCreateEditSystem}
                          onChange={(e) =>
                            updateSourceField({
                              schemaType: e.target.value as ExternalSheetSchemaType,
                            })
                          }
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                        >
                          <option value="decrees">
                            Gacetas Oficiales - Decretos (12 col.: FECHA, DIA, MES, AÑO, N° GACETA, DECRETO N°, ENTE, SUMARIO, Transcriptor, Fecha de Transcripción, Imagen)
                          </option>
                          <option value="naturalizations">
                            Gacetas Oficiales - Nacionalización (13 col.: N° Gaceta, Tipo, Año, Fecha, Pág/Col/Lín, Expediente, Persona, Cédula, Imagen)
                          </option>
                          <option value="scientific_articles">
                            Artículos Científicos Arbitrados (24 col.: Publicación, ISSN, Vol/Núm, Título, Autor(es), Resumen, Abstract, Artículo, Bibliografía, Imagen, PDF)
                          </option>
                          <option value="generic">
                            Tabla Genérica (lee automáticamente cualquier columna futura)
                          </option>
                        </select>
                      </div>

                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                          Nombre exacto de la pestaña (hoja)
                        </label>
                        <input
                          type="text"
                          value={src.sheetName}
                          disabled={!canCreateEditSystem}
                          onChange={(e) => updateSourceField({ sheetName: e.target.value })}
                          placeholder="Ej. Artículos Científicos o DATA"
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] font-mono"
                        />
                      </div>

                      <div className="md:col-span-8">
                        <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                          Enlace del Google Sheet (URL del navegador) o Web App de Google Apps Script
                        </label>
                        <input
                          type="url"
                          value={src.sourceUrl}
                          disabled={!canCreateEditSystem}
                          onChange={(e) => updateSourceField({ sourceUrl: e.target.value })}
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (
                              canCreateEditSystem &&
                              /^https:\/\/(docs\.google\.com\/spreadsheets|script\.google\.com|script\.googleusercontent\.com)\//i.test(
                                val
                              )
                            ) {
                              void persistExternalSourcesConfig(
                                systemConfig,
                                `Enlace de «${src.name}» guardado automáticamente.`
                              );
                            }
                          }}
                          placeholder="https://script.google.com/macros/s/.../exec o https://docs.google.com/spreadsheets/d/.../edit"
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                        />
                      </div>

                      <div className="md:col-span-4 flex items-end pb-1.5">
                        <label className="inline-flex items-center gap-2 text-xs text-[#1A1A1A] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={src.enabledInPublicCatalog}
                            disabled={!canCreateEditSystem}
                            onChange={(e) =>
                              updateSourceField({ enabledInPublicCatalog: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                          />
                          <span>Incluir en búsquedas del Catálogo Público</span>
                        </label>
                      </div>
                    </div>

                    {(() => {
                      const liveStat = liveExternalStats[src.id];
                      const liveMessage =
                        liveStat && !liveStat.error
                          ? `Conteo en vivo en Google Sheets: ${liveStat.totalRows.toLocaleString(
                              'es-VE'
                            )} registros reales detectados en «${
                              liveStat.sheetName || src.sheetName || 'hoja activa'
                            }».`
                          : '';
                      if (!testState && !liveMessage && !src.lastStatus) return null;
                      return (
                        <div
                          className={`px-3.5 py-2.5 rounded-md border text-xs space-y-1 ${
                            testState
                              ? testState.ok
                                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                              : liveMessage
                                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                                : 'bg-white border-[#E2E8F0] text-[#4A5568]'
                          }`}
                        >
                          <p className="font-medium">
                            {testState ? testState.message : liveMessage || src.lastStatus}
                          </p>
                          {testState?.headers && testState.headers.length > 0 && (
                            <p className="text-[11px] font-mono opacity-90">
                              Columnas detectadas: {testState.headers.join(' | ')}
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>

            {canCreateEditSystem && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingSystem}
                  onClick={() => void persistExternalSourcesConfig(systemConfig)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                  <span>{savingSystem ? 'Guardando...' : 'Guardar fuentes externas'}</span>
                </button>
              </div>
            )}

            {/* Optional Scalable Apps Script Helper for 60k+ row spreadsheets */}
            <div className="pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setShowExternalScript((v) => !v)}
                className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 cursor-pointer"
              >
                {showExternalScript
                  ? 'Ocultar código Apps Script para bases externas (Gacetas y Artículos Científicos)'
                  : 'Ver código Google Apps Script para conectar bases externas (Gacetas y Artículos Científicos)'}
              </button>

              {showExternalScript && (
                <div className="mt-3 p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#4A5568] max-w-3xl">
                      En un Google Sheet nuevo (o existente), abra <strong>Extensiones → Apps Script</strong>, pegue este código, impleméntelo como <strong>Aplicación web (Acceso: Cualquier persona)</strong> y pegue su URL <code>/exec</code> arriba. Al pulsar <strong>Probar y guardar conexión</strong>, la plataforma creará automáticamente la pestaña y todas sus columnas. Si ya tenía una versión anterior implementada, vaya a <strong>Implementar → Gestionar implementaciones → Editar (lápiz) → Versión: Nueva versión → Implementar</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            EXTERNAL_GAZETTES_APPS_SCRIPT_TEMPLATE
                          );
                          setCopiedExternalScript(true);
                          window.setTimeout(() => setCopiedExternalScript(false), 2000);
                        } catch {
                          setCopiedExternalScript(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] rounded hover:border-[#0F2C59] cursor-pointer"
                    >
                      {copiedExternalScript ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copiar script para Google Sheets</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 text-[11px] leading-relaxed font-mono bg-[#0F172A] text-[#E2E8F0] rounded-md overflow-x-auto max-h-64">
                    {EXTERNAL_GAZETTES_APPS_SCRIPT_TEMPLATE}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: PLANTILLAS DE MENSAJES (EMAIL Y WHATSAPP) */}
      {subTab === 'templates' && effectiveCanViewTemplates && (
        <AdminMessageTemplatesPanel
          templates={messageTemplates}
          canCreateEdit={effectiveCanCreateEditTemplates}
          canDelete={effectiveCanDeleteExportTemplates}
          onCreateTemplate={onCreateTemplate ?? (async () => false)}
          onUpdateTemplate={onUpdateTemplate ?? (async () => false)}
          onDeleteTemplate={onDeleteTemplate ?? (async () => false)}
        />
      )}

      {/* SUB-TAB 5: USUARIOS Y PERMISOS */}
      {subTab === 'users' && canViewUsersSection && (
        <AdminUsersTab
          roles={roles}
          staffAccounts={staffAccounts}
          registeredUsers={registeredUsers}
          institutionOptions={
            systemConfig.inventoryInstitutions &&
            systemConfig.inventoryInstitutions.length > 0
              ? systemConfig.inventoryInstitutions
              : DEFAULT_INSTITUTION_OPTIONS
          }
          currentUser={currentUser}
          canCreateEdit={canCreateEditUsers}
          canApproveManage={canApproveManageUsers}
          canDeleteExport={canDeleteExportUsers}
          savingRoles={savingRoles}
          onChangeRoles={onChangeRoles}
          onSaveRoles={onSaveRoles}
          onCreateStaff={onCreateStaff}
          onUpdateStaff={onUpdateStaff}
          onDeleteStaff={onDeleteStaff}
          onCreateVisitorUser={onCreateVisitorUser}
          onUpdateVisitorUser={onUpdateVisitorUser}
        />
      )}
    </div>
  );
}
