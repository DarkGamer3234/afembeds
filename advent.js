const fs = require("node:fs/promises");
const path = require("node:path");
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionsBitField } = require("discord.js");
const FILE = path.join(__dirname, "advent-data.json");
let data = { guilds: {} };
let saveQueue = Promise.resolve();
const inFlight = new Set();
const shopInFlight = new Set();
async function load() {
  try { data = JSON.parse(await fs.readFile(FILE, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") console.error("Advent calendar data:", e); data = { guilds: {} }; }
  data.guilds ||= {};
}
function save() {
  saveQueue = saveQueue.catch(()=>{}).then(async () => {
    const temp = FILE + ".tmp";
    await fs.writeFile(temp, JSON.stringify(data, null, 2), "utf8");
    await fs.rename(temp, FILE);
  });
  return saveQueue;
}
function config(guildId) { const c=data.guilds[guildId] ||= { enabled:false, channelId:"", messageId:"", users:{}, shopRoles:[] }; c.shopRoles ||= []; return c; }
function utcInfo() { const n=new Date();return {year:n.getUTCFullYear(),month:n.getUTCMonth()+1,day:n.getUTCDate()}; }
function dateKey(year,day) { return year+"-12-"+String(day).padStart(2,"0"); }
function getUser(guildId,userId) { const u=config(guildId).users[userId] ||= {days:{},spentSnowflakes:0}; u.days ||= {}; u.spentSnowflakes ||= 0; return u; }
function userTotals(user) {
  const claims=Object.values(user.days||{}), now=utcInfo();
  const earnedSnowflakes=claims.reduce((n,x)=>n+(x.snowflakes||0),0),spentSnowflakes=user.spentSnowflakes||0; return {days:claims.length,earnedSnowflakes,spentSnowflakes,snowflakes:Math.max(0,earnedSnowflakes-spentSnowflakes),xp:claims.reduce((n,x)=>n+(x.xp||0),0),streak:user.days[dateKey(now.year,now.month===12&&now.day<=24?now.day:0)]?.streak||0};
}
function currentDay() { const d=utcInfo();if(d.month<12)return 0;if(d.month>12||d.day>24)return 25;return d.day; }
function viewFor(guildId,userId) {
  const c=config(guildId),u=getUser(guildId,userId),today=currentDay(),year=utcInfo().year,doors=[];
  for(let day=1;day<=24;day++){const claim=u.days[dateKey(year,day)]||null;const catchUp=today>=3&&today<=6&&day<=3;const state=claim?"claimed":day===today?"today":catchUp?"available":day<today?"missed":"locked";doors.push({day,state,reward:claim?{xp:claim.xp||0,snowflakes:claim.snowflakes||0,bonus:claim.bonus||"",streak:claim.streak||0}:null});}
  return {enabled:!!c.enabled,year,currentDay:today,doors,totals:userTotals(u)};
}
function rewardText(c) {
  return "You received **"+c.xp+" XP** and **❄️ "+c.snowflakes+" snowflakes**."+
    (c.bonus?"\n🎁 Surprise bonus: "+c.bonus:"")+
    (c.streakBonus?"\n🔥 Streak reward: +"+c.streakBonus+" XP":"")+
    (c.completionBonus?"\n🏆 Full calendar completion: +"+c.completionBonus+" XP and 100 snowflakes!":"")+
    "\nCurrent streak: **"+c.streak+" day(s)**.";
}
async function claimDoor(client,guild,userId,requestedDay) {
  const c=config(guild.id);if(!c.enabled)throw new Error("The Advent Calendar is not enabled on this server.");
  const d=utcInfo(),today=currentDay();if(today<1||today>24)throw new Error("The Advent Calendar doors open from December 1 to December 24.");
  if(!Number.isInteger(requestedDay)||requestedDay<1||requestedDay>24)throw new Error("That Advent door is invalid.");
  const catchUpAllowed=today>=3&&today<=6&&requestedDay>=1&&requestedDay<=3;
  if(requestedDay!==today&&!catchUpAllowed){if(requestedDay>today)throw new Error("That door is still locked. Come back on December "+requestedDay+"!");const old=getUser(guild.id,userId).days[dateKey(d.year,requestedDay)];if(old)return {alreadyClaimed:true,claim:old,message:rewardText(old)};throw new Error("That door has closed. The catch-up period for doors 1–3 ends after Sunday, December 6.");}
  const lock=guild.id+":"+userId+":"+dateKey(d.year,requestedDay);if(inFlight.has(lock))throw new Error("Your Advent reward is already being processed. Try again in a moment.");inFlight.add(lock);
  try {
    const u=getUser(guild.id,userId),key=dateKey(d.year,requestedDay);if(u.days[key])return {alreadyClaimed:true,claim:u.days[key],message:rewardText(u.days[key])};
    const yesterday=requestedDay>1?u.days[dateKey(d.year,requestedDay-1)]:null,streak=yesterday?(yesterday.streak||1)+1:1;
    let xp=50+requestedDay*5,snowflakes=3+(requestedDay%5),bonus="";
    if(Math.random()<0.18){const extra=50+Math.floor(Math.random()*76);xp+=extra;bonus="Lucky snowstorm! +"+extra+" bonus XP.";}
    const streakBonus=streak%7===0?100:0;if(streakBonus){xp+=streakBonus;snowflakes+=15;}
    const completion=requestedDay===24&&Array.from({length:23},(_,i)=>u.days[dateKey(d.year,i+1)]).every(Boolean),completionBonus=completion?500:0;
    if(completion){xp+=completionBonus;snowflakes+=100;}
    const claim={day:requestedDay,xp,snowflakes,bonus,streak,streakBonus,completionBonus,claimedAt:Date.now()};
    const award=await client.dashboardAwardXp(guild,userId,xp,"Advent Calendar");
    u.days[key]=claim;await save();
    return {alreadyClaimed:false,claim,award,message:rewardText(claim)};
  } finally {inFlight.delete(lock);}
}

const XP_SHOP_ITEMS = [
  {id:"xp250",name:"250 bonus XP",cost:100,xp:250,description:"Add 250 XP to your level."},
  {id:"xp750",name:"750 bonus XP",cost:250,xp:750,description:"Add 750 XP to your level."},
  {id:"xp1750",name:"1,750 bonus XP",cost:500,xp:1750,description:"Add 1,750 XP to your level."}
];
function shopItems(guildId) { return [...XP_SHOP_ITEMS,...config(guildId).shopRoles.map(x=>({...x,type:"role"}))]; }
function shopEmbed(guildId) {
  const items=shopItems(guildId);
  const desc=items.length?items.map(x=>"**"+x.id+" — "+x.name+"**\n❄️ "+x.cost+" snowflakes · "+(x.description||"Special server role")).join("\n\n"):"The shop is empty right now.";
  return new EmbedBuilder().setColor(0xff9417).setTitle("❄️ Snowflake Shop").setDescription(desc+"\n\nUse /snowflakes buy with an item ID to purchase.").setFooter({text:"Your snowflakes are earned from Advent Calendar doors."});
}

function makePanel() {
  const embed=new EmbedBuilder().setColor(0xff9417).setTitle("🎄 Altarfall Advent Calendar")
    .setDescription("**24 doors. 24 days. Daily surprises.**\n\nOpen today's door to earn XP towards your Altarfall level, collect ❄️ snowflakes, and discover surprise bonuses. Doors 1–3 have a special catch-up window through Sunday, December 6. Keep a streak going for extra rewards!\n\n**How it works**\n• One door can be claimed per day.\n• Doors only open on their matching date.\n• Every claim gives XP and snowflakes.\n• 7-day streaks and completing all 24 days unlock bonus rewards.")
    .setFooter({text:"Altarfall • Advent event • December 1–24"});
  const rows=[];for(let i=1;i<=24;i+=5)rows.push(new ActionRowBuilder().addComponents(...Array.from({length:Math.min(5,25-i)},(_,j)=>new ButtonBuilder().setCustomId("advent:door:"+(i+j)).setLabel(String(i+j).padStart(2,"0")).setEmoji("🎁").setStyle(ButtonStyle.Secondary))));
  return {embeds:[embed],components:rows};
}
function statusEmbed(guildId,userId) {
  const v=viewFor(guildId,userId),claimed=v.doors.filter(x=>x.state==="claimed").length,next=v.doors.some(x=>x.state==="today");
  return new EmbedBuilder().setColor(0xff9417).setTitle("🎄 Your Advent Calendar").setDescription("Doors opened: **"+claimed+"/24**\n❄️ Snowflakes collected: **"+v.totals.snowflakes+"**\n🔥 Current streak: **"+v.totals.streak+" day(s)**"+(next?"\n\nToday's door is ready to open!":"\n\n"+(v.currentDay===0?"The calendar opens on December 1.":v.currentDay>24?"This year's Advent event has ended.":"Today's door has already been claimed or missed."))).setFooter({text:"Use the calendar buttons to open a door."});
}
function installAdventFeatures(client,commands) {

  commands.push(new SlashCommandBuilder().setName("snowflakes").setDescription("Check and spend your Advent snowflakes.")
    .addSubcommand(s=>s.setName("balance").setDescription("View your snowflake balance."))
    .addSubcommand(s=>s.setName("shop").setDescription("Browse rewards in the Snowflake Shop."))
    .addSubcommand(s=>s.setName("buy").setDescription("Buy a reward with snowflakes.").addStringOption(o=>o.setName("item").setDescription("The item ID shown in the shop").setRequired(true)))
    .addSubcommand(s=>s.setName("addrole").setDescription("Add a purchasable role to the shop (Manage Server).").addStringOption(o=>o.setName("name").setDescription("Display name").setRequired(true).setMaxLength(60)).addIntegerOption(o=>o.setName("cost").setDescription("Snowflake price").setRequired(true).setMinValue(1).setMaxValue(1000000)).addRoleOption(o=>o.setName("role").setDescription("Role members will receive").setRequired(true)))
    .addSubcommand(s=>s.setName("removerole").setDescription("Remove a role reward from the shop (Manage Server).").addStringOption(o=>o.setName("item").setDescription("Role reward item ID").setRequired(true))));

  commands.push(new SlashCommandBuilder().setName("advent").setDescription("Altarfall's 24-day Advent Calendar.")
    .addSubcommand(s=>s.setName("setup").setDescription("Post the Advent Calendar in a channel (Manage Server).").addChannelOption(o=>o.setName("channel").setDescription("Where to post the calendar").addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement).setRequired(true)))
    .addSubcommand(s=>s.setName("disable").setDescription("Disable Advent Calendar claims (keeps existing rewards)."))
    .addSubcommand(s=>s.setName("status").setDescription("View your Advent Calendar progress."))
    .addSubcommand(s=>s.setName("leaderboard").setDescription("Show the top snowflake collectors.")));
  client.once("clientReady",()=>load().catch(console.error));
  client.dashboardAdventView=(guildId,userId)=>viewFor(guildId,userId);
  client.dashboardAdventClaim=async(guildId,userId,day)=>claimDoor(client,await client.guilds.fetch(guildId),userId,Number(day));
  client.dashboardAdventConfigure=async(guildId,channelId)=>{
    const guild=await client.guilds.fetch(guildId),channel=await guild.channels.fetch(channelId);
    if(!channel?.isTextBased()||!channel.send)throw new Error("Choose a text channel the bot can send messages in.");
    const c=config(guildId);c.enabled=true;c.channelId=channel.id;const msg=await channel.send(makePanel());c.messageId=msg.id;await save();return {channel:channel.name,messageId:msg.id};
  };
  client.on("interactionCreate",async interaction=>{
    if(!interaction.isChatInputCommand()||!["advent","snowflakes"].includes(interaction.commandName))return;
    try {
      if(!interaction.guild){await interaction.reply({content:"Use Advent Calendar commands inside the Altarfall server.",flags:64});return;}
      const sub=interaction.options.getSubcommand();

      if(interaction.commandName==="snowflakes") {
        const user=getUser(interaction.guildId,interaction.user.id),totals=userTotals(user);
        if(sub==="balance") {
          await interaction.reply({content:"❄️ You have **"+totals.snowflakes+" snowflakes** available.\nEarned: "+totals.earnedSnowflakes+" · Spent: "+totals.spentSnowflakes,flags:64});return;
        }
        if(sub==="shop") { await interaction.reply({embeds:[shopEmbed(interaction.guildId)],flags:64});return; }
        if(sub==="addrole") {
          if(!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild)){await interaction.reply({content:"You need Manage Server to add shop roles.",flags:64});return;}
          const role=interaction.options.getRole("role",true),name=interaction.options.getString("name",true),cost=interaction.options.getInteger("cost",true);
          if(role.managed||role.id===interaction.guild.id){await interaction.reply({content:"That role cannot be purchased.",flags:64});return;}
          if(config(interaction.guildId).shopRoles.some(x=>x.roleId===role.id)){await interaction.reply({content:"That role is already in the shop.",flags:64});return;}
          const itemId="role_"+role.id;
          config(interaction.guildId).shopRoles.push({id:itemId,name,cost,roleId:role.id,description:"Receive the <@&"+role.id+"> role",type:"role"});
          await save();await interaction.reply({content:"Added **"+name+"** to the Snowflake Shop for ❄️ "+cost+" snowflakes. Item ID: "+itemId,flags:64});return;
        }
        if(sub==="removerole") {
          if(!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild)){await interaction.reply({content:"You need Manage Server to remove shop roles.",flags:64});return;}
          const itemId=interaction.options.getString("item",true),c=config(interaction.guildId),before=c.shopRoles.length;
          c.shopRoles=c.shopRoles.filter(x=>x.id!==itemId);if(c.shopRoles.length===before){await interaction.reply({content:"I couldn't find that role item ID.",flags:64});return;}
          await save();await interaction.reply({content:"Removed that role reward from the shop.",flags:64});return;
        }
        if(sub==="buy") {
          const itemId=interaction.options.getString("item",true),item=shopItems(interaction.guildId).find(x=>x.id===itemId);
          if(!item){await interaction.reply({content:"That item ID isn't in the shop. Use /snowflakes shop to see available rewards.",flags:64});return;}
          const lock=interaction.guildId+":"+interaction.user.id;if(shopInFlight.has(lock)){await interaction.reply({content:"Your purchase is already being processed. Try again shortly.",flags:64});return;}
          shopInFlight.add(lock);await interaction.deferReply({flags:64});
          try {
            const current=getUser(interaction.guildId,interaction.user.id),balance=userTotals(current).snowflakes;
            if(balance<item.cost){await interaction.editReply("You need ❄️ "+(item.cost-balance)+" more snowflakes to buy **"+item.name+"**.");return;}
            if(item.type==="role") {
              const role=await interaction.guild.roles.fetch(item.roleId).catch(()=>null);
              if(!role||role.managed||role.position>=interaction.guild.members.me.roles.highest.position){await interaction.editReply("That role can't currently be awarded. Please contact a server admin.");return;}
              const member=await interaction.guild.members.fetch(interaction.user.id);
              if(member.roles.cache.has(role.id)){await interaction.editReply("You already have that role, so you haven't been charged.");return;}
              await member.roles.add(role,"Purchased from the Snowflake Shop");
            } else {
              await client.dashboardAwardXp(interaction.guild,interaction.user.id,item.xp,"Snowflake Shop purchase");
            }
            current.spentSnowflakes=(current.spentSnowflakes||0)+item.cost;await save();
            await interaction.editReply("✅ Purchase complete! You bought **"+item.name+"** for ❄️ "+item.cost+" snowflakes. Remaining balance: **"+userTotals(current).snowflakes+"**.");
          } catch(err) { await interaction.editReply("❌ Purchase failed: "+(err.message||"Unknown error")+". Your snowflakes were not charged where the reward could not be delivered."); }
          finally {shopInFlight.delete(lock);}
          return;
        }
      }
      if(sub==="setup"){
        if(!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild)){await interaction.reply({content:"You need Manage Server to set up the Advent Calendar.",flags:64});return;}
        await interaction.deferReply({flags:64});const channel=interaction.options.getChannel("channel",true);await client.dashboardAdventConfigure(interaction.guildId,channel.id);
        await interaction.editReply("🎄 Advent Calendar posted in <#"+channel.id+">. Members can open doors there or in the website member area.");return;
      }
      if(sub==="disable"){
        if(!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild)){await interaction.reply({content:"You need Manage Server to disable the Advent Calendar.",flags:64});return;}
        config(interaction.guildId).enabled=false;await save();await interaction.reply({content:"Advent Calendar claims have been disabled. Existing rewards and history are preserved.",flags:64});return;
      }
      if(sub==="status"){await interaction.reply({embeds:[statusEmbed(interaction.guildId,interaction.user.id)],flags:64});return;}
      if(sub==="leaderboard"){
        const rows=Object.entries(config(interaction.guildId).users).map(([userId,u])=>({userId,...userTotals(u)})).sort((a,b)=>b.snowflakes-a.snowflakes||b.days-a.days).slice(0,10);
        const desc=rows.length?rows.map((r,i)=>"**"+(i+1)+".** <@"+r.userId+"> — ❄️ **"+r.snowflakes+"** · "+r.days+"/24 doors").join("\n"):"No Advent rewards have been claimed yet.";
        await interaction.reply({embeds:[new EmbedBuilder().setColor(0xff9417).setTitle("❄️ Advent Snowflake Leaderboard").setDescription(desc)],flags:64});return;
      }
    } catch(e) {const payload={content:"❌ "+(e.message||"Advent Calendar failed."),flags:64};if(interaction.deferred||interaction.replied)await interaction.followUp(payload).catch(()=>{});else await interaction.reply(payload).catch(()=>{});}
  });
  client.on("interactionCreate",async interaction=>{
    if(!interaction.isButton()||!interaction.customId.startsWith("advent:door:"))return;
    const day=Number(interaction.customId.split(":")[2]);
    if(!interaction.guild){await interaction.reply({content:"Open Advent doors inside the Altarfall server.",flags:64});return;}
    if(!Number.isInteger(day)||day<1||day>24){await interaction.reply({content:"That Advent door is invalid.",flags:64});return;}
    await interaction.deferReply({flags:64});
    try {const result=await claimDoor(client,interaction.guild,interaction.user.id,day);await interaction.editReply("🎁 **Door "+String(day).padStart(2,"0")+"**\n"+(result.alreadyClaimed?"You've already opened this door.\n":"")+result.message);}
    catch(e){await interaction.editReply("🔒 "+(e.message||"This door cannot be opened yet."));}
  });
}
module.exports={installAdventFeatures};
