const $ = (id) => document.getElementById(id);

async function refresh() {
  const dir = await getBackupDir();
  if (dir) $("cur").textContent = dir.name;
}

$("pick").onclick = async () => {
  try {
    const dir = await window.showDirectoryPicker({ mode: "readwrite", id: "tab-stash-backup" });
    await setBackupDir(dir);
    const { groups } = await chrome.storage.local.get({ groups: {} });
    const r = await writeBackup(groups);
    $("msg").textContent = r === "folder" ? "已设置,并写入一份备份。" : "已设置,但写入失败。";
    refresh();
  } catch (e) {
    $("msg").textContent = "未选择文件夹:" + e.message;
  }
};

$("file").onchange = async (e) => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    const incoming = data.groups || data;
    const { groups } = await chrome.storage.local.get({ groups: {} });
    for (const [name, items] of Object.entries(incoming)) {
      const list = groups[name] || (groups[name] = []);
      for (const t of items) if (!list.some((x) => x.url === t.url)) list.push(t);
    }
    await chrome.storage.local.set({ groups });
    await writeBackup(groups);
    $("msg").textContent = "恢复完成,共 " + Object.keys(groups).length + " 个分组。";
  } catch (err) {
    $("msg").textContent = "恢复失败:" + err.message;
  }
};

refresh();
