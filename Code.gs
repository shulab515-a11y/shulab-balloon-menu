/**
 * SHULab Balloon Menu - Google Apps Script backend
 * Setup: create a spreadsheet, paste its ID into SPREADSHEET_ID,
 * set ADMIN_PASSWORD, then deploy as Web app (execute as Me).
 */
const SPREADSHEET_ID = 'PASTE_SPREADSHEET_ID_HERE';
const ADMIN_PASSWORD = 'CHANGE_THIS_TO_A_LONG_RANDOM_PASSWORD';
const SHEETS = {
  menu: 'メニュー管理', colors: '色管理', logs: '選択履歴', settings: '設定'
};

function doGet(e) {
  const p = (e && e.parameter) || {};
  const action = p.action || 'health';
  let result;
  try {
    if (action === 'health') result = {ok:true, app:'SHULab Balloon Menu', version:1};
    else if (action === 'config') result = getPublicConfig_();
    else if (action === 'adminLogin') {
      if (constantTimeEqual_(String(p.password || ''), ADMIN_PASSWORD)) {
        const token = Utilities.getUuid() + Utilities.getUuid();
        CacheService.getScriptCache().put('admin:'+token, '1', 21600);
        result = {ok:true, token:token};
      } else result = {ok:false, error:'パスワードが違います'};
    } else if (action === 'adminData') {
      if (!isAdmin_(p.token)) throw new Error('認証が必要です');
      result = getAdminData_();
    } else if (action === 'export') {
      if (!isAdmin_(p.token)) throw new Error('認証が必要です');
      result = {ok:true, logs: readObjects_(sheet_(SHEETS.logs))};
    } else {
      throw new Error('不明な操作です');
    }
  } catch (err) {
    result = {ok:false, error:String(err.message || err)};
  }
  return output_(result, p.callback);
}

function doPost(e) {
  let result;
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || '{}');
    const action = body.action;
    if (action === 'recordSelection') {
      result = recordSelection_(body);
    } else if (action === 'adminSave') {
      if (!isAdmin_(body.token)) throw new Error('認証が必要です');
      result = saveAdminData_(body.data || {});
    } else if (action === 'adminDeleteLog') {
      if (!isAdmin_(body.token)) throw new Error('認証が必要です');
      result = clearLogs_();
    } else {
      throw new Error('不明な操作です');
    }
  } catch (err) {
    result = {ok:false, error:String(err.message || err)};
  }
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function setupSheets() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  ensureSheet_(ss, SHEETS.menu, ['id','name_ja','name_en','description_ja','description_en','image_url','sort','active']);
  ensureSheet_(ss, SHEETS.colors, ['id','name_ja','name_en','hex','sort','active']);
  ensureSheet_(ss, SHEETS.logs, ['selection_id','timestamp','menu_id','menu_ja','menu_en','color_id','color_ja','color_en','device_id','staff_id']);
  ensureSheet_(ss, SHEETS.settings, ['key','value']);
  const menu = ss.getSheetByName(SHEETS.menu);
  if (menu.getLastRow() < 2) {
    const rows = [
      ['dog','犬','Dog','','','',1,true],
      ['poodle','プードル','Poodle','','','',2,true],
      ['lion','ライオン','Lion','','','',3,true],
      ['bear','クマ','Bear','','','',4,true],
      ['rabbit','うさぎ','Rabbit','','','',5,true],
      ['flower','お花','Flower','','','',6,true],
      ['sword','剣','Sword','','','',7,true],
      ['heart','ハート','Heart','','','',8,true],
      ['crown','王冠','Crown','','','',9,true],
      ['star','星','Star','','','',10,true]
    ];
    menu.getRange(2,1,rows.length,rows[0].length).setValues(rows);
  }
  const colors = ss.getSheetByName(SHEETS.colors);
  if (colors.getLastRow() < 2) {
    const rows = [
      ['red','赤','Red','#E53935',1,true],['blue','青','Blue','#2585DC',2,true],
      ['yellow','黄色','Yellow','#F5CE32',3,true],['green','緑','Green','#36A852',4,true],
      ['pink','ピンク','Pink','#ED86B9',5,true],['purple','紫','Purple','#8855C7',6,true],
      ['white','白','White','#FFFFFF',7,true],['orange','オレンジ','Orange','#F28C28',8,true]
    ];
    colors.getRange(2,1,rows.length,rows[0].length).setValues(rows);
  }
  return '初期設定完了';
}

function getPublicConfig_() {
  return {
    ok:true, version:1, updatedAt:new Date().toISOString(),
    menus: readObjects_(sheet_(SHEETS.menu)).filter(x => truthy_(x.active)).sort((a,b)=>Number(a.sort)-Number(b.sort)),
    colors: readObjects_(sheet_(SHEETS.colors)).filter(x => truthy_(x.active)).sort((a,b)=>Number(a.sort)-Number(b.sort))
  };
}

function getAdminData_() {
  return {ok:true, menus:readObjects_(sheet_(SHEETS.menu)), colors:readObjects_(sheet_(SHEETS.colors)), logs:readObjects_(sheet_(SHEETS.logs))};
}

function recordSelection_(b) {
  if (!b.selection_id || !b.menu_id || !b.color_id) throw new Error('選択データが不足しています');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_(SHEETS.logs);
    const ids = sh.getLastRow() > 1 ? sh.getRange(2,1,sh.getLastRow()-1,1).getValues().flat() : [];
    if (ids.indexOf(b.selection_id) !== -1) return {ok:true, duplicate:true};
    sh.appendRow([b.selection_id,b.timestamp || new Date().toISOString(),b.menu_id,b.menu_ja || '',b.menu_en || '',b.color_id,b.color_ja || '',b.color_en || '',b.device_id || '',b.staff_id || '']);
    return {ok:true};
  } finally { lock.releaseLock(); }
}

function saveAdminData_(data) {
  writeObjects_(sheet_(SHEETS.menu), ['id','name_ja','name_en','description_ja','description_en','image_url','sort','active'], data.menus || []);
  writeObjects_(sheet_(SHEETS.colors), ['id','name_ja','name_en','hex','sort','active'], data.colors || []);
  return {ok:true, message:'保存しました'};
}

function clearLogs_() {
  const sh = sheet_(SHEETS.logs);
  if (sh.getLastRow() > 1) sh.getRange(2,1,sh.getLastRow()-1,sh.getLastColumn()).clearContent();
  return {ok:true};
}

function sheet_(name) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error('シートがありません。先に setupSheets を実行してください: '+name);
  return sh;
}
function ensureSheet_(ss,name,headers) {
  let sh=ss.getSheetByName(name); if(!sh) sh=ss.insertSheet(name);
  if(sh.getLastRow()===0) sh.appendRow(headers);
  else sh.getRange(1,1,1,headers.length).setValues([headers]);
}
function readObjects_(sh) {
  const values=sh.getDataRange().getValues(); if(values.length<2) return [];
  const headers=values.shift();
  return values.filter(r=>r.some(v=>v!=='' && v!==null)).map(r=>{
    const o={}; headers.forEach((h,i)=>o[h]=r[i]); return o;
  });
}
function writeObjects_(sh,headers,rows) {
  sh.clearContents(); sh.getRange(1,1,1,headers.length).setValues([headers]);
  if(rows.length) {
    const values=rows.map(o=>headers.map(h=>o[h]===undefined?'':o[h]));
    sh.getRange(2,1,values.length,headers.length).setValues(values);
  }
}
function truthy_(v) { return v===true || String(v).toLowerCase()==='true' || String(v)==='1'; }
function output_(obj,callback) {
  const json=JSON.stringify(obj);
  if(callback && /^[A-Za-z_$][\w.$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback+'('+json+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
function isAdmin_(token) {
  const cache=CacheService.getScriptCache();
  return !!token && cache.get('admin:'+token)==='1';
}
function constantTimeEqual_(a,b) {
  if(!b || b==='CHANGE_THIS_TO_A_LONG_RANDOM_PASSWORD') return false;
  if(a.length!==b.length) return false;
  let diff=0; for(let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
