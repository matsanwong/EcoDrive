/**
 * Drive 進出夾 adapter：正式環境接 DriveApp；測試用記憶體實作。
 */

var PaperMathSchema = PaperMathSchema || (typeof require !== 'undefined' ? require('../core/schema') : null);

var PaperMathDriveAdapter = (typeof PaperMathDriveAdapter !== 'undefined') ? PaperMathDriveAdapter : {};

var IMAGE_MIME_PREFIXES = ['image/'];
var ALLOWED_MIME = {
  'application/pdf': true,
  'image/jpeg': true,
  'image/jpg': true,
  'image/png': true,
  'image/webp': true,
  'image/gif': true
};

PaperMathDriveAdapter.isProcessableMime = function (mimeType) {
  var m = String(mimeType || '').toLowerCase();
  if (ALLOWED_MIME[m]) return true;
  for (var i = 0; i < IMAGE_MIME_PREFIXES.length; i++) {
    if (m.indexOf(IMAGE_MIME_PREFIXES[i]) === 0) return true;
  }
  return false;
};

/**
 * 記憶體 Drive（Node 測試）
 */
PaperMathDriveAdapter.createMemoryDrive = function (initial) {
  initial = initial || {};
  var folders = {};
  var files = {};
  var seq = 1;

  function ensureFolder(id, name, parentId) {
    if (!folders[id]) {
      folders[id] = { id: id, name: name || id, parentId: parentId || null, fileIds: [] };
    }
    return folders[id];
  }

  if (initial.inboxId) ensureFolder(initial.inboxId, PaperMathSchema.DRIVE_FOLDER_LABELS.INBOX, initial.rootId);
  if (initial.outboxId) ensureFolder(initial.outboxId, PaperMathSchema.DRIVE_FOLDER_LABELS.OUTBOX, initial.rootId);
  (initial.files || []).forEach(function (f) {
    var id = f.id || ('file-' + (seq++));
    files[id] = {
      id: id,
      name: f.name,
      mimeType: f.mimeType || 'image/jpeg',
      parentId: f.parentId,
      base64: f.base64 || '',
      url: f.url || ('https://drive.google.com/file/d/' + id + '/view')
    };
    var folder = ensureFolder(f.parentId, f.parentId);
    if (folder.fileIds.indexOf(id) < 0) folder.fileIds.push(id);
  });

  return {
    folders: folders,
    files: files,
    listFiles: function (folderId) {
      var folder = folders[folderId];
      if (!folder) return [];
      return folder.fileIds.map(function (id) {
        return Object.assign({}, files[id]);
      }).filter(Boolean);
    },
    getFileBytesBase64: function (fileId) {
      return files[fileId] ? files[fileId].base64 : null;
    },
    moveFile: function (fileId, fromFolderId, toFolderId) {
      var f = files[fileId];
      if (!f) throw new Error('找不到檔案 ' + fileId);
      var from = folders[fromFolderId];
      var to = ensureFolder(toFolderId, toFolderId);
      if (from) from.fileIds = from.fileIds.filter(function (id) { return id !== fileId; });
      if (to.fileIds.indexOf(fileId) < 0) to.fileIds.push(fileId);
      f.parentId = toFolderId;
      return { ok: true, fileId: fileId, parentId: toFolderId };
    },
    addFile: function (folderId, meta) {
      var id = meta.id || ('file-' + (seq++));
      files[id] = {
        id: id,
        name: meta.name,
        mimeType: meta.mimeType || 'image/jpeg',
        parentId: folderId,
        base64: meta.base64 || '',
        url: meta.url || ('https://drive.google.com/file/d/' + id + '/view')
      };
      var folder = ensureFolder(folderId, folderId);
      folder.fileIds.push(id);
      return files[id];
    }
  };
};

PaperMathDriveAdapter.designNotes = {
  inbox: '教師將掃描／影相（PDF／圖片）放入「待批改」',
  outbox: '處理成功後移至「已批改」',
  appsScript: 'DriveApp.getFolderById + getFiles；moveTo；getBlob().getBytes 再 Utilities.base64Encode',
  privacy: '讀取後若呼叫 Gemini，圖像內容會送校外'
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathDriveAdapter;
}
