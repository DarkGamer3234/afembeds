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
<main><section class="panel" id="login"><h2>Owner login</h2><p class="muted">Sign in to manage the Altarfall Discord bot.</p><label>Username</label><input id="username" autocomplete="username"><label>Password</label><input id="password" type="password" autocomplete="current-password"><button onclick="login()">Sign in</button><div id="loginNotice"></div><hr style="border-color:#2b2e35;margin:22px 0"><h2>Community website chat</h2><p class="muted">Sign in securely with Discord to chat from this website. You do not need to open the Discord app. You must be a member of the Altarfall server.</p><a href="/auth/discord" style="display:inline-block;background:#5865f2;color:white;text-decoration:none;padding:11px 16px;border-radius:8px;font-weight:700">Continue with Discord</a></section>
<section class="panel" id="communityChat" style="display:none"><h2>Altarfall community chat</h2><p id="chatIdentity" class="muted"></p><div id="chatMessages" style="height:320px;overflow:auto;background:#101114;border:1px solid #393d46;border-radius:8px;padding:12px;white-space:pre-wrap"></div><label>Message</label><textarea id="chatInput" maxlength="1200" style="min-height:80px"></textarea><button onclick="sendChat()">Send message</button><button class="secondary" onclick="chatLogout()">Sign out of chat</button><p class="muted">Messages are posted to the server's configured website-chat channel. Please follow the server rules.</p></section>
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
async function loadChannels(){const g=$('guild').value;if(!g)return;const d=await api('/api/guilds/'+g+'/channels');$('channel').innerHTML=d.channels.map(x=>'<option value="'+x.id+'">#'+esc(x.name)+'</option>').join('');const cfg=await api('/api/settings/'+g);$('partnerChannel').value=cfg.partnerPanelChannelId||'';$('ticketChannel').value=cfg.ticketPanelChannelId||'';$('reviewChannel').value=cfg.reviewChannelId||'';$('staffRole').value=cfg.staffRoleId||'';$('pingUser').value=cfg.partnerPingUserId||''}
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


let chatPoll=null;
async function initChat(){try{const me=await api('/api/chat/me');$('communityChat').style.display='block';$('chatIdentity').textContent='Signed in as '+me.username+' • Verified Discord member';$('login').querySelector('a').style.display='none';await refreshChat();chatPoll=setInterval(()=>refreshChat().catch(()=>{}),5000)}catch(e){}}
async function refreshChat(){const d=await api('/api/chat/messages');$('chatMessages').innerHTML=d.messages.map(m=>'<div style="padding:8px 2px;border-bottom:1px solid #2b2e35"><strong>'+esc(m.author)+'</strong> <small>'+esc(m.time)+'</small><div>'+esc(m.content)+'</div></div>').join('')||'<span class="muted">No messages yet.</span>';$('chatMessages').scrollTop=$('chatMessages').scrollHeight}
async function sendChat(){try{const content=$('chatInput').value.trim();if(!content)return;await api('/api/chat/messages',{method:'POST',body:JSON.stringify({content})});$('chatInput').value='';await refreshChat()}catch(e){alert(e.message)}}
async function chatLogout(){await api('/api/chat/logout',{method:'POST',body:'{}'}).catch(()=>{});if(chatPoll)clearInterval(chatPoll);$('communityChat').style.display='none';$('login').querySelector('a').style.display='inline-block'}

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
  app.post("/api/settings",async(req,res)=>{try{const {guildId,...values}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const cfg=client.dashboardGetSettings(guildId);for(const k of ["partnerPanelChannelId","ticketPanelChannelId","reviewChannelId","staffRoleId","partnerPingUserId"])if(typeof values[k]==="string")cfg[k]=values[k].trim();await client.dashboardSaveSettings();res.json({ok:true});}catch(e){res.status(400).json({error:e.message||"Could not save settings."});}});
  app.post("/api/panel",async(req,res)=>{try{const {guildId,type}=req.body||{};const guild=await authorizeDashboardStaff(guildId,req.session.discordUserId||"");if(!["partner","ticket"].includes(type))throw new Error("Invalid panel.");const cfg=client.dashboardGetSettings(guildId),id=type==="partner"?cfg.partnerPanelChannelId:cfg.ticketPanelChannelId;if(!id)throw new Error("Set the panel channel ID first.");await client.dashboardEnsurePanel(guild,type,id);res.json({ok:true,message:"Panel posted or already present."});}catch(e){res.status(400).json({error:e.message||"Could not post panel."});}});
  app.get("/api/tickets",async(req,res)=>{try{await authorizeDashboardStaff(req.query.guildId,req.session.discordUserId||"");const tickets=[];for(const t of Object.values(client.dashboardTickets()))if(t.guildId===req.query.guildId&&!t.closed){const ch=await client.channels.fetch(t.channelId).catch(()=>null);if(ch)tickets.push({channelId:t.channelId,channelName:ch.name,userId:t.userId});}res.json({tickets});}catch(e){res.status(400).json({error:e.message||"Could not load tickets."});}});
  app.post("/api/tickets/close",async(req,res)=>{try{const {guildId,channelId}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const t=Object.values(client.dashboardTickets()).find(x=>x.guildId===guildId&&x.channelId===channelId&&!x.closed);if(!t)throw new Error("Open ticket not found.");t.closed=true;await client.dashboardSaveSettings();const ch=await client.channels.fetch(channelId);await ch.delete("Closed from owner dashboard");res.json({ok:true});}catch(e){res.status(400).json({error:e.message||"Could not close ticket."});}});
  app.get("/api/partnerships",async(req,res)=>{try{await authorizeDashboardStaff(req.query.guildId,req.session.discordUserId||"");const items=Object.values(client.dashboardPartnerships()).filter(p=>!p.guildId||p.guildId===req.query.guildId).map(p=>({serverName:p.serverName||"Unnamed",status:p.status||"pending",invite:p.invite||""}));res.json({items});}catch(e){res.status(400).json({error:e.message||"Could not load applications."});}});
  const port = Number(DASHBOARD_PORT || process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => console.log("Owner dashboard listening on port " + port + "."));
}
function forumChannelType() { return 15; }
module.exports = { startDashboard };
