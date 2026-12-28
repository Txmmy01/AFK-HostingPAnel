const $ = (s) => document.querySelector(s);
async function api(url, options={}) {
  const response = await fetch(url, { headers: { "Content-Type":"application/json" }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Anfrage fehlgeschlagen.");
  return data;
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }
async function load() {
  const me = await api("/api/me");
  $("#username").textContent = me.user.username;
  $("#avatar").textContent = (me.user.username || "U").slice(0,1).toUpperCase();
  const data = await api("/api/instances");
  $("#instance-count").textContent = String(data.instances.length).padStart(2,"0");
  $("#instances-list").innerHTML = data.instances.length ? data.instances.map(item => `<button class="instance-row" data-id="${escapeHtml(item.id)}"><span class="instance-icon">◈</span><span><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.plan)} · erstellt ${new Date(item.created_at).toLocaleDateString("de-DE")}</small></span><span class="stopped">● STOPPED</span></button>`).join("") : '<div class="empty">Noch keine Instanzen. Erstelle deine erste Instanz.</div>';
  document.querySelectorAll(".instance-row").forEach(row => row.addEventListener("click", () => loadConsole(row.dataset.id)));
}
async function loadConsole(id) {
  const data = await api("/api/console/" + encodeURIComponent(id));
  $("#console-output").innerHTML = data.lines.map(line => `<p><time>${new Date(line.time).toLocaleTimeString("de-DE")}</time> <b>[${escapeHtml(line.level)}]</b> ${escapeHtml(line.text)}</p>`).join("");
}
$("#new-instance").addEventListener("click", async () => {
  const name = prompt("Name deiner neuen Instanz:");
  if (!name) return;
  try { await api("/api/instances", { method:"POST", body:JSON.stringify({name}) }); await load(); }
  catch (error) { alert(error.message); }
});
load().catch(error => { $("#instances-list").textContent = error.message; });
