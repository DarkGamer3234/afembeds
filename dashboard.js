const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");

const PAGE = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Altarfall Embeds • Dashboard</title>
<style>
:root{color-scheme:dark;--bg:#101114;--panel:#191b20;--line:#2b2e35;--orange:#ff8c00;--muted:#a5a8b0}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:#f5f5f5;font:15px system-ui, sans-serif}header{padding:20px 5vw;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center}h1{font-size:20px;margin:0}main{max-width:1100px;margin:32px auto;padding:0 20px}.panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:22px;margin:16px 0}h2{font-size:17px;margin:0 0 16px}label{display:block;color:var(--muted);margin:12px 0 6px}input,textarea,select{width:100%;background:#101114;color:white;border:1px solid #393d46;border-radius:8px;padding:11px;font:inherit}textarea{min-height:210px;font-family:ui-monospace,monospace}button{background:var(--orange);border:0;color:#171717;font-weight:700;padding:11px 16px;border-radius:8px;cursor:pointer;margin-top:14px}button.secondary{background:#30343c;color:white}small,.muted{color:var(--muted)}#app{display:none}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.status{color:#8de0a2}#notice{margin-top:12px;white-space:pre-wrap}@media(max-width:700px){.grid{grid-template-columns:1fr}}
</style></head><body><header><h1>🧡 Altarfall Embeds</h1><button class="secondary" id="logout" onclick="logout()" style="display:none">Log out</button></header>
<main><section class="panel" id="login"><h2>Owner login</h2><p class="muted">Sign in to manage the Altarfall Discord bot.</p><label>Username</label><input id="username" autocomplete="username"><label>Password</label><input id="password" type="password" autocomplete="current-password"><button onclick="login()">Sign in</button><div id="loginNotice"></div></section>
<section id="app"><div class="panel"><h2>Bot status</h2><div id="status" class="status">Checking…</div></div>
<div class="grid"><section class="panel"><h2>Send an embed</h2><label>Server</label><select id="guild"></select><label>Channel</label><select id="channel"></select><label>Title</label><input id="title" maxlength="256" placeholder="Announcement title"><label>Description</label><textarea id="description" style="min-height:120px" placeholder="Message text"></textarea><label>Colour (hex)</label><input id="color" value="#ff8c00"><button onclick="sendEmbed()">Send embed</button></section>
<section class="panel"><h2>Send custom JSON</h2><p class="muted">Paste a Discord message JSON object. Supports embeds and Components V2.</p><label>JSON</label><textarea id="json" spellcheck="false" placeholder='{"embeds":[{"title":"Hello","description":"From the dashboard","color":16746496}]}'></textarea><button onclick="sendJson()">Send JSON</button><p class="muted">Maximum JSON size: 100 KB. Invalid or unsupported payloads are rejected.</p></section></div><section class="panel"><h2>Server management</h2>
<div class="grid">
<div><h2>Direct messages</h2><label>Target</label><select id="dmType"><option value="user">Specific user</option><option value="role">Role members</option><option value="everyone">Everyone (non-bots)</option></select><label>User / role ID</label><input id="dmTarget"><label>Message</label><textarea id="dmMessage" style="min-height:100px"></textarea><button onclick="sendDm()">Preview & send</button></div>
<div><h2>Announcement / poll</h2><label>Title or question</label><input id="postTitle"><label>Message or comma-separated poll choices</label><textarea id="postBody" style="min-height:100px"></textarea><select id="postType"><option value="announcement">Announcement</option><option value="poll">Poll</option></select><button onclick="postContent()">Publish</button></div>
<div><h2>Moderation</h2><label>Member ID</label><input id="modUser"><select id="modAction"><option value="timeout">Timeout</option><option value="kick">Kick</option><option value="ban">Ban</option><option value="warn">Warn</option></select><label>Timeout duration (e.g. 10m)</label><input id="modDuration"><label>Reason</label><input id="modReason"><button onclick="moderate()">Run action</button></div>
<div><h2>Giveaway</h2><label>Prize</label><input id="givePrize"><label>Duration</label><input id="giveDuration" value="1d"><label>Winners</label><input id="giveWinners" type="number" min="1" max="20" value="1"><button onclick="createGiveaway()">Create giveaway</button></div>
<div><h2>Panels & settings</h2><label>Partnership channel ID</label><input id="partnerChannel"><label>Ticket panel channel ID</label><input id="ticketChannel"><label>Review channel ID</label><input id="reviewChannel"><label>Staff role ID</label><input id="staffRole"><label>Ticket ping user ID</label><input id="pingUser"><button onclick="saveSettings()">Save settings</button><button class="secondary" onclick="postPanel('partner')">Post partnership panel</button><button class="secondary" onclick="postPanel('ticket')">Post ticket panel</button></div>
<div><h2>Tickets & partnerships</h2><button onclick="loadTickets()">Refresh open tickets</button><div id="tickets"></div><button onclick="loadPartners()">Refresh applications</button><div id="partners"></div></div>
</div></section><div class="panel"><h2>Result</h2><div id="notice" class="muted">Ready.</div></div></section></main>
<script>
const $=id=>document.getElementById(id);
async function api(url,opts={}){const r=await fetch(url,{...opts,headers:{'Content-Type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>({error:'Invalid server response'}));if(!r.ok)throw Error(d.error||'Request failed');return d}
function note(s){$('notice').textContent=s}
async function login(){try{await api('/api/login',{method:'POST',body:JSON.stringify({username:$('username').value,password:$('password').value})});await showApp()}catch(e){$('loginNotice').textContent=e.message}}
async function logout(){await api('/api/logout',{method:'POST',body:'{}'}).catch(()=>{});$('app').style.display='none';$('login').style.display='block';$('logout').style.display='none'}
async function showApp(){ $('login').style.display='none';$('app').style.display='block';$('logout').style.display='block';const s=await api('/api/status');$('status').textContent=s.user+' • '+s.guildCount+' server(s)';const g=await api('/api/guilds');$('guild').innerHTML=g.guilds.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');await loadChannels()}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function loadChannels(){const g=$('guild').value;if(!g)return;const d=await api('/api/guilds/'+g+'/channels');$('channel').innerHTML=d.channels.map(x=>'<option value="'+x.id+'">#'+esc(x.name)+'</option>').join('')}
$('guild').addEventListener('change',()=>loadChannels().catch(e=>note(e.message)));
async function sendEmbed(){try{const hex=$('color').value.replace('#','');if(!/^[0-9a-fA-F]{6}$/.test(hex))throw Error('Colour must be a 6-digit hex value.');const payload={embeds:[{title:$('title').value,description:$('description').value,color:parseInt(hex,16)}]};await api('/api/send',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,payload})});note('Embed sent successfully.')}catch(e){note(e.message)}}
async function sendJson(){try{const payload=JSON.parse($('json').value);await api('/api/send',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,payload})});note('Custom JSON message sent successfully.')}catch(e){note(e.message)}}

async function sendDm(){try{const type=$('dmType').value,targetId=$('dmTarget').value.trim(),message=$('dmMessage').value;if(!message)throw Error('Enter a message.');if(type!=='everyone'&&!/^\d{17,20}$/.test(targetId))throw Error('Enter a valid Discord ID.');if(!confirm('Confirm DM delivery to '+type+'?'))return;const d=await api('/api/dm',{method:'POST',body:JSON.stringify({guildId:$('guild').value,type,targetId,message})});note('DMs sent: '+d.sent+' • Failed: '+d.failed)}catch(e){note(e.message)}}
async function postContent(){try{const d=await api('/api/post-content',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,type:$('postType').value,title:$('postTitle').value,message:$('postBody').value})});note(d.message)}catch(e){note(e.message)}}
async function moderate(){try{const body={guildId:$('guild').value,userId:$('modUser').value.trim(),action:$('modAction').value,duration:$('modDuration').value,reason:$('modReason').value};if(!confirm('Confirm '+body.action+' for '+body.userId+'?'))return;const d=await api('/api/moderate',{method:'POST',body:JSON.stringify(body)});note(d.message)}catch(e){note(e.message)}}
async function createGiveaway(){try{const body={guildId:$('guild').value,channelId:$('channel').value,prize:$('givePrize').value,duration:$('giveDuration').value,winners:Number($('giveWinners').value)};const d=await api('/api/giveaway',{method:'POST',body:JSON.stringify(body)});note(d.message)}catch(e){note(e.message)}}
async function saveSettings(){try{const body={guildId:$('guild').value,partnerPanelChannelId:$('partnerChannel').value,ticketPanelChannelId:$('ticketChannel').value,reviewChannelId:$('reviewChannel').value,staffRoleId:$('staffRole').value,partnerPingUserId:$('pingUser').value};await api('/api/settings',{method:'POST',body:JSON.stringify(body)});note('Settings saved.')}catch(e){note(e.message)}}
async function postPanel(type){try{const d=await api('/api/panel',{method:'POST',body:JSON.stringify({guildId:$('guild').value,type})});note(d.message)}catch(e){note(e.message)}}
async function loadTickets(){try{const d=await api('/api/tickets?guildId='+encodeURIComponent($('guild').value));$('tickets').textContent=d.tickets.map(t=>'#'+t.channelName+' — '+t.userId).join('\n')||'No open tickets.'}catch(e){note(e.message)}}
async function loadPartners(){try{const d=await api('/api/partnerships?guildId='+encodeURIComponent($('guild').value));$('partners').textContent=d.items.map(p=>p.serverName+' — '+p.status+' — '+p.invite).join('\n')||'No applications.'}catch(e){note(e.message)}}

(async()=>{try{await showApp()}catch(e){if(e.message!=='Authentication required')$('loginNotice').textContent=e.message}})();
</script></body></html>`;

function startDashboard(client, validatePayload) {
  const { DASHBOARD_USERNAME, DASHBOARD_PASSWORD_HASH, SESSION_SECRET, DASHBOARD_PORT } = process.env;
  if (!DASHBOARD_USERNAME || !DASHBOARD_PASSWORD_HASH || !SESSION_SECRET) {
    console.log("Dashboard disabled: set DASHBOARD_USERNAME, DASHBOARD_PASSWORD_HASH and SESSION_SECRET.");
    return;
  }
  if (SESSION_SECRET.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "150kb" }));
  app.use(session({
    name: "altarfall.sid",
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: "auto", sameSite: "strict", maxAge: 8 * 60 * 60 * 1000 }
  }));
  const attempts = new Map();
  app.get("/", (_req, res) => res.type("html").send(PAGE));
  app.post("/api/login", async (req, res) => {
    const ip = req.ip || "unknown";
    const now = Date.now();
    const recent = (attempts.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
    if (recent.length >= 8) return res.status(429).json({ error: "Too many login attempts. Try again in 10 minutes." });
    const usernameOk = typeof req.body.username === "string" && req.body.username === DASHBOARD_USERNAME;
    const passwordOk = typeof req.body.password === "string" && await bcrypt.compare(req.body.password, DASHBOARD_PASSWORD_HASH).catch(() => false);
    if (!usernameOk || !passwordOk) {
      recent.push(now); attempts.set(ip, recent);
      return res.status(401).json({ error: "Incorrect username or password." });
    }
    attempts.delete(ip);
    req.session.authenticated = true;
    req.session.save(err => err ? res.status(500).json({ error: "Could not create session." }) : res.json({ ok: true }));
  });
  app.use("/api", (req, res, next) => {
    if (req.path === "/login") return next();
    if (!req.session?.authenticated) return res.status(401).json({ error: "Authentication required" });
    next();
  });
  app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));
  app.get("/api/status", (_req, res) => res.json({ user: client.user?.tag || "Connecting", guildCount: client.guilds.cache.size }));
  app.get("/api/guilds", (_req, res) => res.json({ guilds: [...client.guilds.cache.values()].map(g => ({ id: g.id, name: g.name })) }));
  app.get("/api/guilds/:id/channels", async (req, res) => {
    try {
      const guild = await client.guilds.fetch(req.params.id);
      const channels = await guild.channels.fetch();
      res.json({ channels: [...channels.values()].filter(c => c && c.isTextBased() && typeof c.send === "function" && c.type !==  forumChannelType()).map(c => ({ id: c.id, name: c.name || "channel" })) });
    } catch { res.status(404).json({ error: "Server or channels could not be loaded." }); }
  });
  app.post("/api/send", async (req, res) => {
    try {
      const { guildId, channelId, payload } = req.body || {};
      if (typeof guildId !== "string" || typeof channelId !== "string") return res.status(400).json({ error: "Choose a server and channel." });
      const guild = await client.guilds.fetch(guildId);
      const channel = await guild.channels.fetch(channelId);
      if (!channel || !channel.isTextBased() || typeof channel.send !== "function" || channel.guildId !== guild.id) return res.status(400).json({ error: "That channel is not a sendable channel in the selected server." });
      const clean = validatePayload(payload);
      await channel.send(clean);
      res.json({ ok: true });
    } catch (e) { res.status(400).json({ error: e.message || "Could not send message." }); }
  });
  const port = Number(DASHBOARD_PORT || process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => console.log("Owner dashboard listening on port " + port + "."));
}
function forumChannelType() { return 15; }
module.exports = { startDashboard };
