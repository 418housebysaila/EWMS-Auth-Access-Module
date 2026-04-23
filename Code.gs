/**
 * ============================================================
 * EWMS - Auth & Access Management Module (Server-side)
 * Secure Login, Session Management, and Role-based Access
 * ============================================================
 */

// 1. CONFIGURATION
const SPREADSHEET_ID = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
const SHEET_AUTH = 'authorities';
const SHEET_LOGS = 'Logs';

/**
 * verifyLogin(username, pin)
 * Main entry point for login requests.
 */
function verifyLogin(username, pin) {
  var userLower = String(username).toLowerCase().trim();
  var cache = CacheService.getScriptCache();
  var failKey = 'LOGIN_FAIL_' + userLower;
  var failCount = parseInt(cache.get(failKey) || 0);
  
  // 🛡️ Brute-force Protection (15 min lockout)
  if (failCount >= 5) {
    return { success: false, error: '⚠️ ระงับการเข้าใช้ชั่วคราวเนื่องจากรหัสผิดพลาดหลายครั้ง กรุณาลองใหม่ใน 15 นาที' };
  }

  try {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var authSheet = ss.getSheetByName(SHEET_AUTH);
    
    if (!authSheet || authSheet.getLastRow() < 2) {
      return { success: false, error: '⚠️ ยังไม่ได้ตั้งค่าระบบเจ้าหน้าที่ กรุณาติดต่อแอดมินหรือรัน setupInitialAdmin' };
    }
    
    var data = authSheet.getRange(2, 1, authSheet.getLastRow() - 1, 5).getValues(); 
    var inputHash = hashPin_(pin);

    for (var i = 0; i < data.length; i++) {
      var dbUser = String(data[i][0]).toLowerCase().trim();
      var dbHash = String(data[i][2]).trim();
      var dbRole = (data[i][4] || '').toString().toUpperCase() || (dbUser === 'saila_admin' ? 'ADMIN' : 'STAFF');

      if (dbUser === userLower && dbHash === inputHash) {
        var actorName = data[i][1];
        var token = setSession_(dbUser, dbRole);
        
        cache.remove(failKey); // Reset fail counter
        writeLog_('เข้าสู่ระบบ', `ผู้ใช้งาน ${dbUser} (${actorName}) เข้าสู่ระบบ [Role: ${dbRole}]`, dbUser);
        
        return { 
          success: true, 
          name: actorName, 
          token: token, 
          isAdmin: (dbRole === 'ADMIN'),
          role: dbRole
        };
      }
    }
    
    failCount++;
    cache.put(failKey, String(failCount), 900);
    writeLog_('เข้าสู่ระบบ (ล้มเหลว)', `พยายามเข้าสู่ระบบด้วยชื่อ ${userLower} แต่รหัสผิด (ครั้งที่ ${failCount})`, userLower);
    return { success: false, error: 'ชื่อหรือรหัสผ่านไม่ถูกต้อง' + (failCount >= 3 ? ' (ครั้งที่ ' + failCount + '/5)' : '') };
    
  } catch (e) {
    return { success: false, error: 'ระบบขัดข้อง: ' + e.toString() };
  }
}

// 2. SESSION MANAGEMENT
function setSession_(username, role) {
  var token = Utilities.getUuid();
  var cache = CacheService.getScriptCache();
  var sessionData = JSON.stringify({ u: username, r: role || 'STAFF', t: new Date().getTime() });
  cache.put(token, sessionData, 21600); // 6 hours
  return token;
}

function validateSession_(token) {
  if (!token) return null;
  var cache = CacheService.getScriptCache();
  var data = cache.get(token);
  if (!data) return null;
  try { return JSON.parse(data); } catch (e) { return null; }
}

function clearSession(token) {
  if (token) CacheService.getScriptCache().remove(token);
}

function checkAuth_(token) { return !!validateSession_(token); }

function isAdmin_(token) {
  var session = validateSession_(token);
  if (!session) return false;
  return session.r === 'ADMIN' || session.u === 'Saila_admin';
}

// 3. STAFF MANAGEMENT (ADMIN ONLY)
function getStaffList(token) {
  if (!isAdmin_(token)) throw new Error('Unauthorized');
  var requester = validateSession_(token);
  
  var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_AUTH);
  if (!sheet) return [];
  
  var data = sheet.getDataRange().getValues();
  var staff = [];
  for (var i = 1; i < data.length; i++) {
    var username = String(data[i][0]);
    // 🛡️ GHOST LOGIC: Only 'Saila_admin' can see 'Saila_admin'
    if (username === 'Saila_admin' && requester.u !== 'Saila_admin') continue;

    staff.push({
      username: username,
      name: data[i][1],
      email: data[i][3] || '',
      role: data[i][4] || 'STAFF'
    });
  }
  return staff;
}

function saveStaff(token, staffData) {
  if (!isAdmin_(token)) throw new Error('Unauthorized');
  var actor = validateSession_(token).u;
  
  // 🛡️ SECURITY GUARD: Don't allow non-Saila_admin to edit Saila_admin
  if (staffData.username === 'Saila_admin' && actor !== 'Saila_admin') {
    throw new Error('ไม่อนุญาตให้แก้ไขข้อมูลบัญชีระบบหลัก');
  }

  return registerStaff_(staffData.username, staffData.pin, staffData.name, staffData.email, staffData.role);
}

function removeStaff(token, username) {
  if (!isAdmin_(token)) throw new Error('Unauthorized');
  if (username === 'Saila_admin') throw new Error('ไม่สามารถลบผู้ดูแลระบบหลักได้');
  
  var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_AUTH);
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).toLowerCase().trim() === String(username).toLowerCase().trim()) {
      sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  return { success: false, error: 'User not found' };
}

// 4. UTILS
function hashPin_(pin) {
  if (!pin) return "";
  var signature = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(pin));
  var hash = "";
  for (var i = 0; i < signature.length; i++) {
    var byte = signature[i];
    if (byte < 0) byte += 256;
    var byteStr = byte.toString(16).padStart(2, '0');
    hash += byteStr;
  }
  return hash;
}

function registerStaff_(username, pin, name, email, role) {
  var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_AUTH);
  var data = sheet.getDataRange().getValues();
  var userLower = String(username).toLowerCase().trim();
  var hashedPin = hashPin_(pin);
  var foundIndex = -1;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).toLowerCase().trim() === userLower) {
      foundIndex = i + 1;
      break;
    }
  }

  if (foundIndex > 0) {
    var finalHash = hashedPin || String(data[foundIndex - 1][2]).trim();
    sheet.getRange(foundIndex, 1, 1, 5).setValues([[userLower, name, finalHash, email || '', role]]);
    return "อัปเดตข้อมูล " + username + " สำเร็จ";
  } else {
    if (!hashedPin) throw new Error('PIN Required');
    sheet.appendRow([userLower, name, hashedPin, email || '', role]);
    return "เพิ่มผู้ใช้ " + username + " สำเร็จ";
  }
}

function writeLog_(action, details, actor) {
  try {
    var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_LOGS);
    var timestamp = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");
    sheet.appendRow([timestamp, actor, action, details]);
  } catch (e) {}
}

/**
 * Run this once in Script Editor to setup your first Admin
 */
function setupInitialAdmin() {
  var user = 'admin'; // Change this
  var pin  = '123456'; // Change this
  var name = 'System Administrator';
  registerStaff_(user, pin, name, '', 'ADMIN');
  Logger.log('Admin created. Please change PIN after login.');
}
