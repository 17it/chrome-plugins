const $ = (id) => document.getElementById(id);
let tabs = [];

const getGroups = async () => (await chrome.storage.local.get({ groups: {} })).groups;
const setGroups = async (groups) => {
  await chrome.storage.local.set({ groups });
  const r = await writeBackup(groups);
  const el = document.getElementById("msg");
  if (el && r === "failed") el.textContent = "⚠ 备份文件写入失败";
};
const isRealUrl = (u) => u && /^(https?|file|ftp):/.test(u);

function showView(v) {
  $("saveView").hidden = v !== "save";
  $("groupsView").hidden = v !== "groups";
  $("tabSave").classList.toggle("active", v === "save");
  $("tabGroups").classList.toggle("active", v === "groups");
  if (v === "groups") renderGroups(); else loadTabs();
}

async function loadTabs() {
  const query = document.querySelector("input[name=scope]:checked").value === "all" ? {} : { currentWindow: true };
  tabs = (await chrome.tabs.query(query)).filter((t) => isRealUrl(t.url));
  renderTabs();
  const groups = await getGroups();
  $("groupNames").innerHTML = Object.keys(groups).map((n) => `<option value="${esc(n)}">`).join("");
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function renderTabs() {
  const q = $("filter").value.toLowerCase();
  $("tabList").innerHTML = tabs
    .filter((t) => (t.title + t.url).toLowerCase().includes(q))
    .map((t) => `<label class="tab"><input type="checkbox" data-id="${t.id}">
      <img src="${t.favIconUrl ? esc(t.favIconUrl) : ""}">
      <span title="${esc(t.url)}">${esc(t.title || t.url)}</span></label>`)
    .join("") || '<div class="empty">没有可收纳的标签页</div>';
}

async function save() {
  const name = $("groupName").value.trim();
  const ids = [...document.querySelectorAll("#tabList input:checked")].map((c) => +c.dataset.id);
  if (!name) return ($("msg").textContent = "请输入分组名");
  if (!ids.length) return ($("msg").textContent = "请先选择标签页");
  const groups = await getGroups();
  const list = groups[name] || (groups[name] = []);
  const chosen = tabs.filter((t) => ids.includes(t.id));
  let added = 0;
  for (const t of chosen) {
    if (!list.some((x) => x.url === t.url)) {
      list.push({ title: t.title || t.url, url: t.url, favIconUrl: t.favIconUrl || "" });
      added++;
    }
  }
  await setGroups(groups);
  if ($("closeAfter").checked) await chrome.tabs.remove(ids);
  $("msg").textContent = `已收纳 ${chosen.length} 个标签页到「${name}」(新增 ${added})`;
  loadTabs();
}

async function renderGroups() {
  const groups = await getGroups();
  const names = Object.keys(groups);
  if (!names.length) return ($("groups").innerHTML = '<div class="empty">还没有分组</div>');
  $("groups").innerHTML = names
    .map((n) => `<div class="group" data-g="${esc(n)}">
      <div class="row"><h3>${esc(n)} <small>(${groups[n].length})</small></h3>
        <button class="sm" data-act="openAll">全部打开</button>
        <button class="sm" data-act="openNew">新窗口打开</button>
        <button class="sm danger" data-act="delGroup">删除</button></div>
      <div class="items">${groups[n].map((t, i) => `<div class="tab" data-i="${i}">
        <img src="${t.favIconUrl ? esc(t.favIconUrl) : ""}">
        <span title="${esc(t.url)}" data-act="openOne" style="cursor:pointer">${esc(t.title)}</span>
        <button class="sm danger" data-act="delItem">×</button></div>`).join("")}</div>
    </div>`)
    .join("");
}

$("groups").addEventListener("click", async (e) => {
  const act = e.target.dataset.act;
  if (!act) return;
  const g = e.target.closest(".group").dataset.g;
  const groups = await getGroups();
  const urls = groups[g].map((t) => t.url);
  if (act === "openAll") {
    for (const url of urls) await chrome.tabs.create({ url, active: false });
  } else if (act === "openNew") {
    await chrome.windows.create({ url: urls });
  } else if (act === "openOne") {
    chrome.tabs.create({ url: groups[g][+e.target.closest(".tab").dataset.i].url });
  } else if (act === "delItem") {
    groups[g].splice(+e.target.closest(".tab").dataset.i, 1);
    if (!groups[g].length) delete groups[g];
    await setGroups(groups); renderGroups();
  } else if (act === "delGroup") {
    if (!confirm(`删除分组「${g}」?`)) return;
    delete groups[g];
    await setGroups(groups); renderGroups();
  }
});

$("tabSave").onclick = () => showView("save");
$("tabGroups").onclick = () => showView("groups");
$("saveBtn").onclick = save;
$("filter").oninput = renderTabs;
$("selAll").onclick = () => document.querySelectorAll("#tabList input").forEach((c) => (c.checked = true));
$("selNone").onclick = () => document.querySelectorAll("#tabList input").forEach((c) => (c.checked = false));
document.querySelectorAll("input[name=scope]").forEach((r) => (r.onchange = loadTabs));
loadTabs();

// 图标加载失败时隐藏(不能用内联 onerror,会违反 CSP)
document.addEventListener("error", (e) => {
  if (e.target.tagName === "IMG") e.target.style.visibility = "hidden";
}, true);
$("settings").onclick = () => chrome.runtime.openOptionsPage();
