// 备份模块:每次数据变更后把全部分组写成 JSON。
// 优先写入用户在设置页选择的文件夹;未选择/无权限时,回退到「下载/TabStash/」目录(同名覆盖)。
const BACKUP_NAME = "tab-stash-backup.json";

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("tab-stash", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function kvGet(k) {
  const db = await idb();
  return new Promise((res, rej) => {
    const q = db.transaction("kv").objectStore("kv").get(k);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
async function kvSet(k, v) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").put(v, k);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

async function getBackupDir() {
  return kvGet("dir");
}
async function setBackupDir(handle) {
  return kvSet("dir", handle);
}

// 返回 "folder" | "downloads" | "failed"
async function writeBackup(groups) {
  const text = JSON.stringify({ version: 1, savedAt: new Date().toISOString(), groups }, null, 2);
  try {
    const dir = await getBackupDir();
    if (dir) {
      let perm = await dir.queryPermission({ mode: "readwrite" });
      if (perm !== "granted") perm = await dir.requestPermission({ mode: "readwrite" });
      if (perm === "granted") {
        const fh = await dir.getFileHandle(BACKUP_NAME, { create: true });
        const w = await fh.createWritable();
        await w.write(text);
        await w.close();
        return "folder";
      }
    }
  } catch (e) {
    console.warn("文件夹备份失败,回退到下载目录", e);
  }
  try {
    const url = "data:application/json;charset=utf-8," + encodeURIComponent(text);
    await chrome.downloads.download({
      url,
      filename: "TabStash/" + BACKUP_NAME,
      conflictAction: "overwrite",
      saveAs: false,
    });
    return "downloads";
  } catch (e) {
    console.error("备份失败", e);
    return "failed";
  }
}
