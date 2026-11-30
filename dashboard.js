const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");

const PAGE = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#111318"><title>Altarfall • Control Centre</title>
<style>
:root{color-scheme:dark;--bg:#101116;--surface:#181a21;--surface2:#20232c;--line:#303440;--orange:#ff9417;--orange2:#ffb04d;--text:#f5f5f7;--muted:#a3a8b4;--green:#6bd49b;--red:#ff7777}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif}button,input,textarea,select{font:inherit}button{border:0;border-radius:9px;padding:11px 15px;background:var(--orange);color:#171717;font-weight:750;cursor:pointer;transition:.15s}button:hover{filter:brightness(1.08);transform:translateY(-1px)}button:disabled{opacity:.5;cursor:not-allowed;transform:none}.secondary{background:#303541;color:var(--text)}.danger{background:#6d3036;color:#fff}.quiet{background:transparent;border:1px solid var(--line);color:var(--text)}header{height:68px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 26px;background:#14161c;position:sticky;top:0;z-index:5}.brand{display:flex;align-items:center;gap:12px;font-size:16px;font-weight:850;letter-spacing:.2px}.brandmark{width:36px;height:36px;border-radius:11px;background:linear-gradient(135deg,#ffb34d,#f47700);display:grid;place-items:center;color:#171717;font-size:20px}.topright{display:flex;align-items:center;gap:12px}.pill{border:1px solid var(--line);background:var(--surface2);border-radius:99px;padding:7px 11px;color:var(--muted);font-size:12px}.layout{display:grid;grid-template-columns:228px minmax(0,1fr);min-height:calc(100vh - 68px)}aside{border-right:1px solid var(--line);padding:22px 14px;background:#14161c}.navlabel{font-size:10px;text-transform:uppercase;letter-spacing:1.4px;color:#737987;font-weight:800;padding:12px 12px 8px}.navbtn{width:100%;display:flex;gap:12px;align-items:center;text-align:left;background:transparent;color:#c4c8d1;padding:11px 12px;margin:2px 0;font-weight:600;border:1px solid transparent}.navbtn .ico{width:20px;text-align:center;font-size:16px}.navbtn.active{background:#332516;border-color:#63401d;color:#ffb14c}.navbtn:hover{transform:none;background:#232630}.asidefoot{margin:28px 10px 0;padding-top:16px;border-top:1px solid var(--line);color:#777e8c;font-size:11px;line-height:1.6}main{width:100%;max-width:1450px;margin:0 auto;padding:30px clamp(18px,3vw,42px) 60px}.pagehead{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:22px}.eyebrow{color:var(--orange2);font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px}.pagehead h1{font-size:27px;letter-spacing:-.7px;margin:5px 0 7px}.sub{color:var(--muted);margin:0;line-height:1.55}.view{display:none}.view.active{display:block}.card{background:var(--surface);border:1px solid var(--line);border-radius:15px;padding:20px;min-width:0}.card h2{font-size:15px;margin:0 0 16px}.card h3{font-size:13px;margin:0 0 12px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:18px}.stat{background:linear-gradient(145deg,#20232b,#181a20);border:1px solid var(--line);border-radius:14px;padding:17px}.stat small{color:var(--muted)}.stat strong{display:block;font-size:23px;margin-top:7px}.field{margin:12px 0}.field label{display:block;color:#b5bac5;font-size:12px;margin-bottom:7px;font-weight:650}input,textarea,select{width:100%;border:1px solid #3a3f4b;border-radius:9px;background:#111319;color:var(--text);padding:11px 12px;outline:none}input:focus,textarea:focus,select:focus{border-color:var(--orange);box-shadow:0 0 0 3px #ff94171c}textarea{min-height:150px;resize:vertical;font-family:ui-monospace,SFMono-Regular,monospace;font-size:12px;line-height:1.55}textarea.short{min-height:90px}button.full{width:100%;margin-top:8px}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.row>*{flex:1}.muted{color:var(--muted)}.hint{font-size:11px;color:#858b98;line-height:1.5}.divider{border:0;border-top:1px solid var(--line);margin:18px 0}#notice{position:fixed;bottom:18px;right:18px;z-index:10;max-width:min(440px,calc(100vw - 36px));background:#242832;border:1px solid #444b59;border-radius:12px;padding:13px 16px;box-shadow:0 12px 40px #0008;display:none;white-space:pre-wrap}#notice.show{display:block}.statusdot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--green);margin-right:7px}.listbox{background:#111319;border:1px solid var(--line);border-radius:10px;padding:12px;min-height:55px;white-space:pre-wrap;line-height:1.6;color:#c5cad3;max-height:260px;overflow:auto}.actionbar{display:flex;gap:9px;flex-wrap:wrap;margin-top:14px}.actionbar button{margin:0}.loginwrap{max-width:460px;margin:8vh auto;padding:20px}.loginbox{padding:30px}.loginbox h1{font-size:24px;margin:5px 0 8px}.loginlogo{width:48px;height:48px;font-size:26px;margin-bottom:20px}.chatbox{height:330px;overflow:auto;background:#111319;border:1px solid var(--line);border-radius:10px;padding:13px}.chatmsg{padding:9px 2px;border-bottom:1px solid #292d36}.chatmsg strong{color:#ffb14c}.chatmsg small{float:right;color:#858b98}.hidden{display:none!important}@media(max-width:850px){.layout{grid-template-columns:1fr}aside{position:sticky;top:68px;z-index:4;border-right:0;border-bottom:1px solid var(--line);padding:8px;display:flex;overflow-x:auto;gap:4px}.navlabel,.asidefoot{display:none}.navbtn{width:auto;white-space:nowrap;padding:9px 12px}.navbtn .ico{display:none}main{padding-top:22px}}@media(max-width:620px){header{padding:0 14px}.brand span:last-child{font-size:14px}.pill{display:none}.grid,.stats{grid-template-columns:1fr}.pagehead{display:block}.pagehead h1{font-size:23px}.card{padding:16px}.loginbox{padding:22px}}
</style>
</head>
<body>
<header><div class="brand"><div class="brandmark">✦</div><span>ALTARFALL <span style="color:#ffad42">CONTROL CENTRE</span></span></div><div class="topright"><span class="pill" id="topStatus">Connecting…</span><button class="quiet hidden" id="logout" onclick="logout()">Log out</button></div></header>
<section id="login" class="loginwrap"><div class="card loginbox"><div class="brandmark loginlogo">✦</div><div class="eyebrow">Owner access</div><h1>Welcome back.</h1><p class="sub">Sign in to manage your Altarfall Discord server and bot.</p><div class="field"><label>Username</label><input id="username" autocomplete="username"></div><div class="field"><label>Password</label><input id="password" type="password" autocomplete="current-password" onkeydown="if(event.key==='Enter')login()"></div><button class="full" onclick="login()">Sign in to dashboard</button><p id="loginNotice" class="hint"></p><hr class="divider"><h3>Community chat</h3><p class="hint">Verify with Discord to chat on the Altarfall website without opening Discord.</p><a href="/auth/discord" style="color:#ffb14c;font-weight:700">Continue with Discord →</a></div></section>
<section id="communityChat" class="loginwrap hidden"><div class="card"><h2>Altarfall community chat</h2><p id="chatIdentity" class="muted"></p><div id="chatMessages" class="chatbox"></div><div class="field"><label>Message</label><textarea id="chatInput" class="short" maxlength="1200"></textarea></div><button onclick="sendChat()">Send message</button><button class="secondary" onclick="chatLogout()">Sign out of chat</button></div></section>
<div id="app" class="layout hidden">
<aside>
<div class="navlabel">Workspace</div>
<button class="navbtn active" data-view="overview" onclick="navigate('overview')"><span class="ico">▦</span>Overview</button>
<button class="navbtn" data-view="embeds" onclick="navigate('embeds')"><span class="ico">✉</span>Embed studio</button>
<button class="navbtn" data-view="messages" onclick="navigate('messages')"><span class="ico">↗</span>Messages & polls</button>
<div class="navlabel">Server tools</div>
<button class="navbtn" data-view="moderation" onclick="navigate('moderation')"><span class="ico">⚖</span>Moderation</button>
<button class="navbtn" data-view="giveaways" onclick="navigate('giveaways')"><span class="ico">🎉</span>Giveaways</button>
<button class="navbtn" data-view="tickets" onclick="navigate('tickets')"><span class="ico">▤</span>Tickets & partners</button>
<button class="navbtn" data-view="settings" onclick="navigate('settings')"><span class="ico">⚙</span>Settings</button>
<div class="asidefoot">Altarfall Embeds<br>Owner dashboard • Private access</div>
</aside>
<main>
<section class="view active" id="view-overview"><div class="pagehead"><div><div class="eyebrow">Workspace</div><h1>Overview</h1><p class="sub">Your server tools, all in one place.</p></div><div class="field" style="min-width:220px;margin:0"><label>Active server</label><select id="guild"></select></div></div>
<div class="stats"><div class="stat"><small>Bot connection</small><strong id="statBot">Checking…</strong></div><div class="stat"><small>Connected servers</small><strong id="statGuilds">—</strong></div><div class="stat"><small>Current server</small><strong id="statCurrent" style="font-size:16px">Select a server</strong></div></div>
<div class="grid"><div class="card"><h2>Quick actions</h2><div class="actionbar"><button onclick="navigate('embeds')">Create an embed</button><button class="secondary" onclick="navigate('messages')">Post announcement</button><button class="secondary" onclick="navigate('giveaways')">Start giveaway</button></div></div><div class="card"><h2>System status</h2><p class="sub" id="status">Checking bot status…</p><p class="hint">If the bot is offline or a server is missing, check its Discord permissions and hosting status.</p></div></div>
</section>
<section class="view" id="view-embeds"><div class="pagehead"><div><div class="eyebrow">Create & publish</div><h1>Embed studio</h1><p class="sub">Build a clean announcement or send a custom Discord message payload.</p></div></div><div class="grid"><div class="card"><h2>Visual embed builder</h2><div class="field"><label>Channel</label><select id="channel"></select></div><div class="field"><label>Title</label><input id="title" maxlength="256" placeholder="Announcement title"></div><div class="field"><label>Description</label><textarea id="description" class="short" maxlength="4000" placeholder="Write your message…"></textarea></div><div class="field"><label>Colour (hex)</label><input id="color" value="#ff8c00"></div><button onclick="sendEmbed()">Send embed</button></div><div class="card"><h2>Custom JSON sender</h2><p class="hint">Send a Discord message JSON object. Supports embeds and Components V2.</p><div class="field"><label>Message JSON</label><textarea id="json" spellcheck="false" placeholder='{"embeds":[{"title":"Hello","description":"From Altarfall","color":16746496}]}'></textarea></div><button onclick="sendJson()">Validate & send JSON</button><p class="hint">Maximum JSON size: 100 KB. Invalid payloads are rejected.</p></div></div></section>
<section class="view" id="view-messages"><div class="pagehead"><div><div class="eyebrow">Communicate</div><h1>Messages & polls</h1><p class="sub">Send direct messages, announcements and polls.</p></div></div><div class="grid"><div class="card"><h2>Direct messages</h2><div class="field"><label>Recipients</label><select id="dmType"><option value="user">One user</option><option value="role">Members with a role</option><option value="everyone">Everyone (non-bots)</option></select></div><div class="field"><label>User or role ID</label><input id="dmTarget" placeholder="Discord ID (not needed for everyone)"></div><div class="field"><label>Message</label><textarea id="dmMessage" class="short" maxlength="1800"></textarea></div><button onclick="sendDm()">Preview & send DMs</button><p class="hint">A confirmation prompt appears before delivery.</p></div><div class="card"><h2>Announcement / poll</h2><div class="field"><label>Title or question</label><input id="postTitle"></div><div class="field"><label>Message or comma-separated choices</label><textarea id="postBody" class="short"></textarea></div><div class="field"><label>Post type</label><select id="postType"><option value="announcement">Announcement</option><option value="poll">Poll</option></select></div><button onclick="postContent()">Publish to selected channel</button></div></div></section>
<section class="view" id="view-moderation"><div class="pagehead"><div><div class="eyebrow">Server safety</div><h1>Moderation</h1><p class="sub">Take a staff action against a member.</p></div></div><div class="card" style="max-width:720px"><h2>Member action</h2><div class="field"><label>Member ID</label><input id="modUser" placeholder="Discord user ID"></div><div class="field"><label>Action</label><select id="modAction"><option value="timeout">Timeout</option><option value="kick">Kick</option><option value="ban">Ban</option><option value="warn">Warn</option></select></div><div class="field"><label>Timeout duration (e.g. 10m, 2h, 1d)</label><input id="modDuration" placeholder="10m"></div><div class="field"><label>Reason</label><input id="modReason" placeholder="Reason for this action"></div><button class="danger" onclick="moderate()">Confirm moderation action</button><p class="hint">Actions are permission-checked and recorded where dashboard logging is configured.</p></div></section>
<section class="view" id="view-giveaways"><div class="pagehead"><div><div class="eyebrow">Community events</div><h1>Giveaways</h1><p class="sub">Launch a button-entry giveaway in your selected channel.</p></div></div><div class="card" style="max-width:720px"><h2>Create giveaway</h2><div class="field"><label>Prize</label><input id="givePrize" placeholder="What can members win?"></div><div class="row"><div class="field"><label>Duration</label><input id="giveDuration" value="1d" placeholder="10m, 2h, 1d"></div><div class="field"><label>Number of winners</label><input id="giveWinners" type="number" min="1" max="20" value="1"></div></div><button onclick="createGiveaway()">Create giveaway</button></div></section>
<section class="view" id="view-tickets"><div class="pagehead"><div><div class="eyebrow">Community management</div><h1>Tickets & partnerships</h1><p class="sub">Review open support tickets and partnership submissions.</p></div></div><div class="grid"><div class="card"><h2>Open tickets</h2><button class="secondary" onclick="loadTickets()">Refresh tickets</button><div id="tickets" class="listbox" style="margin-top:12px">Press refresh to load tickets.</div></div><div class="card"><h2>Partnership applications</h2><button class="secondary" onclick="loadPartners()">Refresh applications</button><div id="partners" class="listbox" style="margin-top:12px">Press refresh to load applications.</div></div></div></section>
<section class="view" id="view-settings"><div class="pagehead"><div><div class="eyebrow">Configuration</div><h1>Server settings</h1><p class="sub">Configure panel destinations and staff options for the selected server.</p></div></div><div class="card" style="max-width:850px"><h2>Panel configuration</h2><div class="grid"><div class="field"><label>Partnership panel channel ID</label><input id="partnerChannel"></div><div class="field"><label>Ticket panel channel ID</label><input id="ticketChannel"></div><div class="field"><label>Application review channel ID</label><input id="reviewChannel"></div><div class="field"><label>Staff role ID</label><input id="staffRole"></div><div class="field"><label>Partnership ticket ping user ID</label><input id="pingUser"></div><div class="field"><label>Level-up announcement channel ID (blank = current channel)</label><input id="xpChannel" placeholder="Discord channel ID"></div><div class="field"><label>Level-up announcements</label><select id="xpAnnouncements"><option value="true">Enabled</option><option value="false">Disabled</option></select></div></div><button onclick="saveSettings()">Save settings</button><hr class="divider"><h2>Post panels</h2><div class="actionbar"><button class="secondary" onclick="postPanel('partner')">Post partnership panel</button><button class="secondary" onclick="postPanel('ticket')">Post ticket panel</button></div></div></section>
<div class="card" style="margin-top:18px"><h2>Activity result</h2><div id="result" class="muted">Ready.</div></div>
</main></div><div id="notice"></div>
<script>
const $=id=>document.getElementById(id);
let activeGuildName='';
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function api(url,opts={}){const r=await fetch(url,{...opts,headers:{'Content-Type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>({error:'The server returned an invalid response.'}));if(!r.ok)throw Error(d.error||'Request failed ('+r.status+').');return d}
function note(s){$('result').textContent=s;$('notice').textContent=s;$('notice').classList.add('show');clearTimeout(window.noticeTimer);window.noticeTimer=setTimeout(()=>$('notice').classList.remove('show'),4500)}
function navigate(name){document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id==='view-'+name));document.querySelectorAll('.navbtn').forEach(x=>x.classList.toggle('active',x.dataset.view===name));window.scrollTo({top:0,behavior:'smooth'});if(name==='tickets'){loadTickets().catch(e=>note(e.message));loadPartners().catch(e=>note(e.message))}}
async function login(){try{$('loginNotice').textContent='Signing in…';await api('/api/login',{method:'POST',body:JSON.stringify({username:$('username').value,password:$('password').value})});await showApp()}catch(e){$('loginNotice').textContent=e.message}}
async function logout(){await api('/api/logout',{method:'POST',body:'{}'}).catch(()=>{});$('app').classList.add('hidden');$('login').classList.remove('hidden');$('logout').classList.add('hidden');$('topStatus').textContent='Signed out'}
async function showApp(){const d=await api('/api/status');$('login').classList.add('hidden');$('communityChat').classList.add('hidden');$('app').classList.remove('hidden');$('logout').classList.remove('hidden');$('status').innerHTML='<span class="statusdot"></span>'+esc(d.user)+' • Connected';$('statBot').textContent='Online';$('topStatus').textContent='● Bot online';$('statGuilds').textContent=String(d.guildCount);const g=await api('/api/guilds');$('guild').innerHTML=g.guilds.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');if(!g.guilds.length)throw Error('The bot is not in any servers it can access.');await loadChannels();$('statCurrent').textContent=$('guild').selectedOptions[0]?.textContent||'Selected server'}
async function loadChannels(){const id=$('guild').value;if(!id)return;const d=await api('/api/guilds/'+encodeURIComponent(id)+'/channels');$('channel').innerHTML=d.channels.map(x=>'<option value="'+esc(x.id)+'">#'+esc(x.name)+'</option>').join('');const cfg=await api('/api/settings/'+encodeURIComponent(id));$('partnerChannel').value=cfg.partnerPanelChannelId||'';$('ticketChannel').value=cfg.ticketPanelChannelId||'';$('reviewChannel').value=cfg.reviewChannelId||'';$('staffRole').value=cfg.staffRoleId||'';$('pingUser').value=cfg.partnerPingUserId||'';$('xpChannel').value=cfg.levelUpChannelId||'';$('xpAnnouncements').value=cfg.levelUpAnnouncements===false?'false':'true';$('statCurrent').textContent=$('guild').selectedOptions[0]?.textContent||'Selected server'}
$('guild').addEventListener('change',()=>loadChannels().catch(e=>note(e.message)));
async function sendEmbed(){try{const h=$('color').value.replace('#','');if(!/^[0-9a-f]{6}$/i.test(h))throw Error('Enter a six-digit hex colour.');if(!$('title').value.trim()&&!$('description').value.trim())throw Error('Add a title or description.');await api('/api/send',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,payload:{embeds:[{title:$('title').value,description:$('description').value,color:parseInt(h,16)}]}})});note('Embed sent successfully.')}catch(e){note(e.message)}}
async function sendJson(){try{const payload=JSON.parse($('json').value);await api('/api/send',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,payload})});note('Custom JSON sent successfully.')}catch(e){note(e.message)}}
async function sendDm(){try{const type=$('dmType').value,targetId=$('dmTarget').value.trim(),message=$('dmMessage').value;if(!message.trim())throw Error('Enter a message.');if(type!=='everyone'&&!/^\d{17,20}$/.test(targetId))throw Error('Enter a valid Discord ID.');if(!confirm('Send this message to '+type+'?'))return;const d=await api('/api/dm',{method:'POST',body:JSON.stringify({guildId:$('guild').value,type,targetId,message})});note('DMs sent: '+d.sent+' • Failed: '+d.failed)}catch(e){note(e.message)}}
async function postContent(){try{const d=await api('/api/post-content',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,type:$('postType').value,title:$('postTitle').value,message:$('postBody').value})});note(d.message)}catch(e){note(e.message)}}
async function moderate(){try{const body={guildId:$('guild').value,userId:$('modUser').value.trim(),action:$('modAction').value,duration:$('modDuration').value,reason:$('modReason').value};if(!body.userId)throw Error('Enter a member ID.');if(!confirm('Confirm '+body.action+' for '+body.userId+'?'))return;const d=await api('/api/moderate',{method:'POST',body:JSON.stringify(body)});note(d.message)}catch(e){note(e.message)}}
async function createGiveaway(){try{const body={guildId:$('guild').value,channelId:$('channel').value,prize:$('givePrize').value,duration:$('giveDuration').value,winners:Number($('giveWinners').value)};const d=await api('/api/giveaway',{method:'POST',body:JSON.stringify(body)});note(d.message)}catch(e){note(e.message)}}
async function saveSettings(){try{const body={guildId:$('guild').value,partnerPanelChannelId:$('partnerChannel').value,ticketPanelChannelId:$('ticketChannel').value,reviewChannelId:$('reviewChannel').value,staffRoleId:$('staffRole').value,partnerPingUserId:$('pingUser').value,levelUpChannelId:$('xpChannel').value,levelUpAnnouncements:$('xpAnnouncements').value==='true'};await api('/api/settings',{method:'POST',body:JSON.stringify(body)});note('Settings saved.')}catch(e){note(e.message)}}
async function postPanel(type){try{const d=await api('/api/panel',{method:'POST',body:JSON.stringify({guildId:$('guild').value,type})});note(d.message)}catch(e){note(e.message)}}
async function loadTickets(){try{const d=await api('/api/tickets?guildId='+encodeURIComponent($('guild').value));$('tickets').textContent=d.tickets.map(t=>'#'+t.channelName+' — '+t.userId).join('\n')||'No open tickets.'}catch(e){$('tickets').textContent=e.message}}
async function loadPartners(){try{const d=await api('/api/partnerships?guildId='+encodeURIComponent($('guild').value));$('partners').textContent=d.items.map(p=>p.serverName+' — '+p.status+' — '+p.invite).join('\n')||'No applications.'}catch(e){$('partners').textContent=e.message}}
let chatPoll=null;
async function initChat(){try{const me=await api('/api/chat/me');$('login').classList.add('hidden');$('communityChat').classList.remove('hidden');$('chatIdentity').textContent='Signed in as '+me.username+' • Verified Discord member';await refreshChat();chatPoll=setInterval(()=>refreshChat().catch(()=>{}),5000)}catch(e){}}
async function refreshChat(){const d=await api('/api/chat/messages');$('chatMessages').innerHTML=d.messages.map(m=>'<div class="chatmsg"><strong>'+esc(m.author)+'</strong><small>'+esc(m.time)+'</small><div>'+esc(m.content)+'</div></div>').join('')||'<span class="muted">No messages yet.</span>';$('chatMessages').scrollTop=$('chatMessages').scrollHeight}
async function sendChat(){try{const content=$('chatInput').value.trim();if(!content)return;await api('/api/chat/messages',{method:'POST',body:JSON.stringify({content})});$('chatInput').value='';await refreshChat()}catch(e){alert(e.message)}}
async function chatLogout(){await api('/api/chat/logout',{method:'POST',body:'{}'}).catch(()=>{});if(chatPoll)clearInterval(chatPoll);$('communityChat').classList.add('hidden');$('login').classList.remove('hidden')}
if(new URLSearchParams(location.search).get('chat')==='1')initChat();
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
    cookie: { httpOnly: true, secure: "auto", sameSite: "lax", maxAge: 8 * 60 * 60 * 1000 }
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
    if (req.path.startsWith("/chat/") && req.session?.discordChatUser) return next();
    if (!req.session?.authenticated) return res.status(401).json({ error: "Authentication required" });
    next();
  });
  app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));

  const chatGuildId = process.env.CHAT_GUILD_ID || process.env.GUILD_ID || "";
  const chatChannelId = process.env.CHAT_CHANNEL_ID || "";
  const discordClientId = process.env.DISCORD_CLIENT_ID || process.env.CLIENT_ID || "";
  const discordClientSecret = process.env.DISCORD_CLIENT_SECRET || "";
  const discordRedirectUri = process.env.DISCORD_REDIRECT_URI || "";
  app.get("/auth/discord", (req,res)=>{
    if(!discordClientId||!discordClientSecret||!discordRedirectUri||!chatGuildId||!chatChannelId)return res.status(503).send("Website chat is not configured yet. Set DISCORD_CLIENT_SECRET, DISCORD_REDIRECT_URI, CHAT_GUILD_ID and CHAT_CHANNEL_ID.");
    const state=crypto.randomBytes(24).toString("hex");req.session.discordOAuthState=state;
    const params=new URLSearchParams({client_id:discordClientId,redirect_uri:discordRedirectUri,response_type:"code",scope:"identify guilds.members.read",state});
    res.redirect("https://discord.com/oauth2/authorize?"+params.toString());
  });
  app.get("/auth/discord/callback",async(req,res)=>{
    try{
      if(!req.query.code||!req.query.state||req.query.state!==req.session.discordOAuthState)throw new Error("Discord sign-in expired. Please try again.");
      delete req.session.discordOAuthState;
      const tokenResponse=await fetch("https://discord.com/api/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:discordClientId,client_secret:discordClientSecret,grant_type:"authorization_code",code:String(req.query.code),redirect_uri:discordRedirectUri})});
      const token=await tokenResponse.json();if(!tokenResponse.ok||!token.access_token)throw new Error("Discord could not verify your sign-in.");
      const headers={Authorization:"Bearer "+token.access_token};
      const userResponse=await fetch("https://discord.com/api/users/@me",{headers});
      const memberResponse=await fetch("https://discord.com/api/users/@me/guilds/"+chatGuildId+"/member",{headers});
      const user=await userResponse.json();if(!userResponse.ok||!user.id)throw new Error("Could not read your Discord account.");
      if(!memberResponse.ok)throw new Error("You must join the Altarfall Discord server before using website chat.");
      req.session.discordChatUser={id:user.id,username:user.global_name||user.username,avatar:user.avatar?("https://cdn.discordapp.com/avatars/"+user.id+"/"+user.avatar+".png?size=64"):null};
      req.session.save(err=>{if(err)return res.status(500).send("Could not save your sign-in session.");res.redirect("/?chat=1");});
    }catch(e){res.status(400).send("Discord sign-in failed: "+String(e.message||e));}
  });
  app.get("/api/chat/me",(req,res)=>{if(!req.session.discordChatUser)return res.status(401).json({error:"Sign in with Discord first."});res.json(req.session.discordChatUser);});
  app.post("/api/chat/logout",(req,res)=>{delete req.session.discordChatUser;res.json({ok:true});});
  app.get("/api/chat/messages",async(req,res)=>{
    try{const channel=await client.channels.fetch(chatChannelId);if(!channel?.isTextBased())throw new Error("Website chat channel is unavailable.");const messages=await channel.messages.fetch({limit:50});res.json({messages:[...messages.values()].reverse().map(m=>({author:m.embeds[0]?.author?.name||m.author.username,content:m.embeds[0]?.description||m.content||"",time:m.createdAt.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}))});}
    catch(e){res.status(400).json({error:e.message||"Could not load chat."});}
  });
  app.post("/api/chat/messages",async(req,res)=>{
    try{const user=req.session.discordChatUser;if(!user)return res.status(401).json({error:"Sign in with Discord first."});const content=String(req.body.content||"").trim();if(!content||content.length>1200)throw new Error("Messages must be between 1 and 1200 characters.");const now=Date.now();if(req.session.lastChatAt&&now-req.session.lastChatAt<2500)throw new Error("Please wait a moment before sending another message.");req.session.lastChatAt=now;const channel=await client.channels.fetch(chatChannelId);if(!channel?.isTextBased())throw new Error("Website chat channel is unavailable.");await channel.send({embeds:[{color:0xff8c00,author:{name:user.username,icon_url:user.avatar||undefined},description:content,footer:{text:"Website chat • Discord verified"},timestamp:new Date().toISOString()}],allowedMentions:{parse:[]}});res.json({ok:true});}
    catch(e){res.status(400).json({error:e.message||"Could not send chat message."});}
  });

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

  async function authorizeDashboardStaff(guildId, userId) {
    // All /api routes are behind the owner dashboard login; verify the selected guild exists.
    return await client.guilds.fetch(guildId);
  }
  app.get("/api/settings/:guildId", async(req,res)=>{try{const cfg=client.dashboardGetSettings(req.params.guildId);res.json(cfg);}catch(e){res.status(400).json({error:e.message});}});
  app.post("/api/dm",async(req,res)=>{
    try{
      const {guildId,type,targetId,message}=req.body||{};
      const guild=await authorizeDashboardStaff(guildId,req.session.discordUserId||"");
      if(!["user","role","everyone"].includes(type)||typeof message!=="string"||!message.trim()||message.length>1800)throw new Error("Invalid DM request.");
      const members=type==="user"?null:await guild.members.fetch();
      const users=type==="user"?[await client.users.fetch(targetId)]:[...members.values()].filter(m=>!m.user.bot&&(type==="everyone"||m.roles.cache.has(targetId))).map(m=>m.user);
      let sent=0,failed=0,skipped=0;
      for(const user of users){if(user.bot){skipped++;continue;}try{await user.send({content:message,allowedMentions:{parse:[]}});sent++;}catch{failed++;}await new Promise(r=>setTimeout(r,1200));}
      res.json({ok:true,sent,failed,skipped});
    }catch(e){res.status(400).json({error:e.message||"DM delivery failed."});}
  });
  app.post("/api/post-content",async(req,res)=>{
    try{const {guildId,channelId,type,title,message}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const guild=await client.guilds.fetch(guildId),channel=await guild.channels.fetch(channelId);if(!channel?.isTextBased()||!channel.send)throw new Error("Invalid channel.");
      if(type==="announcement")await channel.send({embeds:[{color:0xff8c00,title:"📢 "+String(title||"Announcement").slice(0,256),description:String(message||"").slice(0,4000),footer:{text:"Altarfall • Official Announcement"},timestamp:new Date().toISOString()}]});
      else if(type==="poll"){const choices=String(message||"").split(",").map(x=>x.trim()).filter(Boolean);if(choices.length<2||choices.length>10)throw new Error("Poll needs 2–10 comma-separated choices.");const emojis=["1️⃣","2️⃣","3️⃣","4️⃣","5️⃣","6️⃣","7️⃣","8️⃣","9️⃣","🔟"];const m=await channel.send({embeds:[{color:0xff8c00,title:"📊 "+String(title||"Poll").slice(0,256),description:choices.map((c,i)=>emojis[i]+" "+c).join("\n"),footer:{text:"Altarfall Poll • Vote using reactions"}}]});for(let i=0;i<choices.length;i++)await m.react(emojis[i]);}
      else throw new Error("Unknown post type.");res.json({ok:true,message:"Published successfully."});
    }catch(e){res.status(400).json({error:e.message||"Could not publish."});}
  });
  app.post("/api/moderate",async(req,res)=>{
    try{const {guildId,userId,action,duration,reason}=req.body||{};const guild=await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const member=await guild.members.fetch(userId);const why=String(reason||"Dashboard moderation").slice(0,450);if(member.id===guild.ownerId)throw new Error("Cannot moderate the server owner.");
      if(action==="warn"){const count=await client.dashboardAddWarning(guild.id,member.id,req.session.discordUserId||"dashboard",why);await member.send("You have received a warning in **"+guild.name+"**. Reason: "+why).catch(()=>{});await client.dashboardLogStaffAction(guild,{tag:"Website dashboard",id:req.session.discordUserId||"dashboard"},"Warn",member.user.tag+" ("+member.id+")",why,"Warning count: "+count);}
      else if(action==="kick"){if(!member.kickable)throw new Error("Bot cannot kick this member.");await member.kick(why);await client.dashboardLogStaffAction(guild,{tag:"Website dashboard",id:req.session.discordUserId||"dashboard"},"Kick",member.user.tag+" ("+member.id+")",why);}
      else if(action==="ban"){if(!member.bannable)throw new Error("Bot cannot ban this member.");await member.ban({reason:why});await client.dashboardLogStaffAction(guild,{tag:"Website dashboard",id:req.session.discordUserId||"dashboard"},"Ban",member.user.tag+" ("+member.id+")",why);}
      else if(action==="timeout"){const m=/^(\d+)(m|h|d)$/i.exec(String(duration||""));if(!m)throw new Error("Use 10m, 2h or 1d.");const ms=Number(m[1])*({m:60000,h:3600000,d:86400000}[m[2].toLowerCase()]);if(ms<60000||ms>28*86400000)throw new Error("Timeout must be 1 minute to 28 days.");await member.timeout(ms,why);await client.dashboardLogStaffAction(guild,{tag:"Website dashboard",id:req.session.discordUserId||"dashboard"},"Timeout",member.user.tag+" ("+member.id+")",why,"Duration: "+duration);}else throw new Error("Unknown moderation action.");
      res.json({ok:true,message:action+" completed for "+member.user.tag+"."});
    }catch(e){res.status(400).json({error:e.message||"Moderation failed."});}
  });
  app.post("/api/giveaway",async(req,res)=>{
    try{const {guildId,channelId,prize,duration,winners}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");if(!prize||!Number.isInteger(winners)||winners<1||winners>20)throw new Error("Enter a prize and 1–20 winners.");const m=/^(\d+)(s|m|h|d)$/i.exec(String(duration||""));if(!m)throw new Error("Use 10m, 2h or 1d.");const ms=Number(m[1])*({s:1000,m:60000,h:3600000,d:86400000}[m[2].toLowerCase()]);if(ms<10000||ms>30*86400000)throw new Error("Duration must be 10 seconds to 30 days.");const guild=await client.guilds.fetch(guildId),channel=await guild.channels.fetch(channelId);if(!channel?.isTextBased())throw new Error("Invalid channel.");
      const g=client.dashboardCreateGiveaway({prize:String(prize).slice(0,200),winnerCount:winners,endsAt:Date.now()+ms,channelId});const msg=await channel.send({embeds:[{color:0xff8c00,title:"🎉 "+g.prize,description:"**Press the button below to enter!**\n\n🏆 **Winners:** "+g.winnerCount+"\n👥 **Entries:** 0\n⏰ **Ends:** <t:"+Math.floor(g.endsAt/1000)+":R>",footer:{text:"Altarfall Giveaways"}}],components:[]});delete client.dashboardGiveaways()[g.messageId];g.messageId=msg.id;client.dashboardGiveaways()[msg.id]=g;await msg.edit({embeds:[client.dashboardGiveawayEmbed(g)],components:[client.dashboardGiveawayButtons(msg.id,false)]});await client.dashboardSaveGiveaways();client.dashboardScheduleGiveaway(g);res.json({ok:true,message:"Giveaway created. Message ID: "+msg.id});
    }catch(e){res.status(400).json({error:e.message||"Could not create giveaway."});}
  });
  app.post("/api/settings",async(req,res)=>{try{const {guildId,...values}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const cfg=client.dashboardGetSettings(guildId);for(const k of ["partnerPanelChannelId","ticketPanelChannelId","reviewChannelId","staffRoleId","partnerPingUserId","levelUpChannelId"])if(typeof values[k]==="string")cfg[k]=values[k].trim();if(typeof values.levelUpAnnouncements==="boolean")cfg.levelUpAnnouncements=values.levelUpAnnouncements;await client.dashboardSaveSettings();res.json({ok:true});}catch(e){res.status(400).json({error:e.message||"Could not save settings."});}});
  app.post("/api/panel",async(req,res)=>{try{const {guildId,type}=req.body||{};const guild=await authorizeDashboardStaff(guildId,req.session.discordUserId||"");if(!["partner","ticket"].includes(type))throw new Error("Invalid panel.");const cfg=client.dashboardGetSettings(guildId),id=type==="partner"?cfg.partnerPanelChannelId:cfg.ticketPanelChannelId;if(!id)throw new Error("Set the panel channel ID first.");await client.dashboardEnsurePanel(guild,type,id);res.json({ok:true,message:"Panel posted or already present."});}catch(e){res.status(400).json({error:e.message||"Could not post panel."});}});
  app.get("/api/tickets",async(req,res)=>{try{await authorizeDashboardStaff(req.query.guildId,req.session.discordUserId||"");const tickets=[];for(const t of Object.values(client.dashboardTickets()))if(t.guildId===req.query.guildId&&!t.closed){const ch=await client.channels.fetch(t.channelId).catch(()=>null);if(ch)tickets.push({channelId:t.channelId,channelName:ch.name,userId:t.userId});}res.json({tickets});}catch(e){res.status(400).json({error:e.message||"Could not load tickets."});}});
  app.post("/api/tickets/close",async(req,res)=>{try{const {guildId,channelId}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const t=Object.values(client.dashboardTickets()).find(x=>x.guildId===guildId&&x.channelId===channelId&&!x.closed);if(!t)throw new Error("Open ticket not found.");t.closed=true;await client.dashboardSaveSettings();const ch=await client.channels.fetch(channelId);await ch.delete("Closed from owner dashboard");res.json({ok:true});}catch(e){res.status(400).json({error:e.message||"Could not close ticket."});}});
  app.get("/api/partnerships",async(req,res)=>{try{await authorizeDashboardStaff(req.query.guildId,req.session.discordUserId||"");const items=Object.values(client.dashboardPartnerships()).filter(p=>!p.guildId||p.guildId===req.query.guildId).map(p=>({serverName:p.serverName||"Unnamed",status:p.status||"pending",invite:p.invite||""}));res.json({items});}catch(e){res.status(400).json({error:e.message||"Could not load applications."});}});
  const port = Number(DASHBOARD_PORT || process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => console.log("Owner dashboard listening on port " + port + "."));
}
function forumChannelType() { return 15; }
module.exports = { startDashboard };
