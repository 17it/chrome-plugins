const $ = (id) => document.getElementById(id);
let tabs = [];
let originWin = null;
const getOrigin = async () => (originWin = (await chrome.storage.local.get({ originWin: null })).originWin);
const createTab = async (props) => {
  try { return await chrome.tabs.create({ ...props, windowId: originWin ?? undefined }); }
  catch (e) { return chrome.tabs.create(props); }
};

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
  if (v === "groups") renderGroups(); else loadTabs();
}

async function loadTabs() {
  await getOrigin();
  const all = document.querySelector("input[name=scope]:checked").value === "all" || originWin == null;
  const query = all ? {} : { windowId: originWin };
  tabs = (await chrome.tabs.query(query)).filter((t) => isRealUrl(t.url));
  renderTabs();
  const groups = await getGroups();
  $("groupNames").innerHTML = Object.keys(groups).map((n) => `<option value="${esc(n)}">`).join("");
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const selected = new Set();

function ago(ts) {
  if (!ts) return "";
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return m + "分钟前";
  if (m < 1440) return Math.floor(m / 60) + "小时前";
  return Math.floor(m / 1440) + "天前";
}

function renderTabs() {
  const q = $("filter").value.toLowerCase();
  const sort = $("sortBy").value;
  const list = tabs.filter((t) => (t.title + t.url).toLowerCase().includes(q));
  if (sort === "oldest") list.sort((a, b) => (a.lastAccessed || 0) - (b.lastAccessed || 0));
  else if (sort === "newest") list.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  else if (sort === "active") list.sort((a, b) => (a.discarded ? 1 : 0) - (b.discarded ? 1 : 0) || (a.lastAccessed || 0) - (b.lastAccessed || 0));
  $("tabList").innerHTML = list
    .map((t) => `<label class="tab"><input type="checkbox" data-id="${t.id}" ${selected.has(t.id) ? "checked" : ""}>
      <div class="title"><img src="${t.favIconUrl ? esc(t.favIconUrl) : ""}"><span title="${esc(t.url)}">${esc(t.title || t.url)}</span></div>
      <div class="state">${t.discarded ? "已休眠" : t.audible ? "🔊 播放中" : "活动"}</div>
      <div class="ago">${ago(t.lastAccessed)}</div>
      <div class="act">${t.discarded ? "" : `<button class="btn sm" data-sleep="${t.id}" title="休眠以释放内存">休眠</button>`}</div></label>`)
    .join("") || '<div class="empty">没有可收纳的标签页</div>';
}

$("tabList").addEventListener("click", async (e) => {
  const id = e.target.dataset && e.target.dataset.sleep;
  if (!id) return;
  e.preventDefault();
  try {
    await chrome.tabs.discard(+id);
  } catch (err) {
    $("msg").textContent = "休眠失败:" + err.message;
  }
  const t = await chrome.tabs.get(+id);
  const i = tabs.findIndex((x) => x.id === +id);
  if (i >= 0) tabs[i] = t;
  renderTabs();
});
$("tabList").addEventListener("change", (e) => {
  const id = +e.target.dataset.id;
  if (e.target.checked) selected.add(id); else selected.delete(id);
});

async function save() {
  const name = $("groupName").value.trim();
  const ids = [...selected].filter((id) => tabs.some((t) => t.id === id));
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
  selected.clear();
  $("msg").textContent = `已收纳 ${chosen.length} 个标签页到「${name}」(新增 ${added})`;
  loadTabs();
}

async function renderGroups() {
  const groups = await getGroups();
  const names = Object.keys(groups);
  if (!names.length) return ($("groups").innerHTML = '<div class="empty">还没有分组</div>');
  $("groups").innerHTML = names
    .map((n) => `<div class="group" data-g="${esc(n)}">
      <div class="ghead"><h3>${esc(n)} <small>(${groups[n].length})</small></h3>
        <button class="btn sm" data-act="openAll">全部打开</button>
        <button class="btn sm" data-act="openNew">新窗口打开</button>
        <button class="btn sm danger" data-act="delGroup">删除</button></div>
      <div class="items">${groups[n].map((t, i) => `<div class="tab" data-i="${i}">
        <div class="title"><img src="${t.favIconUrl ? esc(t.favIconUrl) : ""}"><span title="${esc(t.url)}" data-act="openOne">${esc(t.title)}</span></div>
        <div class="act"><button class="btn sm danger" data-act="delItem">删除</button></div></div>`).join("")}</div>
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
    for (const url of urls) await createTab({ url, active: false });
  } else if (act === "openNew") {
    await chrome.windows.create({ url: urls });
  } else if (act === "openOne") {
    createTab({ url: groups[g][+e.target.closest(".tab").dataset.i].url });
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

document.querySelectorAll("input[name=view]").forEach((r) => (r.onchange = () => showView(r.value)));
$("refresh").onclick = loadTabs;
chrome.storage.onChanged.addListener((c) => { if (c.originWin) loadTabs(); });
let rt;
const live = () => { clearTimeout(rt); rt = setTimeout(() => { if (!$("saveView").hidden) loadTabs(); }, 600); };
["onCreated", "onRemoved", "onUpdated"].forEach((ev) => chrome.tabs[ev].addListener(live));
$("saveBtn").onclick = save;
$("filter").oninput = renderTabs;
$("sortBy").onchange = renderTabs;
$("selAll").onclick = () => document.querySelectorAll("#tabList input").forEach((c) => { c.checked = true; selected.add(+c.dataset.id); });
$("selNone").onclick = () => document.querySelectorAll("#tabList input").forEach((c) => { c.checked = false; selected.delete(+c.dataset.id); });
document.querySelectorAll("input[name=scope]").forEach((r) => (r.onchange = loadTabs));
loadTabs();

// 图标加载失败时隐藏(不能用内联 onerror,会违反 CSP)
document.addEventListener("error", (e) => {
  if (e.target.tagName === "IMG") e.target.style.visibility = "hidden";
}, true);
$("settings").onclick = () => chrome.runtime.openOptionsPage();
