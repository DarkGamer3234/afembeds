const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const DASHBOARD_USERS_FILE = path.join(__dirname, "dashboard-users.json");
const DASHBOARD_PERMISSIONS = ["embeds","messages","moderation","giveaways","tickets","dms","settings"];

const PAGE = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#111318"><title>Altarfall • Control Centre</title>
<style>
:root{color-scheme:dark;--bg:#101116;--surface:#181a21;--surface2:#20232c;--line:#303440;--orange:#ff9417;--orange2:#ffb04d;--text:#f5f5f7;--muted:#a3a8b4;--green:#6bd49b;--red:#ff7777}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif}button,input,textarea,select{font:inherit}button{border:0;border-radius:9px;padding:11px 15px;background:var(--orange);color:#171717;font-weight:750;cursor:pointer;transition:.15s}button:hover{filter:brightness(1.08);transform:translateY(-1px)}button:disabled{opacity:.5;cursor:not-allowed;transform:none}.secondary{background:#303541;color:var(--text)}.danger{background:#6d3036;color:#fff}.quiet{background:transparent;border:1px solid var(--line);color:var(--text)}header{height:68px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 26px;background:#14161c;position:sticky;top:0;z-index:5}.brand{display:flex;align-items:center;gap:12px;font-size:16px;font-weight:850;letter-spacing:.2px}.brandmark{width:36px;height:36px;border-radius:11px;background:linear-gradient(135deg,#ffb34d,#f47700);display:grid;place-items:center;color:#171717;font-size:20px}.topright{display:flex;align-items:center;gap:12px}.pill{border:1px solid var(--line);background:var(--surface2);border-radius:99px;padding:7px 11px;color:var(--muted);font-size:12px}.layout{display:grid;grid-template-columns:228px minmax(0,1fr);min-height:calc(100vh - 68px)}aside{border-right:1px solid var(--line);padding:22px 14px;background:#14161c}.navlabel{font-size:10px;text-transform:uppercase;letter-spacing:1.4px;color:#737987;font-weight:800;padding:12px 12px 8px}.navbtn{width:100%;display:flex;gap:12px;align-items:center;text-align:left;background:transparent;color:#c4c8d1;padding:11px 12px;margin:2px 0;font-weight:600;border:1px solid transparent}.navbtn .ico{width:20px;text-align:center;font-size:16px}.navbtn.active{background:#332516;border-color:#63401d;color:#ffb14c}.navbtn:hover{transform:none;background:#232630}.asidefoot{margin:28px 10px 0;padding-top:16px;border-top:1px solid var(--line);color:#777e8c;font-size:11px;line-height:1.6}main{width:100%;max-width:1450px;margin:0 auto;padding:30px clamp(18px,3vw,42px) 60px}.pagehead{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:22px}.eyebrow{color:var(--orange2);font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px}.pagehead h1{font-size:27px;letter-spacing:-.7px;margin:5px 0 7px}.sub{color:var(--muted);margin:0;line-height:1.55}.view{display:none}.view.active{display:block}.card{background:var(--surface);border:1px solid var(--line);border-radius:15px;padding:20px;min-width:0}.card h2{font-size:15px;margin:0 0 16px}.card h3{font-size:13px;margin:0 0 12px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:18px}.stat{background:linear-gradient(145deg,#20232b,#181a20);border:1px solid var(--line);border-radius:14px;padding:17px}.stat small{color:var(--muted)}.stat strong{display:block;font-size:23px;margin-top:7px}.field{margin:12px 0}.field label{display:block;color:#b5bac5;font-size:12px;margin-bottom:7px;font-weight:650}input,textarea,select{width:100%;border:1px solid #3a3f4b;border-radius:9px;background:#111319;color:var(--text);padding:11px 12px;outline:none}input:focus,textarea:focus,select:focus{border-color:var(--orange);box-shadow:0 0 0 3px #ff94171c}textarea{min-height:150px;resize:vertical;font-family:ui-monospace,SFMono-Regular,monospace;font-size:12px;line-height:1.55}textarea.short{min-height:90px}button.full{width:100%;margin-top:8px}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.row>*{flex:1}.muted{color:var(--muted)}.hint{font-size:11px;color:#858b98;line-height:1.5}.divider{border:0;border-top:1px solid var(--line);margin:18px 0}#notice{position:fixed;bottom:18px;right:18px;z-index:10;max-width:min(440px,calc(100vw - 36px));background:#242832;border:1px solid #444b59;border-radius:12px;padding:13px 16px;box-shadow:0 12px 40px #0008;display:none;white-space:pre-wrap}#notice.show{display:block}.statusdot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--green);margin-right:7px}.listbox{background:#111319;border:1px solid var(--line);border-radius:10px;padding:12px;min-height:55px;white-space:pre-wrap;line-height:1.6;color:#c5cad3;max-height:260px;overflow:auto}.actionbar{display:flex;gap:9px;flex-wrap:wrap;margin-top:14px}.actionbar button{margin:0}.loginwrap{max-width:460px;margin:8vh auto;padding:20px}.loginbox{padding:30px}.loginbox h1{font-size:24px;margin:5px 0 8px}.loginlogo{width:48px;height:48px;font-size:26px;margin-bottom:20px}.chatbox{height:330px;overflow:auto;background:#111319;border:1px solid var(--line);border-radius:10px;padding:13px}.chatmsg{padding:9px 2px;border-bottom:1px solid #292d36}.chatmsg strong{color:#ffb14c}.chatmsg small{float:right;color:#858b98}.hidden{display:none!important}@media(max-width:850px){.layout{grid-template-columns:1fr}aside{position:sticky;top:68px;z-index:4;border-right:0;border-bottom:1px solid var(--line);padding:8px;display:flex;overflow-x:auto;gap:4px}.navlabel,.asidefoot{display:none}.navbtn{width:auto;white-space:nowrap;padding:9px 12px}.navbtn .ico{display:none}main{padding-top:22px}}@media(max-width:620px){header{padding:0 14px}.brand span:last-child{font-size:14px}.pill{display:none}.grid,.stats{grid-template-columns:1fr}.pagehead{display:block}.pagehead h1{font-size:23px}.card{padding:16px}.loginbox{padding:22px}}

.portalwrap{max-width:1120px;margin:28px auto;padding:0 18px 50px}.portalhead{display:flex;align-items:center;justify-content:space-between;gap:15px;margin-bottom:20px}.portalgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.portalitem{padding:13px 0;border-bottom:1px solid var(--line)}.portalitem:last-child{border:0}.rolechip{display:inline-block;padding:6px 9px;border-radius:7px;background:#302719;color:#ffb14c;margin:4px 4px 0 0;font-size:12px}.portalempty{color:var(--muted);padding:15px 0}.portalann{white-space:pre-wrap;line-height:1.5;margin-top:6px;color:#d7d9df}.supportpanel{border:1px solid #68451f;background:#211a13;border-radius:12px;padding:15px;margin-top:14px}@media(max-width:700px){.portalgrid{grid-template-columns:1fr}.portalhead{align-items:flex-start;flex-direction:column}}
</style>
</head>
<body>
<header><div class="brand"><div class="brandmark">✦</div><span>ALTARFALL <span style="color:#ffad42">CONTROL CENTRE</span></span></div><div class="topright"><span class="pill" id="topStatus">Connecting…</span><button class="quiet hidden" id="logout" onclick="logout()">Log out</button></div></header>
<section id="login" class="loginwrap"><div class="card loginbox"><div class="brandmark loginlogo">✦</div><div class="eyebrow">Owner access</div><h1>Welcome back.</h1><p class="sub">Sign in to manage your Altarfall Discord server and bot.</p><div class="field"><label>Username</label><input id="username" autocomplete="username"></div><div class="field"><label>Password</label><input id="password" type="password" autocomplete="current-password" onkeydown="if(event.key==='Enter')login()"></div><button class="full" onclick="login()">Sign in to dashboard</button><p id="loginNotice" class="hint"></p><hr class="divider"><h3>Altarfall member area</h3><p class="hint">Sign in with Discord to view announcements, your roles, giveaways and support tickets, and contact staff.</p><a href="/auth/discord" style="color:#ffb14c;font-weight:700">Open member area with Discord →</a></div></section>
<section id="memberPortal" class="portalwrap hidden">
<div class="portalhead"><div><div class="eyebrow">Altarfall community</div><h1 style="margin:5px 0">Member area</h1><p id="portalIdentity" class="sub">Loading your server profile…</p></div><button class="secondary" onclick="memberLogout()">Sign out</button></div>
<div class="portalgrid">
<div class="card"><h2>📢 Latest announcements</h2><div id="portalAnnouncements" class="muted">Loading announcements…</div></div>
<div class="card"><h2>🏷️ Your server roles</h2><div id="portalRoles" class="muted">Loading roles…</div></div>
<div class="card"><h2>🎉 Giveaways you've entered</h2><div id="portalGiveaways" class="muted">Loading giveaways…</div></div>
<div class="card"><h2>🎫 Your support tickets</h2><div id="portalTickets" class="muted">Loading tickets…</div><button class="secondary" onclick="loadMemberPortal()">Refresh</button></div>
</div>
<div class="card" style="margin-top:16px"><h2>💬 Support centre</h2><p class="sub">Need help? Send a message to the Altarfall staff team and we'll open a private support ticket for you.</p>
<div class="supportpanel"><div class="field"><label>What do you need help with?</label><input id="supportSubject" maxlength="100" placeholder="e.g. I need help with my account"></div><div class="field"><label>Message</label><textarea id="supportMessage" class="short" maxlength="1800" placeholder="Explain what happened and how we can help…"></textarea></div><button onclick="openWebsiteTicket()">Open support ticket</button><p class="hint" id="supportNotice"></p></div></div>
<div class="card" style="margin-top:16px"><h2>Community chat</h2><div id="chatIdentity" class="muted"></div><div id="chatMessages" class="chatbox"></div><div class="field"><label>Message</label><textarea id="chatInput" class="short" maxlength="1200"></textarea></div><button onclick="sendChat()">Send message</button></div>
</section>
<section id="communityChat" class="loginwrap hidden"><div class="card"><h2>Altarfall community chat</h2><p id="chatIdentity" class="muted"></p><div id="chatMessages" class="chatbox"></div><div class="field"><label>Message</label><textarea id="chatInput" class="short" maxlength="1200"></textarea></div><button onclick="sendChat()">Send message</button><button class="secondary" onclick="chatLogout()">Sign out of chat</button></div></section>
<div id="app" class="layout hidden">
<aside>
<div class="navlabel">Workspace</div>
<button class="navbtn active" data-view="overview" onclick="navigate('overview')"><span class="ico">▦</span>Overview</button>
<button class="navbtn" data-view="embeds" data-permission="embeds" onclick="navigate('embeds')"><span class="ico">✉</span>Embed studio</button>
<button class="navbtn" data-view="messages" data-permission="messages" onclick="navigate('messages')"><span class="ico">↗</span>Messages & polls</button>
<div class="navlabel">Server tools</div>
<button class="navbtn" data-view="moderation" data-permission="moderation" onclick="navigate('moderation')"><span class="ico">⚖</span>Moderation</button>
<button class="navbtn" data-view="giveaways" data-permission="giveaways" onclick="navigate('giveaways')"><span class="ico">🎉</span>Giveaways</button>
<button class="navbtn" data-view="tickets" data-permission="tickets" onclick="navigate('tickets')"><span class="ico">▤</span>Tickets & partners</button>
<button class="navbtn" data-view="dms" data-permission="dms" onclick="navigate('dms')"><span class="ico">✉</span>DM inbox</button>
<button class="navbtn" data-view="settings" data-permission="settings" onclick="navigate('settings')"><span class="ico">⚙</span>Settings</button>
<button class="navbtn hidden" id="accountsNav" data-view="accounts" onclick="navigate('accounts')"><span class="ico">♙</span>Dashboard accounts</button>
<div class="asidefoot">Altarfall Embeds<br>Dashboard • Private access</div>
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
<section class="view" id="view-tickets"><div class="pagehead"><div><div class="eyebrow">Community management</div><h1>Tickets & partnerships</h1><p class="sub">Read ticket conversations and review partnership applications from the dashboard.</p></div></div><div class="grid"><div class="card"><h2>Open tickets</h2><button class="secondary" onclick="loadTickets()">Refresh tickets</button><div id="tickets" class="listbox" style="margin-top:12px">Press refresh to load tickets.</div></div><div class="card"><h2>Ticket conversation</h2><div id="ticketTranscript" class="listbox" style="min-height:160px">Select a ticket to read its messages.</div><div id="ticketActions" style="margin-top:10px"></div></div><div class="card"><h2>Partnership applications</h2><button class="secondary" onclick="loadPartners()">Refresh applications</button><div id="partners" class="listbox" style="margin-top:12px">Press refresh to load applications.</div></div></div></section>
<section class="view" id="view-dms"><div class="pagehead"><div><div class="eyebrow">Private messages</div><h1>DM inbox</h1><p class="sub">Read messages sent directly to Rux and reply privately. Messages are stored from the time this feature is deployed.</p></div><button class="secondary" onclick="loadDmInbox()">Refresh inbox</button></div><div class="grid"><div class="card"><h2>Conversations</h2><input id="dmSearch" placeholder="Search usernames or user IDs" oninput="filterDmInbox()" style="margin-bottom:10px"><div id="dmConversations" class="listbox">No conversations loaded.</div></div><div class="card"><h2 id="dmConversationTitle">Conversation</h2><div id="dmTranscript" class="listbox" style="min-height:220px;max-height:520px;overflow:auto">Select a conversation to read messages.</div><div class="field" style="margin-top:12px"><label>Reply to member</label><textarea id="dmReply" rows="3" maxlength="1900" placeholder="Write a private reply…"></textarea></div><button onclick="sendDmReply()">Send reply</button></div></div></section>
<section class="view" id="view-settings"><div class="pagehead"><div><div class="eyebrow">Configuration</div><h1>Server settings</h1><p class="sub">Configure panel destinations and staff options for the selected server.</p></div></div><div class="card" style="max-width:850px"><h2>Panel configuration</h2><div class="grid"><div class="field"><label>Partnership panel channel ID</label><input id="partnerChannel"></div><div class="field"><label>Partnership announcement channel ID</label><input id="partnerAnnouncementChannel" placeholder="Where accepted partners are announced"></div><div class="field"><label>Ticket panel channel ID</label><input id="ticketChannel"></div><div class="field"><label>Application review channel ID</label><input id="reviewChannel"></div><div class="field"><label>Staff role ID</label><input id="staffRole"></div><div class="field"><label>Partnership ticket ping user ID</label><input id="pingUser"></div><div class="field"><label>Level-up announcement channel ID (blank = current channel)</label><input id="xpChannel" placeholder="Discord channel ID"></div><div class="field"><label>Level-up announcements</label><select id="xpAnnouncements"><option value="true">Enabled</option><option value="false">Disabled</option></select></div><div class="field"><label>Welcome channel ID</label><input id="welcomeChannel"></div><div class="field"><label>Welcome message</label><input id="welcomeMessage" placeholder="Welcome {user} to {server}!"></div><div class="field"><label>Goodbye channel ID</label><input id="goodbyeChannel"></div><div class="field"><label>Goodbye message</label><input id="goodbyeMessage" placeholder="{username} has left {server}."></div><div class="field"><label>Automatic role ID</label><input id="autoRole"></div><div class="field"><label>Suggestions channel ID</label><input id="suggestionChannel"></div><div class="field"><label>Starboard channel ID</label><input id="starboardChannel"></div><div class="field"><label>Starboard threshold</label><input id="starboardThreshold" type="number" min="1" max="20" value="3"></div><div class="field"><label>Server event log channel ID</label><input id="eventLogChannel"></div></div><button onclick="saveSettings()">Save settings</button><p class="hint">Placeholders: welcome messages support {user}, {username}, {server}, {memberCount}. You can also configure reaction roles, level rewards and reminders with their slash commands.</p><hr class="divider"><h2>Post panels</h2><div class="actionbar"><button class="secondary" onclick="postPanel('partner')">Post partnership panel</button><button class="secondary" onclick="postPanel('ticket')">Post ticket panel</button></div></div></section>
<section class="view" id="view-accounts"><div class="pagehead"><div><div class="eyebrow">Owner tools</div><h1>Dashboard accounts</h1><p class="sub">Create staff logins and choose which dashboard tools each person can use.</p></div></div>
<div class="grid"><div class="card"><h2>Create account</h2><div class="field"><label>Username</label><input id="newAccountUsername" minlength="3" maxlength="32" placeholder="e.g. moderator1"></div><div class="field"><label>Temporary password</label><input id="newAccountPassword" type="password" minlength="10" maxlength="128" placeholder="At least 10 characters"></div><h3>Permissions</h3><div class="field"><label><input type="checkbox" id="permEmbeds" style="width:auto"> Embed studio</label></div><div class="field"><label><input type="checkbox" id="permMessages" style="width:auto"> Messages & polls (includes bulk DMs)</label></div><div class="field"><label><input type="checkbox" id="permModeration" style="width:auto"> Moderation</label></div><div class="field"><label><input type="checkbox" id="permGiveaways" style="width:auto"> Giveaways</label></div><div class="field"><label><input type="checkbox" id="permTickets" style="width:auto"> Tickets & partnerships</label></div><div class="field"><label><input type="checkbox" id="permDms" style="width:auto"> DM inbox (read and reply)</label></div><div class="field"><label><input type="checkbox" id="permSettings" style="width:auto"> Server settings</label></div><button onclick="createDashboardAccount()">Create account</button><p class="hint">Only the main owner login can manage accounts. Staff accounts cannot create or remove other logins.</p></div>
<div class="card"><h2>Existing staff accounts</h2><button class="secondary" onclick="loadDashboardAccounts()">Refresh accounts</button><div id="dashboardAccounts" class="listbox" style="margin-top:12px">No accounts loaded.</div></div></div></section>
<div class="card" style="margin-top:18px"><h2>Activity result</h2><div id="result" class="muted">Ready.</div></div>
</main></div><div id="notice"></div>
<script>
const $=id=>document.getElementById(id);
let activeGuildName='';
let dashboardPerms={};
let dashboardIsOwner=false;
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function api(url,opts={}){const r=await fetch(url,{...opts,headers:{'Content-Type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>({error:'The server returned an invalid response.'}));if(!r.ok)throw Error(d.error||'Request failed ('+r.status+').');return d}
function note(s){$('result').textContent=s;$('notice').textContent=s;$('notice').classList.add('show');clearTimeout(window.noticeTimer);window.noticeTimer=setTimeout(()=>$('notice').classList.remove('show'),4500)}
function navigate(name){const nav=document.querySelector('.navbtn[data-view="'+name+'"]');if(name!=='overview'&&name!=='accounts'&&nav?.classList.contains('hidden'))return;if(name==='accounts'&&!dashboardIsOwner)return;document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id==='view-'+name));document.querySelectorAll('.navbtn').forEach(x=>x.classList.toggle('active',x.dataset.view===name));window.scrollTo({top:0,behavior:'smooth'});if(name==='tickets'){loadTickets().catch(e=>note(e.message));loadPartners().catch(e=>note(e.message))}if(name==='dms')loadDmInbox().catch(e=>note(e.message));if(name==='accounts')loadDashboardAccounts().catch(e=>note(e.message))}
async function login(){try{$('loginNotice').textContent='Signing in…';await api('/api/login',{method:'POST',body:JSON.stringify({username:$('username').value,password:$('password').value})});await showApp()}catch(e){$('loginNotice').textContent=e.message}}
async function logout(){await api('/api/logout',{method:'POST',body:'{}'}).catch(()=>{});$('app').classList.add('hidden');$('login').classList.remove('hidden');$('logout').classList.add('hidden');$('topStatus').textContent='Signed out'}
async function showApp(){const me=await api('/api/me');dashboardPerms=me.permissions||{};dashboardIsOwner=!!me.isOwner;document.querySelectorAll('[data-permission]').forEach(x=>x.classList.toggle('hidden',!dashboardPerms[x.dataset.permission]&&!dashboardIsOwner));$('accountsNav').classList.toggle('hidden',!dashboardIsOwner);const d=await api('/api/status');$('login').classList.add('hidden');$('communityChat').classList.add('hidden');$('app').classList.remove('hidden');$('logout').classList.remove('hidden');$('status').innerHTML='<span class="statusdot"></span>'+esc(d.user)+' • Signed in as '+esc(me.username);$('statBot').textContent='Online';$('topStatus').textContent='● Bot online';$('statGuilds').textContent=String(d.guildCount);const g=await api('/api/guilds');$('guild').innerHTML=g.guilds.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');if(!g.guilds.length)throw Error('The bot is not in any servers it can access.');await loadChannels();$('statCurrent').textContent=$('guild').selectedOptions[0]?.textContent||'Selected server'}
async function loadChannels(){const id=$('guild').value;if(!id)return;const d=await api('/api/guilds/'+encodeURIComponent(id)+'/channels');$('channel').innerHTML=d.channels.map(x=>'<option value="'+esc(x.id)+'">#'+esc(x.name)+'</option>').join('');if(!dashboardIsOwner&&!dashboardPerms.settings)return;const cfg=await api('/api/settings/'+encodeURIComponent(id));$('partnerChannel').value=cfg.partnerPanelChannelId||'';$('partnerAnnouncementChannel').value=cfg.partnerAnnouncementChannelId||'';$('ticketChannel').value=cfg.ticketPanelChannelId||'';$('reviewChannel').value=cfg.reviewChannelId||'';$('staffRole').value=cfg.staffRoleId||'';$('pingUser').value=cfg.partnerPingUserId||'';$('xpChannel').value=cfg.levelUpChannelId||'';$('xpAnnouncements').value=cfg.levelUpAnnouncements===false?'false':'true';$('welcomeChannel').value=cfg.welcomeChannelId||'';$('welcomeMessage').value=cfg.welcomeMessage||'';$('goodbyeChannel').value=cfg.goodbyeChannelId||'';$('goodbyeMessage').value=cfg.goodbyeMessage||'';$('autoRole').value=cfg.autoRoleId||'';$('suggestionChannel').value=cfg.suggestionChannelId||'';$('starboardChannel').value=cfg.starboardChannelId||'';$('starboardThreshold').value=cfg.starboardThreshold||3;$('eventLogChannel').value=cfg.eventLogChannelId||'';$('statCurrent').textContent=$('guild').selectedOptions[0]?.textContent||'Selected server'}
$('guild').addEventListener('change',()=>loadChannels().catch(e=>note(e.message)));
async function sendEmbed(){try{const h=$('color').value.replace('#','');if(!/^[0-9a-f]{6}$/i.test(h))throw Error('Enter a six-digit hex colour.');if(!$('title').value.trim()&&!$('description').value.trim())throw Error('Add a title or description.');await api('/api/send',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,payload:{embeds:[{title:$('title').value,description:$('description').value,color:parseInt(h,16)}]}})});note('Embed sent successfully.')}catch(e){note(e.message)}}
async function sendJson(){try{const payload=JSON.parse($('json').value);await api('/api/send',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,payload})});note('Custom JSON sent successfully.')}catch(e){note(e.message)}}
async function sendDm(){try{const type=$('dmType').value,targetId=$('dmTarget').value.trim(),message=$('dmMessage').value;if(!message.trim())throw Error('Enter a message.');if(type!=='everyone'&&!/^\d{17,20}$/.test(targetId))throw Error('Enter a valid Discord ID.');if(!confirm('Send this message to '+type+'?'))return;const d=await api('/api/dm',{method:'POST',body:JSON.stringify({guildId:$('guild').value,type,targetId,message})});note('DMs sent: '+d.sent+' • Failed: '+d.failed)}catch(e){note(e.message)}}
async function postContent(){try{const d=await api('/api/post-content',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId:$('channel').value,type:$('postType').value,title:$('postTitle').value,message:$('postBody').value})});note(d.message)}catch(e){note(e.message)}}
async function moderate(){try{const body={guildId:$('guild').value,userId:$('modUser').value.trim(),action:$('modAction').value,duration:$('modDuration').value,reason:$('modReason').value};if(!body.userId)throw Error('Enter a member ID.');if(!confirm('Confirm '+body.action+' for '+body.userId+'?'))return;const d=await api('/api/moderate',{method:'POST',body:JSON.stringify(body)});note(d.message)}catch(e){note(e.message)}}
async function createGiveaway(){try{const body={guildId:$('guild').value,channelId:$('channel').value,prize:$('givePrize').value,duration:$('giveDuration').value,winners:Number($('giveWinners').value)};const d=await api('/api/giveaway',{method:'POST',body:JSON.stringify(body)});note(d.message)}catch(e){note(e.message)}}
async function saveSettings(){try{const body={guildId:$('guild').value,partnerPanelChannelId:$('partnerChannel').value,partnerAnnouncementChannelId:$('partnerAnnouncementChannel').value,ticketPanelChannelId:$('ticketChannel').value,reviewChannelId:$('reviewChannel').value,staffRoleId:$('staffRole').value,partnerPingUserId:$('pingUser').value,levelUpChannelId:$('xpChannel').value,levelUpAnnouncements:$('xpAnnouncements').value==='true',welcomeChannelId:$('welcomeChannel').value,welcomeMessage:$('welcomeMessage').value,goodbyeChannelId:$('goodbyeChannel').value,goodbyeMessage:$('goodbyeMessage').value,autoRoleId:$('autoRole').value,suggestionChannelId:$('suggestionChannel').value,starboardChannelId:$('starboardChannel').value,starboardThreshold:Number($('starboardThreshold').value),eventLogChannelId:$('eventLogChannel').value};await api('/api/settings',{method:'POST',body:JSON.stringify(body)});note('Settings saved.')}catch(e){note(e.message)}}
async function postPanel(type){try{const d=await api('/api/panel',{method:'POST',body:JSON.stringify({guildId:$('guild').value,type})});note(d.message)}catch(e){note(e.message)}}
async function loadTickets(){try{const d=await api('/api/tickets?guildId='+encodeURIComponent($('guild').value));$('tickets').innerHTML=d.tickets.map(t=>'<div style="padding:10px 0;border-bottom:1px solid #303440"><strong>#'+esc(t.channelName)+'</strong><div class="hint">Opened by '+esc(t.username||t.userId)+'</div><button class="secondary" style="margin-top:7px;padding:7px 10px" onclick="viewTicket(\''+esc(t.channelId)+'\')">View conversation</button></div>').join('')||'No open tickets.'}catch(e){$('tickets').textContent=e.message}}
async function viewTicket(channelId){try{const d=await api('/api/tickets/'+encodeURIComponent(channelId)+'?guildId='+encodeURIComponent($('guild').value));$('ticketTranscript').innerHTML=d.messages.map(m=>'<div style="padding:8px 0;border-bottom:1px solid #303440"><strong>'+esc(m.author)+'</strong><div class="hint">'+esc(new Date(m.createdAt).toLocaleString())+'</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(m.content||'[No text content]')+'</div>'+(m.attachments.length?'<div class="hint">'+m.attachments.map(a=>'<a href="'+esc(a.url)+'" target="_blank" rel="noopener">'+esc(a.name||'Attachment')+'</a>').join(' • ')+'</div>':'')+'</div>').join('')||'No messages found.';$('ticketActions').innerHTML='<button class="danger" onclick="closeTicket(\''+esc(channelId)+'\')">Close ticket</button>'}catch(e){$('ticketTranscript').textContent=e.message;$('ticketActions').textContent=''}}
async function closeTicket(channelId){if(!confirm('Close and delete this ticket channel?'))return;try{await api('/api/tickets/close',{method:'POST',body:JSON.stringify({guildId:$('guild').value,channelId})});$('ticketTranscript').textContent='Ticket closed.';$('ticketActions').textContent='';await loadTickets()}catch(e){note(e.message)}}
let dmInboxCache=[];
let selectedDmUserId="";
async function loadDmInbox(){try{const d=await api('/api/dms');dmInboxCache=d.conversations||[];filterDmInbox()}catch(e){$('dmConversations').textContent=e.message}}
function filterDmInbox(){const q=($('dmSearch')?.value||'').toLowerCase();const rows=dmInboxCache.filter(c=>(c.username||'').toLowerCase().includes(q)||c.userId.includes(q));$('dmConversations').innerHTML=rows.map(c=>'<div style="padding:10px 0;border-bottom:1px solid #303440"><strong>'+esc(c.username)+'</strong><div class="hint">'+esc(c.userId)+' • '+esc(c.messageCount+' messages')+'</div><div class="hint">'+esc(c.lastMessage||'No message text')+'</div><button class="secondary" style="margin-top:7px;padding:7px 10px" onclick="viewDmConversation(\''+esc(c.userId)+'\')">Open conversation</button></div>').join('')||'No DM conversations have been recorded yet.'}
async function viewDmConversation(userId){try{const d=await api('/api/dms/'+encodeURIComponent(userId));selectedDmUserId=userId;$('dmConversationTitle').textContent=d.username+' • '+userId;$('dmTranscript').innerHTML=d.messages.map(m=>'<div style="padding:9px 0;border-bottom:1px solid #303440"><strong>'+(m.direction==='out'?'Rux / staff':esc(d.username))+'</strong><div class="hint">'+esc(new Date(m.createdAt).toLocaleString())+'</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(m.content||'[Attachment or embed]')+'</div>'+(m.attachments?.length?'<div class="hint">'+m.attachments.map(a=>'<a href="'+esc(a.url)+'" target="_blank" rel="noopener">'+esc(a.name||'Attachment')+'</a>').join(' • ')+'</div>':'')+'</div>').join('')||'No messages recorded.';$('dmTranscript').scrollTop=$('dmTranscript').scrollHeight}catch(e){note(e.message)}}
async function sendDmReply(){const content=$('dmReply').value.trim();if(!selectedDmUserId||!content)return;try{await api('/api/dms/reply',{method:'POST',body:JSON.stringify({userId:selectedDmUserId,content})});$('dmReply').value='';await viewDmConversation(selectedDmUserId);await loadDmInbox();note('Private reply sent.')}catch(e){note(e.message)}}
async function loadPartners(){try{const d=await api('/api/partnerships?guildId='+encodeURIComponent($('guild').value));$('partners').innerHTML=d.items.map(p=>'<div style="padding:10px 0;border-bottom:1px solid #303440"><strong>'+esc(p.serverName)+'</strong><div class="hint">'+esc(p.status)+' • Applicant: '+esc(p.applicant||'Unknown')+'</div><div>'+esc(p.description||'No description supplied')+'</div>'+(p.invite?'<div><a href="'+esc(p.invite)+'" target="_blank" rel="noopener">Open invite ↗</a></div>':'')+(p.status==='pending'?'<button style="margin-top:7px" onclick="acceptPartner(\''+esc(p.id)+'\')">Accept & announce</button><button class="danger" style="margin:7px 0 0 6px" onclick="declinePartner(\''+esc(p.id)+'\')">Decline</button>':'')+'</div>').join('')||'No applications.'}catch(e){$('partners').textContent=e.message}}
async function acceptPartner(id){if(!confirm('Accept this application and publish the partnership announcement?'))return;try{const d=await api('/api/partnerships/accept',{method:'POST',body:JSON.stringify({guildId:$('guild').value,id})});note(d.message);await loadPartners()}catch(e){note(e.message)}}
async function declinePartner(id){if(!confirm('Decline this partnership application?'))return;try{const d=await api('/api/partnerships/decline',{method:'POST',body:JSON.stringify({guildId:$('guild').value,id})});note(d.message);await loadPartners()}catch(e){note(e.message)}}
async function createDashboardAccount(){try{const permissions={embeds:$('permEmbeds').checked,messages:$('permMessages').checked,moderation:$('permModeration').checked,giveaways:$('permGiveaways').checked,tickets:$('permTickets').checked,dms:$('permDms').checked,settings:$('permSettings').checked};const body={username:$('newAccountUsername').value.trim(),password:$('newAccountPassword').value,permissions};const d=await api('/api/accounts',{method:'POST',body:JSON.stringify(body)});$('newAccountUsername').value='';$('newAccountPassword').value='';for(const id of ['permEmbeds','permMessages','permModeration','permGiveaways','permTickets','permDms','permSettings'])$(id).checked=false;note(d.message);await loadDashboardAccounts()}catch(e){note(e.message)}}
async function loadDashboardAccounts(){try{const d=await api('/api/accounts');$('dashboardAccounts').innerHTML=d.accounts.map(a=>'<div style="padding:9px 0;border-bottom:1px solid #303440"><strong>'+esc(a.username)+'</strong><div class="hint">'+esc(a.permissions.join(', ')||'No permissions')+'</div><button class="danger" style="margin-top:7px;padding:7px 10px" onclick="deleteDashboardAccount(\''+esc(a.username)+'\')">Delete account</button></div>').join('')||'No staff accounts created yet.'}catch(e){$('dashboardAccounts').textContent=e.message}}
async function deleteDashboardAccount(username){if(!confirm('Delete dashboard account '+username+'? Their current sessions will be invalidated.'))return;try{const d=await api('/api/accounts/delete',{method:'POST',body:JSON.stringify({username})});note(d.message);await loadDashboardAccounts()}catch(e){note(e.message)}}
let chatPoll=null;
async function initPortal(){try{const me=await api('/api/chat/me');$('login').classList.add('hidden');$('memberPortal').classList.remove('hidden');$('chatIdentity').textContent='Signed in as '+me.username+' • Discord verified';await loadMemberPortal();await refreshChat();chatPoll=setInterval(()=>{refreshChat().catch(()=>{})},7000)}catch(e){$('loginNotice').textContent=e.message}}
async function loadMemberPortal(){try{const d=await api('/api/member/portal');$('portalIdentity').textContent=d.username+' • '+d.guildName;
$('portalRoles').innerHTML=d.roles.map(r=>'<span class="rolechip" style="border:1px solid '+(r.color&&r.color!=='#000000'?r.color:'#454955')+'">'+esc(r.name)+'</span>').join('')||'<div class="portalempty">You have no additional roles.</div>';
$('portalAnnouncements').innerHTML=d.announcements.map(a=>'<div class="portalitem"><div class="hint">#'+esc(a.channel)+' • '+esc(new Date(a.time).toLocaleString())+'</div><strong>'+esc(a.title||'Announcement')+'</strong><div class="portalann">'+esc(a.content).slice(0,1600)+'</div>'+(a.url?'<a href="'+esc(a.url)+'" target="_blank" rel="noopener" style="color:#ffb14c">Open in Discord ↗</a>':'')+'</div>').join('')||'<div class="portalempty">No recent announcements were found.</div>';
$('portalGiveaways').innerHTML=d.giveaways.map(g=>'<div class="portalitem"><strong>'+esc(g.prize||'Giveaway')+'</strong><div class="hint">'+(g.ended?(g.winners?'You won!':'Ended'):'Entered • Ends '+(g.endsAt?new Date(g.endsAt).toLocaleString():'soon'))+'</div></div>').join('')||'<div class="portalempty">You have not entered any giveaways yet.</div>';
$('portalTickets').innerHTML=d.tickets.map(t=>'<div class="portalitem"><strong>'+esc(t.channelName)+'</strong><div class="hint">'+(t.closed?'Closed':'Open')+'</div></div>').join('')||'<div class="portalempty">You have no support tickets yet.</div>';
}catch(e){$('portalIdentity').textContent=e.message}}
async function openWebsiteTicket(){try{$('supportNotice').textContent='Opening your ticket…';const d=await api('/api/member/support',{method:'POST',body:JSON.stringify({subject:$('supportSubject').value.trim(),message:$('supportMessage').value.trim()})});$('supportNotice').textContent=d.message;$('supportSubject').value='';$('supportMessage').value='';await loadMemberPortal()}catch(e){$('supportNotice').textContent=e.message}}
async function memberLogout(){await chatLogout()}

async function initChat(){try{const me=await api('/api/chat/me');$('login').classList.add('hidden');$('communityChat').classList.remove('hidden');$('chatIdentity').textContent='Signed in as '+me.username+' • Verified Discord member';await refreshChat();chatPoll=setInterval(()=>refreshChat().catch(()=>{}),5000)}catch(e){}}
async function refreshChat(){const d=await api('/api/chat/messages');$('chatMessages').innerHTML=d.messages.map(m=>'<div class="chatmsg"><strong>'+esc(m.author)+'</strong><small>'+esc(m.time)+'</small><div>'+esc(m.content)+'</div></div>').join('')||'<span class="muted">No messages yet.</span>';$('chatMessages').scrollTop=$('chatMessages').scrollHeight}
async function sendChat(){try{const content=$('chatInput').value.trim();if(!content)return;await api('/api/chat/messages',{method:'POST',body:JSON.stringify({content})});$('chatInput').value='';await refreshChat()}catch(e){alert(e.message)}}
async function chatLogout(){await api('/api/chat/logout',{method:'POST',body:'{}'}).catch(()=>{});if(chatPoll)clearInterval(chatPoll);$('memberPortal').classList.add('hidden');$('communityChat').classList.add('hidden');$('login').classList.remove('hidden')}
if(new URLSearchParams(location.search).get('portal')==='1'||new URLSearchParams(location.search).get('chat')==='1')initPortal();
(async()=>{try{await showApp()}catch(e){if(e.message!=='Authentication required')$('loginNotice').textContent=e.message}})();
</script></body></html>`;

function startDashboard(client, validatePayload) {
  const { DASHBOARD_USERNAME, DASHBOARD_PASSWORD_HASH, SESSION_SECRET, DASHBOARD_PORT } = process.env;
  let dashboardUsers=[];
  let dashboardUsersLoaded=false;
  async function loadDashboardUsers() {
    if(dashboardUsersLoaded)return;
    try { dashboardUsers=JSON.parse(await fs.readFile(DASHBOARD_USERS_FILE,"utf8")); if(!Array.isArray(dashboardUsers))dashboardUsers=[]; }
    catch(e){if(e.code!=="ENOENT")console.error("Could not load dashboard accounts:",e);dashboardUsers=[];}
    dashboardUsersLoaded=true;
  }
  async function saveDashboardUsers() {
    const tmp=DASHBOARD_USERS_FILE+".tmp";
    await fs.writeFile(tmp,JSON.stringify(dashboardUsers,null,2),{mode:0o600});
    await fs.rename(tmp,DASHBOARD_USERS_FILE);
  }
  const defaultPermissions=()=>Object.fromEntries(DASHBOARD_PERMISSIONS.map(p=>[p,false]));
  function cleanPermissions(input){const out=defaultPermissions();for(const p of DASHBOARD_PERMISSIONS)out[p]=input?.[p]===true;return out;}
  function requirePermission(permission){return(req,res,next)=>{const u=req.session.dashboardUser;if(u?.isOwner||u?.permissions?.[permission]===true)return next();return res.status(403).json({error:"Your dashboard account does not have permission to use this section."});};}
  function requireOwner(req,res,next){if(req.session.dashboardUser?.isOwner)return next();return res.status(403).json({error:"Only the main dashboard owner can manage accounts."});}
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
  app.post("/api/login", async (req,res)=>{
    const ip=req.ip||"unknown",now=Date.now();
    const recent=(attempts.get(ip)||[]).filter(t=>now-t<10*60*1000);
    if(recent.length>=8)return res.status(429).json({error:"Too many login attempts. Try again in 10 minutes."});
    const username=typeof req.body.username==="string"?req.body.username.trim():"";
    const password=typeof req.body.password==="string"?req.body.password:"";
    await loadDashboardUsers();
    let account=null,isOwner=false;
    if(username.toLowerCase()===DASHBOARD_USERNAME.toLowerCase()){
      if(await bcrypt.compare(password,DASHBOARD_PASSWORD_HASH).catch(()=>false)){account={username:DASHBOARD_USERNAME,permissions:Object.fromEntries(DASHBOARD_PERMISSIONS.map(p=>[p,true]))};isOwner=true;}
    } else {
      account=dashboardUsers.find(x=>x.username.toLowerCase()===username.toLowerCase())||null;
      if(!account||!(await bcrypt.compare(password,account.passwordHash).catch(()=>false)))account=null;
    }
    if(!account){recent.push(now);attempts.set(ip,recent);return res.status(401).json({error:"Incorrect username or password."});}
    attempts.delete(ip);
    req.session.authenticated=true;
    req.session.dashboardUser={username:account.username,isOwner,permissions:isOwner?account.permissions:cleanPermissions(account.permissions)};
    req.session.save(err=>err?res.status(500).json({error:"Could not create session."}):res.json({ok:true}));
  });
  app.use("/api",async(req,res,next)=>{
    if(req.path==="/login")return next();
    if(req.path.startsWith("/chat/")&&req.session?.discordChatUser)return next();
    if(!req.session?.authenticated)return res.status(401).json({error:"Authentication required"});
    const user=req.session.dashboardUser;
    if(!user?.isOwner){
      await loadDashboardUsers();
      const fresh=dashboardUsers.find(x=>x.username.toLowerCase()===String(user?.username||"").toLowerCase());
      if(!fresh){req.session.destroy(()=>{});return res.status(401).json({error:"This dashboard account has been removed."});}
      req.session.dashboardUser={username:fresh.username,isOwner:false,permissions:cleanPermissions(fresh.permissions)};
    }
    next();
  });
  app.get("/api/me",(req,res)=>res.json({username:req.session.dashboardUser.username,isOwner:!!req.session.dashboardUser.isOwner,permissions:req.session.dashboardUser.permissions||{}}));
  app.get("/api/accounts",requireOwner,async(req,res)=>{await loadDashboardUsers();res.json({accounts:dashboardUsers.map(u=>({username:u.username,permissions:DASHBOARD_PERMISSIONS.filter(p=>u.permissions?.[p])}))});});
  app.post("/api/accounts",requireOwner,async(req,res)=>{
    try{await loadDashboardUsers();const username=String(req.body?.username||"").trim(),password=String(req.body?.password||"");
      if(!/^[a-zA-Z0-9_.-]{3,32}$/.test(username))throw new Error("Username must be 3–32 characters and use only letters, numbers, dots, underscores or hyphens.");
      if(username.toLowerCase()===DASHBOARD_USERNAME.toLowerCase()||dashboardUsers.some(u=>u.username.toLowerCase()===username.toLowerCase()))throw new Error("That username is already in use.");
      if(password.length<10||password.length>128)throw new Error("Password must be between 10 and 128 characters.");
      dashboardUsers.push({username,passwordHash:await bcrypt.hash(password,12),permissions:cleanPermissions(req.body?.permissions),createdAt:Date.now()});
      await saveDashboardUsers();res.json({ok:true,message:"Dashboard account created for "+username+"."});
    }catch(e){res.status(400).json({error:e.message||"Could not create account."});}
  });
  app.post("/api/accounts/delete",requireOwner,async(req,res)=>{
    try{await loadDashboardUsers();const username=String(req.body?.username||""),before=dashboardUsers.length;
      dashboardUsers=dashboardUsers.filter(u=>u.username.toLowerCase()!==username.toLowerCase());
      if(dashboardUsers.length===before)throw new Error("Account not found.");
      await saveDashboardUsers();res.json({ok:true,message:"Dashboard account deleted. Its sessions will be rejected."});
    }catch(e){res.status(400).json({error:e.message||"Could not delete account."});}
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
      req.session.save(err=>{if(err)return res.status(500).send("Could not save your sign-in session.");res.redirect("/?portal=1");});
    }catch(e){res.status(400).send("Discord sign-in failed: "+String(e.message||e));}
  });
  app.get("/api/member/portal",async(req,res)=>{
    try{
      const user=req.session.discordChatUser;
      if(!user)return res.status(401).json({error:"Sign in with Discord first."});
      const guild=await client.guilds.fetch(chatGuildId);
      const member=await guild.members.fetch(user.id).catch(()=>null);
      if(!member)return res.status(403).json({error:"You must be a member of the Altarfall Discord server."});
      const channels=await guild.channels.fetch();
      const announcementChannels=[...channels.values()].filter(ch=>ch&&ch.isTextBased()&&(ch.type===5||/announcements?|news/i.test(ch.name||""))).slice(0,8);
      const announcements=[];
      for(const ch of announcementChannels){
        const messages=await ch.messages.fetch({limit:8}).catch(()=>null);
        if(!messages)continue;
        for(const m of messages.values()){
          if(m.author.bot||m.content||m.embeds.length)announcements.push({channel:ch.name,title:m.embeds[0]?.title||"",content:m.embeds[0]?.description||m.content||"",time:m.createdAt.toISOString(),url:m.url});
        }
      }
      announcements.sort((a,b)=>new Date(b.time)-new Date(a.time));
      const roles=[...member.roles.cache.values()].filter(r=>r.id!==guild.id).sort((a,b)=>b.position-a.position).map(r=>({name:r.name,color:r.hexColor}));
      const giveaways=Object.values(client.dashboardGiveaways?client.dashboardGiveaways():{}).filter(g=>g.guildId===guild.id&&(g.entries||[]).includes(user.id)).map(g=>({prize:g.prize,ended:!!g.ended,endsAt:g.endsAt,winners:(g.winners||[]).includes(user.id),channelId:g.channelId,messageId:g.messageId}));
      const tickets=[];
      for(const t of Object.values(client.dashboardTickets?client.dashboardTickets():{})){
        if(t.guildId!==guild.id||t.userId!==user.id)continue;
        const ch=await client.channels.fetch(t.channelId).catch(()=>null);
        tickets.push({channelName:ch?.name||"Ticket",channelId:t.channelId,closed:!!t.closed,createdAt:t.createdAt||null});
      }
      res.json({username:user.username,avatar:user.avatar,guildName:guild.name,roles,announcements:announcements.slice(0,20),giveaways,tickets});
    }catch(e){res.status(400).json({error:e.message||"Could not load your member area."});}
  });
  app.post("/api/member/support",async(req,res)=>{
    try{
      const user=req.session.discordChatUser;
      if(!user)return res.status(401).json({error:"Sign in with Discord first."});
      const subject=String(req.body?.subject||"").trim(),message=String(req.body?.message||"").trim();
      if(!subject||subject.length>100||!message||message.length>1800)throw new Error("Add a subject and a message (maximum 1,800 characters).");
      const guild=await client.guilds.fetch(chatGuildId);
      const member=await guild.members.fetch(user.id).catch(()=>null);
      if(!member)throw new Error("You must be a member of the Altarfall Discord server.");
      const config=client.dashboardGetSettings?client.dashboardGetSettings(guild.id):{};
      if(config.ticketsEnabled===false)throw new Error("Support tickets are currently disabled. Please contact staff in Discord.");
      const existing=Object.values(client.dashboardTickets?client.dashboardTickets():{}).find(t=>t.guildId===guild.id&&t.userId===user.id&&!t.closed);
      if(existing)throw new Error("You already have an open ticket: #"+existing.channelId+". Check the Your support tickets section.");
      const safe=String(member.user.username||"member").toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,30)||"member";
      const overwrites=[
        {id:guild.roles.everyone.id,deny:["ViewChannel"]},
        {id:user.id,allow:["ViewChannel","SendMessages","ReadMessageHistory","AttachFiles","EmbedLinks"]},
        {id:client.user.id,allow:["ViewChannel","SendMessages","ReadMessageHistory","ManageChannels"]}
      ];
      const staffRoleId=config.staffRoleId;
      if(staffRoleId&&guild.roles.cache.has(staffRoleId))overwrites.push({id:staffRoleId,allow:["ViewChannel","SendMessages","ReadMessageHistory","ManageMessages"]});
      const ticket=await guild.channels.create({name:"ticket-"+safe,type:0,parent:config.supportCategoryId||undefined,topic:"Website support ticket opened by "+member.user.tag+" ("+user.id+")",permissionOverwrites:overwrites});
      const recordId="web-"+Date.now()+"-"+user.id;
      client.dashboardTickets()[recordId]={guildId:guild.id,userId:user.id,channelId:ticket.id,closed:false,createdAt:Date.now(),source:"website"};
      if(client.dashboardSaveSettings)await client.dashboardSaveSettings();
      const ping=staffRoleId&&guild.roles.cache.has(staffRoleId)?" <@&"+staffRoleId+">":"";
      await ticket.send({content:"<@"+user.id+">"+ping,embeds:[{color:0xff9417,title:"Website support request: "+subject,description:message,footer:{text:"Opened from the Altarfall website"}}],allowedMentions:{users:[user.id],roles:staffRoleId?[staffRoleId]:[]}});
      res.json({ok:true,message:"Your support ticket has been opened: #"+ticket.name});
    }catch(e){res.status(400).json({error:e.message||"Could not open your support ticket."});}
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
  app.post("/api/send", requirePermission("embeds"), async (req, res) => {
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
  app.get("/api/settings/:guildId", requirePermission("settings"), async(req,res)=>{try{const cfg=client.dashboardGetSettings(req.params.guildId);const community=client.dashboardGetCommunitySettings?client.dashboardGetCommunitySettings(req.params.guildId):{};res.json({...cfg,...community});}catch(e){res.status(400).json({error:e.message});}});
  app.post("/api/dm",requirePermission("messages"),async(req,res)=>{
    try{
      const {guildId,type,targetId,message}=req.body||{};
      const guild=await authorizeDashboardStaff(guildId,req.session.discordUserId||"");
      if(!["user","role","everyone"].includes(type)||typeof message!=="string"||!message.trim()||message.length>1800)throw new Error("Invalid DM request.");
      const members=type==="user"?null:await guild.members.fetch();
      const users=type==="user"?[await client.users.fetch(targetId)]:[...members.values()].filter(m=>!m.user.bot&&(type==="everyone"||m.roles.cache.has(targetId))).map(m=>m.user);
      let sent=0,failed=0,skipped=0;
      for(const user of users){if(user.bot){skipped++;continue;}try{await user.send({content:message,allowedMentions:{parse:[]}});if(client.dashboardRecordDmMessage)await client.dashboardRecordDmMessage(user,{direction:"out",content:message,createdAt:Date.now()});sent++;}catch{failed++;}await new Promise(r=>setTimeout(r,1200));}
      res.json({ok:true,sent,failed,skipped});
    }catch(e){res.status(400).json({error:e.message||"DM delivery failed."});}
  });
  app.post("/api/post-content",requirePermission("messages"),async(req,res)=>{
    try{const {guildId,channelId,type,title,message}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const guild=await client.guilds.fetch(guildId),channel=await guild.channels.fetch(channelId);if(!channel?.isTextBased()||!channel.send)throw new Error("Invalid channel.");
      if(type==="announcement")await channel.send({embeds:[{color:0xff8c00,title:"📢 "+String(title||"Announcement").slice(0,256),description:String(message||"").slice(0,4000),footer:{text:"Altarfall • Official Announcement"},timestamp:new Date().toISOString()}]});
      else if(type==="poll"){const choices=String(message||"").split(",").map(x=>x.trim()).filter(Boolean);if(choices.length<2||choices.length>10)throw new Error("Poll needs 2–10 comma-separated choices.");const emojis=["1️⃣","2️⃣","3️⃣","4️⃣","5️⃣","6️⃣","7️⃣","8️⃣","9️⃣","🔟"];const m=await channel.send({embeds:[{color:0xff8c00,title:"📊 "+String(title||"Poll").slice(0,256),description:choices.map((c,i)=>emojis[i]+" "+c).join("\n"),footer:{text:"Altarfall Poll • Vote using reactions"}}]});for(let i=0;i<choices.length;i++)await m.react(emojis[i]);}
      else throw new Error("Unknown post type.");res.json({ok:true,message:"Published successfully."});
    }catch(e){res.status(400).json({error:e.message||"Could not publish."});}
  });
  app.post("/api/moderate",requirePermission("moderation"),async(req,res)=>{
    try{const {guildId,userId,action,duration,reason}=req.body||{};const guild=await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const member=await guild.members.fetch(userId);const why=String(reason||"Dashboard moderation").slice(0,450);if(member.id===guild.ownerId)throw new Error("Cannot moderate the server owner.");
      if(action==="warn"){const count=await client.dashboardAddWarning(guild.id,member.id,req.session.discordUserId||"dashboard",why);await member.send("You have received a warning in **"+guild.name+"**. Reason: "+why).catch(()=>{});await client.dashboardLogStaffAction(guild,{tag:"Website dashboard",id:req.session.discordUserId||"dashboard"},"Warn",member.user.tag+" ("+member.id+")",why,"Warning count: "+count);}
      else if(action==="kick"){if(!member.kickable)throw new Error("Bot cannot kick this member.");await member.kick(why);await client.dashboardLogStaffAction(guild,{tag:"Website dashboard",id:req.session.discordUserId||"dashboard"},"Kick",member.user.tag+" ("+member.id+")",why);}
      else if(action==="ban"){if(!member.bannable)throw new Error("Bot cannot ban this member.");await member.ban({reason:why});await client.dashboardLogStaffAction(guild,{tag:"Website dashboard",id:req.session.discordUserId||"dashboard"},"Ban",member.user.tag+" ("+member.id+")",why);}
      else if(action==="timeout"){const m=/^(\d+)(m|h|d)$/i.exec(String(duration||""));if(!m)throw new Error("Use 10m, 2h or 1d.");const ms=Number(m[1])*({m:60000,h:3600000,d:86400000}[m[2].toLowerCase()]);if(ms<60000||ms>28*86400000)throw new Error("Timeout must be 1 minute to 28 days.");await member.timeout(ms,why);await client.dashboardLogStaffAction(guild,{tag:"Website dashboard",id:req.session.discordUserId||"dashboard"},"Timeout",member.user.tag+" ("+member.id+")",why,"Duration: "+duration);}else throw new Error("Unknown moderation action.");
      res.json({ok:true,message:action+" completed for "+member.user.tag+"."});
    }catch(e){res.status(400).json({error:e.message||"Moderation failed."});}
  });
  app.post("/api/giveaway",requirePermission("giveaways"),async(req,res)=>{
    try{const {guildId,channelId,prize,duration,winners}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");if(!prize||!Number.isInteger(winners)||winners<1||winners>20)throw new Error("Enter a prize and 1–20 winners.");const m=/^(\d+)(s|m|h|d)$/i.exec(String(duration||""));if(!m)throw new Error("Use 10m, 2h or 1d.");const ms=Number(m[1])*({s:1000,m:60000,h:3600000,d:86400000}[m[2].toLowerCase()]);if(ms<10000||ms>30*86400000)throw new Error("Duration must be 10 seconds to 30 days.");const guild=await client.guilds.fetch(guildId),channel=await guild.channels.fetch(channelId);if(!channel?.isTextBased())throw new Error("Invalid channel.");
      const g=client.dashboardCreateGiveaway({prize:String(prize).slice(0,200),winnerCount:winners,endsAt:Date.now()+ms,channelId});const msg=await channel.send({embeds:[{color:0xff8c00,title:"🎉 "+g.prize,description:"**Press the button below to enter!**\n\n🏆 **Winners:** "+g.winnerCount+"\n👥 **Entries:** 0\n⏰ **Ends:** <t:"+Math.floor(g.endsAt/1000)+":R>",footer:{text:"Altarfall Giveaways"}}],components:[]});delete client.dashboardGiveaways()[g.messageId];g.messageId=msg.id;client.dashboardGiveaways()[msg.id]=g;await msg.edit({embeds:[client.dashboardGiveawayEmbed(g)],components:[client.dashboardGiveawayButtons(msg.id,false)]});await client.dashboardSaveGiveaways();client.dashboardScheduleGiveaway(g);res.json({ok:true,message:"Giveaway created. Message ID: "+msg.id});
    }catch(e){res.status(400).json({error:e.message||"Could not create giveaway."});}
  });
  app.post("/api/settings",requirePermission("settings"),async(req,res)=>{try{const {guildId,...values}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const cfg=client.dashboardGetSettings(guildId);for(const k of ["partnerPanelChannelId","ticketPanelChannelId","reviewChannelId","staffRoleId","partnerPingUserId","levelUpChannelId"])if(typeof values[k]==="string")cfg[k]=values[k].trim();if(typeof values.partnerAnnouncementChannelId==="string")cfg.partnerAnnouncementChannelId=values.partnerAnnouncementChannelId.trim();if(typeof values.levelUpAnnouncements==="boolean")cfg.levelUpAnnouncements=values.levelUpAnnouncements;await client.dashboardSaveSettings();if(client.dashboardGetCommunitySettings){const c=client.dashboardGetCommunitySettings(guildId);for(const k of ["welcomeChannelId","goodbyeChannelId","autoRoleId","suggestionChannelId","starboardChannelId","eventLogChannelId"])if(typeof values[k]==="string"){const v=values[k].trim();if(v&&!/^[0-9]{17,20}$/.test(v))throw new Error("Enter a valid Discord ID for "+k+".");c[k]=v;}for(const k of ["welcomeMessage","goodbyeMessage"])if(typeof values[k]==="string")c[k]=values[k].slice(0,1500);if(Number.isInteger(values.starboardThreshold)&&values.starboardThreshold>=1&&values.starboardThreshold<=20)c.starboardThreshold=values.starboardThreshold;await client.dashboardSaveCommunitySettings();}res.json({ok:true});}catch(e){res.status(400).json({error:e.message||"Could not save settings."});}});
  app.post("/api/panel",requirePermission("settings"),async(req,res)=>{try{const {guildId,type}=req.body||{};const guild=await authorizeDashboardStaff(guildId,req.session.discordUserId||"");if(!["partner","ticket"].includes(type))throw new Error("Invalid panel.");const cfg=client.dashboardGetSettings(guildId),id=type==="partner"?cfg.partnerPanelChannelId:cfg.ticketPanelChannelId;if(!id)throw new Error("Set the panel channel ID first.");await client.dashboardEnsurePanel(guild,type,id);res.json({ok:true,message:"Panel posted or already present."});}catch(e){res.status(400).json({error:e.message||"Could not post panel."});}});
  app.get("/api/dms",requirePermission("dms"),async(req,res)=>{try{const conversations=Object.values(client.dashboardDmConversations?.()||{}).map(c=>({userId:c.userId,username:c.username||c.userId,avatar:c.avatar||"",messageCount:(c.messages||[]).length,lastMessageAt:c.lastMessageAt||0,lastMessage:(c.messages||[]).at(-1)?.content||""})).sort((a,b)=>b.lastMessageAt-a.lastMessageAt);res.json({conversations});}catch(e){res.status(400).json({error:e.message||"Could not load DM inbox."});}});
  app.get("/api/dms/:userId",requirePermission("dms"),async(req,res)=>{try{const c=(client.dashboardDmConversations?.()||{})[req.params.userId];if(!c)throw new Error("DM conversation not found.");res.json({userId:c.userId,username:c.username||c.userId,messages:c.messages||[]});}catch(e){res.status(404).json({error:e.message||"Could not load conversation."});}});
  app.post("/api/dms/reply",requirePermission("dms"),async(req,res)=>{try{const {userId,content}=req.body||{};if(typeof userId!=="string"||!/^\d{17,20}$/.test(userId)||typeof content!=="string"||!content.trim()||content.length>1900)throw new Error("Choose a member and enter a message under 1,900 characters.");const user=await client.users.fetch(userId);await user.send({content:content.trim(),allowedMentions:{parse:[]}});if(client.dashboardRecordDmMessage)await client.dashboardRecordDmMessage(user,{direction:"out",content:content.trim(),createdAt:Date.now()});res.json({ok:true});}catch(e){res.status(400).json({error:e.message||"Could not send DM reply."});}});
  app.get("/api/tickets",requirePermission("tickets"),async(req,res)=>{try{await authorizeDashboardStaff(req.query.guildId,req.session.discordUserId||"");const tickets=[];for(const t of Object.values(client.dashboardTickets()))if(t.guildId===req.query.guildId&&!t.closed){const ch=await client.channels.fetch(t.channelId).catch(()=>null);if(ch)tickets.push({channelId:t.channelId,channelName:ch.name,userId:t.userId,username:(ch.topic||"").replace(/^.*?opened by /i,"").replace(/ \([^)]*\)$/,"")||t.userId});}res.json({tickets});}catch(e){res.status(400).json({error:e.message||"Could not load tickets."});}});
  app.get("/api/tickets/:channelId",requirePermission("tickets"),async(req,res)=>{try{const guild=await authorizeDashboardStaff(req.query.guildId,req.session.discordUserId||"");const record=Object.values(client.dashboardTickets()).find(t=>t.guildId===req.query.guildId&&t.channelId===req.params.channelId&&!t.closed);if(!record)throw new Error("Open ticket not found.");const ch=await guild.channels.fetch(req.params.channelId);if(!ch||!ch.isTextBased()||!ch.messages)throw new Error("Ticket channel is unavailable.");const batch=await ch.messages.fetch({limit:100});const messages=[...batch.values()].reverse().map(m=>({author:m.author?.tag||"Unknown",content:m.content||"",createdAt:m.createdTimestamp,attachments:[...m.attachments.values()].map(a=>({name:a.name,url:a.url}))}));res.json({messages});}catch(e){res.status(400).json({error:e.message||"Could not read ticket."});}});
  app.post("/api/tickets/close",requirePermission("tickets"),async(req,res)=>{try{const {guildId,channelId}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const t=Object.values(client.dashboardTickets()).find(x=>x.guildId===guildId&&x.channelId===channelId&&!x.closed);if(!t)throw new Error("Open ticket not found.");t.closed=true;await client.dashboardSaveSettings();const ch=await client.channels.fetch(channelId);await ch.delete("Closed from owner dashboard");res.json({ok:true});}catch(e){res.status(400).json({error:e.message||"Could not close ticket."});}});
  app.get("/api/partnerships",requirePermission("tickets"),async(req,res)=>{try{await authorizeDashboardStaff(req.query.guildId,req.session.discordUserId||"");const items=Object.entries(client.dashboardPartnerships()).filter(([,p])=>!p.guildId||p.guildId===req.query.guildId).map(([id,p])=>({id,serverName:p.serverName||"Unnamed",status:p.status||"pending",invite:p.invite||"",description:p.description||"",applicant:p.userId||"",contact:p.contact||""}));res.json({items});}catch(e){res.status(400).json({error:e.message||"Could not load applications."});}});
  app.post("/api/partnerships/accept",requirePermission("tickets"),async(req,res)=>{try{const {guildId,id}=req.body||{};const guild=await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const p=client.dashboardPartnerships()[id];if(!p||p.guildId!==guildId)throw new Error("Partnership application not found.");if(p.status!=="pending")throw new Error("This application has already been reviewed.");const cfg=client.dashboardGetSettings(guildId);const channelId=cfg.partnerAnnouncementChannelId||cfg.partnerPanelChannelId;if(!channelId)throw new Error("Set the partnership announcement channel in Server settings first.");const channel=await guild.channels.fetch(channelId).catch(()=>null);if(!channel?.isTextBased()||!channel.send)throw new Error("The configured partnership announcement channel is unavailable.");const pingId=String(cfg.partnerPingUserId||"").trim();const ping=/^\d{17,20}$/.test(pingId)?"<@"+pingId+">":"";const embed={color:0xff9417,title:"🤝 New Partnership: "+String(p.serverName||"Partner").slice(0,240),description:String(p.description||"").slice(0,3500)+"\n\n**Join our partner:** "+String(p.invite||""),fields:[{name:"🌐 Community",value:"["+String(p.serverName||"Partner").replace(/[\[\]]/g,"")+"]("+String(p.invite||"")+")"}],footer:{text:"Altarfall • Partnerships"},timestamp:new Date().toISOString()};await channel.send({content:ping||undefined,embeds:[embed],allowedMentions:ping?{users:[pingId]}:{parse:[]}});p.status="approved";p.reviewedAt=Date.now();p.announcementChannelId=channel.id;await client.dashboardSavePartnerships();const applicant=p.userId?await client.users.fetch(p.userId).catch(()=>null):null;if(applicant)await applicant.send("Your Altarfall partnership application for **"+p.serverName+"** was approved.").catch(()=>{});res.json({ok:true,message:"Partnership accepted and announcement published in #"+channel.name+(ping?" with the configured ping.":"." )});}catch(e){res.status(400).json({error:e.message||"Could not accept partnership."});}});
  app.post("/api/partnerships/decline",requirePermission("tickets"),async(req,res)=>{try{const {guildId,id}=req.body||{};await authorizeDashboardStaff(guildId,req.session.discordUserId||"");const p=client.dashboardPartnerships()[id];if(!p||p.guildId!==guildId)throw new Error("Partnership application not found.");if(p.status!=="pending")throw new Error("This application has already been reviewed.");p.status="declined";p.reviewedAt=Date.now();await client.dashboardSavePartnerships();const applicant=p.userId?await client.users.fetch(p.userId).catch(()=>null):null;if(applicant)await applicant.send("Your Altarfall partnership application for **"+p.serverName+"** was declined.").catch(()=>{});res.json({ok:true,message:"Partnership application declined."});}catch(e){res.status(400).json({error:e.message||"Could not decline partnership."});}});
  const port = Number(DASHBOARD_PORT || process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => console.log("Owner dashboard listening on port " + port + "."));
}
function forumChannelType() { return 15; }
module.exports = { startDashboard };
