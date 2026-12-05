const fs = require("node:fs/promises");
const path = require("node:path");
const {
  SlashCommandBuilder, PermissionsBitField, ChannelType, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, PermissionFlagsBits, MessageFlags
} = require("discord.js");

const FILE = path.join(__dirname, "advanced-data.json");
let store = { guilds: {}, modmail: {}, modmailBans: {} };
const raidJoins = new Map();
const ownedVoice = new Map();
const statsTimers = new Map();
const afkUsers = new Map();
const pendingModmail = new Map();

async function load() {
  try { store = JSON.parse(await fs.readFile(FILE, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") console.error("Advanced feature data:", e); }
  store.guilds ||= {}; store.modmail ||= {}; store.modmailBans ||= {};
}
async function save() {
  const tmp = FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(store, null, 2));
  await fs.rename(tmp, FILE);
}
function conf(id) {
  const config = store.guilds[id] ||= {
    antiRaid: null, customCommands: {}, responders: [], stickyMessages: {},
    mentionReply: "Hi! I’m {server}’s bot. Try mentioning me with help or ping to see what I can do.",
    tempVoice: null, statsCategoryId: "", modmailCategoryId: "", modmailStaffRoleId: ""
  };
  config.customCommands ||= {};
  config.responders ||= [];
  config.stickyMessages ||= {};
  if (config.mentionReply === undefined || config.mentionReply.includes("Altarfall’s bot")) config.mentionReply = "Hi! I’m {server}’s bot. Try mentioning me with help or ping to see what I can do.";
  return config;
}
function manager(i) {
  return i.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild) ||
    i.memberPermissions?.has(PermissionsBitField.Flags.Administrator);
}
function channelOption(o, name, description, types) {
  return o.setName(name).setDescription(description).addChannelTypes(...types);
}
const commands = [
  new SlashCommandBuilder().setName("afk").setDescription("Set or clear your AFK status.")
    .addSubcommand(s => s.setName("set").setDescription("Tell the server you are AFK.")
      .addStringOption(o => o.setName("reason").setDescription("Why you are AFK").setMaxLength(180).setRequired(false)))
    .addSubcommand(s => s.setName("clear").setDescription("Clear your AFK status.")),
  new SlashCommandBuilder().setName("sticky").setDescription("Manage a sticky message in a channel.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageMessages)
    .addSubcommand(s => s.setName("set").setDescription("Set or replace a channel's sticky message.")
      .addChannelOption(o => channelOption(o,"channel","Text channel",[ChannelType.GuildText]).setRequired(true))
      .addStringOption(o => o.setName("message").setDescription("Sticky message text").setMaxLength(1800).setRequired(true)))
    .addSubcommand(s => s.setName("remove").setDescription("Remove a channel's sticky message.")
      .addChannelOption(o => channelOption(o,"channel","Text channel",[ChannelType.GuildText]).setRequired(true))),
  new SlashCommandBuilder().setName("antiraid").setDescription("Configure join-spike protection.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("setup").setDescription("Lock a channel temporarily if too many members join.")
      .addChannelOption(o => channelOption(o,"lock_channel","Channel to temporarily lock",[ChannelType.GuildText]).setRequired(true))
      .addIntegerOption(o => o.setName("joins").setDescription("Join count that triggers protection").setMinValue(3).setMaxValue(30).setRequired(true))
      .addIntegerOption(o => o.setName("seconds").setDescription("Time window in seconds").setMinValue(5).setMaxValue(120).setRequired(true))
      .addIntegerOption(o => o.setName("lock_minutes").setDescription("How long to lock the channel").setMinValue(1).setMaxValue(60).setRequired(true))
      .addChannelOption(o => channelOption(o,"log_channel","Where raid alerts are sent",[ChannelType.GuildText])))
    .addSubcommand(s => s.setName("disable").setDescription("Disable join-spike protection.")),
  new SlashCommandBuilder().setName("customcmd").setDescription("Create simple custom text commands.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("set").setDescription("Create or replace a custom command.")
      .addStringOption(o => o.setName("name").setDescription("Command name, without !").setMinLength(2).setMaxLength(24).setRequired(true))
      .addStringOption(o => o.setName("response").setDescription("Response text").setMaxLength(1800).setRequired(true)))
    .addSubcommand(s => s.setName("delete").setDescription("Delete a custom command.")
      .addStringOption(o => o.setName("name").setDescription("Command name").setRequired(true))),
  new SlashCommandBuilder().setName("mentionreply").setDescription("Configure the bot's reply when members mention it.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("set").setDescription("Set the mention reply. Use {server} for this server’s name.")
      .addStringOption(o => o.setName("response").setDescription("Reply text").setMaxLength(1500).setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Stop the bot replying to mentions.")),
  new SlashCommandBuilder().setName("autoresponder").setDescription("Automatically reply to configured phrases.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("add").setDescription("Add a phrase and response.")
      .addStringOption(o => o.setName("trigger").setDescription("Text to look for").setMinLength(2).setMaxLength(80).setRequired(true))
      .addStringOption(o => o.setName("response").setDescription("Automatic response").setMaxLength(1500).setRequired(true)))
    .addSubcommand(s => s.setName("remove").setDescription("Remove an autoresponder by trigger.")
      .addStringOption(o => o.setName("trigger").setDescription("Existing trigger").setRequired(true))),
  new SlashCommandBuilder().setName("tempvoice").setDescription("Create temporary voice channels on demand.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("setup").setDescription("Choose the join-to-create channel and category.")
      .addChannelOption(o => channelOption(o,"lobby","Voice channel members join to create a room",[ChannelType.GuildVoice]).setRequired(true))
      .addChannelOption(o => channelOption(o,"category","Category for temporary rooms",[ChannelType.GuildCategory])))
    .addSubcommand(s => s.setName("disable").setDescription("Disable temporary voice channels.")),
  new SlashCommandBuilder().setName("serverstats").setDescription("Create live server-stat voice channels.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("setup").setDescription("Create member, human and bot counters.")
      .addChannelOption(o => channelOption(o,"category","Category to hold the counters",[ChannelType.GuildCategory]).setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Remove the configured stat counters.")),
  new SlashCommandBuilder().setName("modmail").setDescription("Configure private member-to-staff support DMs.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("setup").setDescription("Set the category and staff role for private support tickets.")
      .addChannelOption(o => channelOption(o,"category","Category for private modmail tickets",[ChannelType.GuildCategory]).setRequired(true))
      .addRoleOption(o => o.setName("staff_role").setDescription("Role that can see and answer tickets").setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Disable modmail for this server.")),
  new SlashCommandBuilder().setName("modmailban").setDescription("Manage who is blocked from contacting staff through modmail.")
    .addSubcommand(s => s.setName("add").setDescription("Block a member from opening or replying to modmail.")
      .addUserOption(o => o.setName("user").setDescription("Member to block from modmail").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason for the modmail restriction").setMaxLength(300).setRequired(true)))
    .addSubcommand(s => s.setName("remove").setDescription("Allow a member to use modmail again.")
      .addUserOption(o => o.setName("user").setDescription("Member to unblock").setRequired(true)))
    .addSubcommand(s => s.setName("list").setDescription("List members blocked from modmail.")),
  new SlashCommandBuilder().setName("modmailclose").setDescription("Close the current modmail ticket.")
];

async function refreshStats(guild) {
  const c = conf(guild.id), category = c.statsCategoryId && await guild.channels.fetch(c.statsCategoryId).catch(() => null);
  if (!category) return;
  const humans = guild.members.cache.filter(m => !m.user.bot).size;
  const bots = guild.members.cache.filter(m => m.user.bot).size;
  const names = [["Members",guild.memberCount],["Humans",humans],["Bots",bots]];
  for (const [label,count] of names) {
    let ch = guild.channels.cache.find(x => x.type === ChannelType.GuildVoice && x.parentId === category.id && x.name.startsWith(label + ":"));
    if (ch && ch.name !== label + ": " + count) await ch.setName(label + ": " + count).catch(() => {});
  }
}
async function sendTrackedDm(client,user,content) {
  const sent = await user.send(content);
  if (client.dashboardRecordDmMessage) await client.dashboardRecordDmMessage(user,{direction:"out",content:String(content),createdAt:Date.now()});
  return sent;
}
async function eligibleModmailGuilds(client, userId) {
  const eligible = [];
  for (const guild of client.guilds.cache.values()) {
    const c = conf(guild.id);
    if (!c.modmailCategoryId || !c.modmailStaffRoleId) continue;
    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) continue;
    const category = await guild.channels.fetch(c.modmailCategoryId).catch(() => null);
    const role = await guild.roles.fetch(c.modmailStaffRoleId).catch(() => null);
    if (category?.type === ChannelType.GuildCategory && role) eligible.push(guild);
  }
  return eligible;
}
function modmailPickerRow(userId, guilds, sourceChannelId = "new") {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("advanced-modmail-select:" + userId + ":" + sourceChannelId)
      .setPlaceholder("Choose the server you need help with")
      .addOptions(guilds.slice(0, 25).map(guild => ({
        label: guild.name.slice(0, 100),
        description: ("Contact " + guild.name).slice(0, 100),
        value: guild.id
      })))
  );
}
async function createModmailTicket(client, user, guild, message, previousChannelId = "") {
  const destinationBan = store.modmailBans?.[guild.id]?.[user.id];
  if (destinationBan) throw new Error("You cannot transfer this Modmail conversation to that server because you are blocked from its Modmail. Reason: " + destinationBan.reason);
  const c = conf(guild.id);
  const category = await guild.channels.fetch(c.modmailCategoryId).catch(() => null);
  const role = await guild.roles.fetch(c.modmailStaffRoleId).catch(() => null);
  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member || !category || category.type !== ChannelType.GuildCategory || !role) {
    throw new Error("That server is no longer available for your Modmail conversation.");
  }
  const channel = await guild.channels.create({
    name: ("mail-" + user.username).toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 90),
    type: ChannelType.GuildText,
    parent: category.id,
    topic: "modmail:" + user.id,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      { id: role.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] }
    ],
    reason: "Modmail conversation for " + user.tag
  });
  const previous = previousChannelId && store.modmail[previousChannelId];
  if (previous && !previous.closed) {
    previous.closed = true;
    previous.transferredToGuildId = guild.id;
    previous.transferredAt = Date.now();
  }
  store.modmail[channel.id] = {
    userId: user.id, guildId: guild.id, channelId: channel.id,
    closed: false, openedAt: Date.now(), transferredFromChannelId: previousChannelId || ""
  };
  await save();
  const transferGuilds = (await eligibleModmailGuilds(client, user.id)).filter(g => g.id !== guild.id);
  const components = [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("advanced-modmail-close:" + channel.id).setLabel("Close ticket").setStyle(ButtonStyle.Danger)
  )];
  if (transferGuilds.length) {
    components.push(new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("advanced-modmail-transfer:" + channel.id)
        .setPlaceholder("Transfer this ticket to another server")
        .addOptions(transferGuilds.slice(0, 25).map(g => ({
          label: g.name.slice(0, 100),
          description: ("Move this conversation to " + g.name).slice(0, 100),
          value: g.id
        })))
    ));
  }
  const initialText = String(message?.content || "").slice(0, 3500) || "(No text; see attached files if provided.)";
  const attachmentText = message?.attachments?.size
    ? "\n\n**Attachments**\n" + [...message.attachments.values()].slice(0, 5).map(a => "[" + (a.name || "Attachment") + "](" + a.url + ")").join("\n")
    : "";
  await channel.send({
    content: "<@&" + role.id + "> New Modmail from <@" + user.id + ">.",
    embeds: [new EmbedBuilder().setColor(0xff9417).setTitle(previousChannelId ? "📨 Transferred support conversation" : "📨 New support conversation")
      .setDescription(initialText + attachmentText)
      .addFields({ name: "Member", value: user.tag + " (" + user.id + ")" })
      .setFooter({ text: "Only this member and the configured support staff can see this channel." }).setTimestamp()],
    components,
    allowedMentions: { roles: [role.id], users: [user.id] }
  });
  if (previous && previousChannelId) {
    const oldChannel = await client.channels.fetch(previousChannelId).catch(() => null);
    if (oldChannel) {
      await oldChannel.send("↗️ This conversation was transferred to **" + guild.name + "**. This channel is now an archived copy of the previous conversation.").catch(() => {});
      await oldChannel.setName(("closed-" + oldChannel.name).slice(0, 100)).catch(() => {});
      await oldChannel.permissionOverwrites.edit(previous.userId, { SendMessages: false }, "Modmail conversation transferred").catch(() => {});
    }
  }
  await sendTrackedDm(client, user,
    "Your Modmail conversation is now with **" + guild.name + "**. Staff will reply here. Use the **Change server** button below if this is the wrong server."
  ).catch(() => {});
  await user.send({
    content: "Need this conversation handled by another server? You can change it here.",
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("advanced-modmail-change:" + user.id + ":" + channel.id)
        .setLabel("Change server").setStyle(ButtonStyle.Secondary)
    )]
  }).catch(() => {});
  return channel;
}
async function openModmail(client, user, message) {
  const existing = Object.entries(store.modmail).find(([, t]) => t.userId === user.id && !t.closed);
  if (existing) {
    const ticket = existing[1];
    if (/^(switch|change server|wrong server)$/i.test(String(message.content || "").trim())) {
      const alternatives = (await eligibleModmailGuilds(client, user.id)).filter(g => g.id !== ticket.guildId);
      if (!alternatives.length) {
        await sendTrackedDm(client, user, "There are no other configured servers you share with Rux. Your current Modmail server is still selected.").catch(() => {});
      } else {
        await user.send({
          content: "Which server should handle your conversation instead?",
          components: [modmailPickerRow(user.id, alternatives, ticket.channelId)]
        }).catch(() => {});
      }
      return;
    }
    const ban = store.modmailBans?.[ticket.guildId]?.[user.id];
    if (ban) {
      await sendTrackedDm(client, user, "You are currently blocked from using server Modmail. Reason: " + ban.reason).catch(() => {});
      return;
    }
    const channel = await client.channels.fetch(ticket.channelId).catch(() => null);
    if (channel) {
      const content = String(message.content || "").slice(0, 3500);
      const attachments = [...message.attachments.values()].slice(0, 5);
      const embed = new EmbedBuilder().setColor(0xff9417).setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
        .setDescription(content || "(Attachment)").setFooter({ text: "Member reply" }).setTimestamp();
      if (attachments.length) embed.addFields({ name: "Attachments", value: attachments.map(a => "[" + (a.name || "Attachment") + "](" + a.url + ")").join("\n").slice(0, 1024) });
      await channel.send({ embeds: [embed] });
      await sendTrackedDm(client, user, "Your message has been sent to the support team.").catch(() => {});
      return;
    }
    ticket.closed = true;
    await save();
  }
  const guilds = await eligibleModmailGuilds(client, user.id);
  if (!guilds.length) {
    await sendTrackedDm(client, user, "I couldn't find a server where you are a member and Modmail is configured. Please contact that server's staff another way.").catch(() => {});
    return;
  }
  if (guilds.length === 1) {
    await createModmailTicket(client, user, guilds[0], message);
    return;
  }
  pendingModmail.set(user.id, message);
  await user.send({
    content: "You share multiple servers with Rux that have Modmail enabled. **Which server do you need help with?**",
    components: [modmailPickerRow(user.id, guilds)]
  }).catch(() => {});
}
async function restoreRaidLock(guild, raid) {
  if (!raid || !raid.lockedUntil) return;
  const channel = await guild.channels.fetch(raid.lockChannelId).catch(() => null);
  if (channel) await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: raid.previousSend ?? null }, "Anti-raid temporary lock expired").catch(() => {});
  raid.lockedUntil = 0;
  await save();
  const log = raid.logChannelId && await guild.channels.fetch(raid.logChannelId).catch(() => null);
  if (log?.isTextBased()) await log.send("🔓 Anti-raid temporary lock expired; previous send permission restored.").catch(() => {});
}

function installAdvancedFeatures(client, baseCommands) {
  baseCommands.push(...commands);
  client.once("clientReady", async () => {
    await load();
    for (const guild of client.guilds.cache.values()) {
      await guild.members.fetch().catch(()=>{});
      await refreshStats(guild);
      const temp = conf(guild.id).tempVoice;
      if (temp) for (const channel of guild.channels.cache.values()) if (channel.type === ChannelType.GuildVoice && channel.name.startsWith("temp-") && (!temp.categoryId || channel.parentId === temp.categoryId)) ownedVoice.set(channel.id,true);
      const raid = conf(guild.id).antiRaid;
      if (raid?.lockedUntil) {
        const remaining = raid.lockedUntil - Date.now();
        if (remaining <= 0) await restoreRaidLock(guild, raid);
        else setTimeout(() => restoreRaidLock(guild, raid).catch(console.error), remaining);
      }
    }
  });

  client.on("guildMemberAdd", async member => {
    const c = conf(member.guild.id), raid = c.antiRaid;
    if (raid) {
      const now = Date.now(), list = (raidJoins.get(member.guild.id)||[]).filter(t=>now-t < raid.windowSeconds*1000);
      list.push(now); raidJoins.set(member.guild.id,list);
      if (list.length >= raid.joins && !raid.lockedUntil) {
        const channel = await member.guild.channels.fetch(raid.lockChannelId).catch(()=>null);
        if (channel) {
          const everyone = member.guild.roles.everyone;
          const overwrite = channel.permissionOverwrites.cache.get(everyone.id);
          const previousSend = overwrite?.deny.has(PermissionFlagsBits.SendMessages) ? false : overwrite?.allow.has(PermissionFlagsBits.SendMessages) ? true : null;
          const applied = await channel.permissionOverwrites.edit(everyone,{SendMessages:false},"Automatic anti-raid join spike protection").then(()=>true).catch(()=>false);
          if (!applied) return;
          raid.lockedUntil = now + raid.lockMinutes*60000; raid.previousSend = previousSend;
          await save();
          const log = raid.logChannelId && await member.guild.channels.fetch(raid.logChannelId).catch(()=>null);
          if (log?.isTextBased()) await log.send("🚨 **Possible raid detected.** "+list.length+" members joined within "+raid.windowSeconds+" seconds. "+channel+" is temporarily locked.");
          setTimeout(() => restoreRaidLock(member.guild, raid).catch(console.error), raid.lockMinutes*60000);
        }
      }
    }
    await refreshStats(member.guild);
  });
  client.on("guildMemberRemove", member => refreshStats(member.guild));
  client.on("voiceStateUpdate", async (oldState,newState) => {
    const guild=newState.guild,c=conf(guild.id),temp=c.tempVoice;
    if(temp && newState.channelId===temp.lobbyChannelId && oldState.channelId!==newState.channelId && newState.member) {
      let room=null;
      try {
        const member=newState.member;
        const botMember=guild.members.me || await guild.members.fetchMe();
        const needed=[PermissionFlagsBits.ManageChannels,PermissionFlagsBits.MoveMembers,PermissionFlagsBits.ViewChannel,PermissionFlagsBits.Connect];
        if(!botMember.permissions.has(needed)) throw new Error("Rux needs Manage Channels, Move Members, View Channel and Connect permissions for temporary voice rooms.");
        let category=null;
        if(temp.categoryId) {
          category=await guild.channels.fetch(temp.categoryId);
          if(!category || category.type!==ChannelType.GuildCategory) throw new Error("The configured temporary voice category no longer exists.");
        }
        const safeName=String(member.displayName||member.user.username).toLowerCase().replace(/[^a-z0-9-]/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"").slice(0,85)||"member";
        room=await guild.channels.create({
          name:"temp-"+safeName,type:ChannelType.GuildVoice,
          ...(category?{parent:category.id}:{}),
          permissionOverwrites:[
            {id:guild.roles.everyone.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.Connect]},
            {id:member.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.Connect,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.MoveMembers]}
          ],
          reason:"Temporary voice room created for "+member.user.tag
        });
        ownedVoice.set(room.id,true);
        if(member.voice.channelId===temp.lobbyChannelId) await member.voice.setChannel(room,"Move member into their temporary voice room");
        else if(room.members.size===0){ownedVoice.delete(room.id);await room.delete("Creator left the lobby before the room was ready");}
      } catch(error) {
        if(room && room.members.size===0) await room.delete("Temporary voice room setup failed").catch(()=>{});
        console.error("[TempVoice] Could not create or move member into a temporary voice room:",error);
      }
    }
    const old=oldState.channel;
    if(old && ownedVoice.has(old.id) && old.members.size===0) {
      ownedVoice.delete(old.id);
      await old.delete("Temporary voice channel is empty").catch(error=>console.error("[TempVoice] Could not delete empty room:",error));
    }
  });

  client.on("messageCreate", async message => {
    if (message.author.bot) return;
    if (!message.guild) {
      if (message.content.trim() || message.attachments.size) await openModmail(client,message.author,message).catch(console.error);
      return;
    }
    const ticket=store.modmail[message.channel.id];
    if(ticket && !ticket.closed && message.member) {
      const banned = store.modmailBans?.[ticket.guildId]?.[ticket.userId];
      if (banned) return;
      const user=await client.users.fetch(ticket.userId).catch(()=>null);
      if(user) {
        const reply = message.content.slice(0,3500);
        const sent = await user.send({embeds:[new EmbedBuilder().setColor(0xff9417).setAuthor({name:message.author.tag,iconURL:message.author.displayAvatarURL()}).setDescription(reply).setFooter({text:"Support team reply"})]}).catch(()=>null);
        if (sent && client.dashboardRecordDmMessage) await client.dashboardRecordDmMessage(user,{direction:"out",content:reply,createdAt:Date.now()}).catch(console.error);
      }
      return;
    }
    const c=conf(message.guild.id), content=message.content.trim();
    const afkKey=(guildId,userId)=>guildId+":"+userId;
    const ownAfk=afkUsers.get(afkKey(message.guild.id,message.author.id));
    if (ownAfk) {
      afkUsers.delete(afkKey(message.guild.id,message.author.id));
      await message.reply({content:"Welcome back! I've removed your AFK status.",allowedMentions:{parse:[]}}).catch(()=>{});
    } else if (content) {
      const mentioned=[...message.mentions.users.values()].filter(u=>!u.bot && afkUsers.has(afkKey(message.guild.id,u.id)));
      for (const user of mentioned.slice(0,5)) {
        const data=afkUsers.get(afkKey(message.guild.id,user.id));
        await message.reply({content:"**"+user.username+"** is AFK"+(data.reason?" — "+data.reason:"")+".",allowedMentions:{parse:[]}}).catch(()=>{});
      }
    }
    const sticky=c.stickyMessages?.[message.channel.id];
    if (sticky && content) {
      const previous=sticky.messageId ? await message.channel.messages.fetch(sticky.messageId).catch(()=>null) : null;
      if (previous) await previous.delete().catch(()=>{});
      const posted=await message.channel.send({content:sticky.content,allowedMentions:{parse:[]} }).catch(()=>null);
      if(posted){sticky.messageId=posted.id;await save();}
    }
    if(!content) return;
    if (client.user && message.mentions.has(client.user.id)) {
      const commandText = content.replace(new RegExp("<@!?" + client.user.id + ">", "g"), "").trim().replace(/^!/, "").trim();
      const command = commandText.split(/\s+/)[0]?.toLowerCase() || "";
      const args = commandText.slice(command.length).trim();
      if (command === "help" || command === "commands") {
        await message.reply({content:"**" + message.guild.name + " • Bot commands**\nMention me with **ping**, **server**, **help**, or a custom command. You can also use the server’s slash commands such as /rank, /ticket and /giveaway.",allowedMentions:{parse:[]}}).catch(()=>{});
      } else if (command === "ping") {
        await message.reply({content:"🏓 Pong! Gateway latency: **" + client.ws.ping + "ms**",allowedMentions:{parse:[]}}).catch(()=>{});
      } else if (command === "server") {
        await message.reply({content:"🌐 **" + message.guild.name + "**\nMembers: **" + message.guild.memberCount + "**\nServer ID: `" + message.guild.id + "`",allowedMentions:{parse:[]}}).catch(()=>{});
      } else if (command && c.customCommands[command]) {
        const response = String(c.customCommands[command]).replaceAll("{server}", message.guild.name).replaceAll("{user}", message.author.toString()).replaceAll("{username}", message.author.username).replaceAll("{args}", args);
        await message.reply({content:response,allowedMentions:{parse:[]}}).catch(()=>{});
      } else if (!command && c.mentionReply) {
        const response = String(c.mentionReply).replaceAll("{server}", message.guild.name).replaceAll("{user}", message.author.toString()).replaceAll("{username}", message.author.username);
        await message.reply({content:response,allowedMentions:{parse:[]}}).catch(()=>{});
      }
    }
    const match=/^!([a-z0-9_-]{2,24})$/i.exec(content);
    if(match && c.customCommands[match[1].toLowerCase()]) await message.reply({content:c.customCommands[match[1].toLowerCase()],allowedMentions:{parse:[]}}).catch(()=>{});
    const lower=content.toLowerCase();
    const responder=(c.responders||[]).find(r=>lower.includes(r.trigger.toLowerCase()));
    if(responder) await message.reply({content:responder.response,allowedMentions:{parse:[]}}).catch(()=>{});
  });

  client.on("interactionCreate", async interaction => {
    try {
      if (interaction.isButton() && interaction.customId.startsWith("advanced-modmail-change:")) {
        const [, userId, sourceChannelId] = interaction.customId.split(":");
        if (interaction.user.id !== userId) return interaction.reply({ content: "This Modmail control belongs to another member." });
        const sourceTicket = store.modmail[sourceChannelId];
        const guilds = (await eligibleModmailGuilds(client, userId)).filter(g => !sourceTicket || g.id !== sourceTicket.guildId);
        if (!guilds.length) return interaction.reply({ content: "There are no other configured servers you share with Rux. Your current Modmail server is still selected." });
        if (guilds.length === 1) {
          await interaction.deferUpdate();
          const user = await client.users.fetch(userId);
          await createModmailTicket(client, user, guilds[0], { content: "The member requested to change the server for this conversation.", attachments: new Map() }, sourceChannelId);
          return;
        }
        return interaction.reply({
          content: "Which server should handle your conversation instead?",
          components: [modmailPickerRow(userId, guilds, sourceChannelId)],
        });
      }
      if (interaction.isStringSelectMenu() && interaction.customId.startsWith("advanced-modmail-select:")) {
        const [, userId, sourceChannelId] = interaction.customId.split(":");
        if (interaction.user.id !== userId) return interaction.reply({ content: "This server selector belongs to another member." });
        const targetGuildId = interaction.values[0];
        const guilds = await eligibleModmailGuilds(client, userId);
        const guild = guilds.find(g => g.id === targetGuildId);
        if (!guild) return interaction.reply({ content: "That server is no longer available for Modmail. Please try again." });
        const user = await client.users.fetch(userId);
        await interaction.deferUpdate();
        const originalMessage = sourceChannelId === "new"
          ? (pendingModmail.get(userId) || { content: "The member selected this server for their support conversation.", attachments: new Map() })
          : { content: "The member requested to change the server for this conversation.", attachments: new Map() };
        if (sourceChannelId === "new") pendingModmail.delete(userId);
        await createModmailTicket(client, user, guild, originalMessage, sourceChannelId === "new" ? "" : sourceChannelId);
        return;
      }
      if (interaction.isStringSelectMenu() && interaction.customId.startsWith("advanced-modmail-transfer:")) {
        const sourceChannelId = interaction.customId.split(":")[1];
        const ticket = store.modmail[sourceChannelId];
        if (!ticket || ticket.closed || interaction.channelId !== sourceChannelId) return interaction.reply({ content: "This Modmail ticket is no longer open.", flags: MessageFlags.Ephemeral });
        const staffRoleId = conf(ticket.guildId).modmailStaffRoleId;
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageMessages) && !interaction.member?.roles?.cache?.has(staffRoleId)) {
          return interaction.reply({ content: "Only this server's Modmail staff can transfer the ticket.", flags: MessageFlags.Ephemeral });
        }
        const targetGuildId = interaction.values[0];
        const eligible = await eligibleModmailGuilds(client, ticket.userId);
        const targetGuild = eligible.find(g => g.id === targetGuildId && g.id !== ticket.guildId);
        if (!targetGuild) return interaction.reply({ content: "The member is not in that configured server, or Modmail is no longer available there.", flags: MessageFlags.Ephemeral });
        const user = await client.users.fetch(ticket.userId);
        await interaction.deferUpdate();
        await createModmailTicket(client, user, targetGuild, {
          content: "Staff transferred this conversation from " + interaction.guild.name + ". Please review the previous ticket for context.",
          attachments: new Map()
        }, sourceChannelId);
        return;
      }
      if (interaction.isButton() && interaction.customId.startsWith("advanced-modmail-close:")) {
        const id=interaction.customId.split(":")[1],ticket=store.modmail[id];
        if(!ticket || ticket.closed || interaction.channelId!==id) return interaction.reply({content:"This ticket is already closed.",flags:MessageFlags.Ephemeral});
        const member=interaction.member;
        if(!member?.permissions?.has(PermissionsBitField.Flags.ManageMessages) && !member?.roles?.cache?.has(conf(ticket.guildId).modmailStaffRoleId)) return interaction.reply({content:"Only support staff can close this ticket.",flags:MessageFlags.Ephemeral});
        ticket.closed=true; await save();
        await interaction.reply({content:"Ticket closed. This channel will be deleted in 5 seconds.",flags:MessageFlags.Ephemeral});
        await interaction.channel.delete("Modmail ticket closed").catch(()=>{});
        return;
      }
      if(!interaction.isChatInputCommand()) return;
      const name=interaction.commandName, sub=interaction.options.getSubcommand(false), c=conf(interaction.guildId);
      if(name==="afk") {
        const key=interaction.guildId+":"+interaction.user.id;
        if(sub==="clear") {
          if(!afkUsers.has(key)) return interaction.reply({content:"You are not marked as AFK.",flags:MessageFlags.Ephemeral});
          afkUsers.delete(key);
          return interaction.reply({content:"Your AFK status has been cleared."});
        }
        const reason=interaction.options.getString("reason")||"AFK";
        afkUsers.set(key,{reason,at:Date.now()});
        return interaction.reply({content:"You are now marked as AFK: **"+reason+"**",allowedMentions:{parse:[]}});
      }
      if(name==="sticky") {
        const channel=interaction.options.getChannel("channel",true);
        c.stickyMessages ||= {};
        if(sub==="remove") {
          const old=c.stickyMessages[channel.id];
          if(old?.messageId) {const msg=await channel.messages.fetch(old.messageId).catch(()=>null);if(msg) await msg.delete().catch(()=>{});}
          delete c.stickyMessages[channel.id];await save();
          return interaction.reply({content:"Sticky message removed from "+channel+".",flags:MessageFlags.Ephemeral});
        }
        const content=interaction.options.getString("message",true);
        const old=c.stickyMessages[channel.id];
        if(old?.messageId) {const msg=await channel.messages.fetch(old.messageId).catch(()=>null);if(msg) await msg.delete().catch(()=>{});}
        const posted=await channel.send({content,allowedMentions:{parse:[]}});
        c.stickyMessages[channel.id]={content,messageId:posted.id};await save();
        return interaction.reply({content:"Sticky message set in "+channel+". It will be reposted after members chat.",flags:MessageFlags.Ephemeral});
      }
      if(name==="antiraid") {
        if(sub==="disable"){c.antiRaid=null;await save();return interaction.reply({content:"Anti-raid protection disabled.",flags:MessageFlags.Ephemeral});}
        const lock=interaction.options.getChannel("lock_channel",true),log=interaction.options.getChannel("log_channel");
        c.antiRaid={lockChannelId:lock.id,logChannelId:log?.id||"",joins:interaction.options.getInteger("joins",true),windowSeconds:interaction.options.getInteger("seconds",true),lockMinutes:interaction.options.getInteger("lock_minutes",true),lockedUntil:0,previousDeny:false};
        await save();return interaction.reply({content:"Anti-raid enabled. If the configured number of members join in the selected time window, I will temporarily block @everyone from sending messages in "+lock+".",flags:MessageFlags.Ephemeral});
      }
      if(name==="customcmd") {
        const key=interaction.options.getString("name",true).toLowerCase().replace(/^!/,"");
        if(!/^[a-z0-9_-]{2,24}$/.test(key)) return interaction.reply({content:"Use 2–24 letters, numbers, underscores or hyphens.",flags:MessageFlags.Ephemeral});
        if(sub==="delete") delete c.customCommands[key]; else c.customCommands[key]=interaction.options.getString("response",true);
        await save();return interaction.reply({content:sub==="delete"?"Custom command deleted.":"Created **!"+key+"**. Members can use it in chat.",flags:MessageFlags.Ephemeral});
      }
      if(name==="mentionreply") {
        c.mentionReply=sub==="disable" ? "" : interaction.options.getString("response",true);
        await save();
        return interaction.reply({content:sub==="disable"?"Mention replies disabled.":"Mention reply updated. I will now reply whenever a member mentions me.",flags:MessageFlags.Ephemeral});
      }
      if(name==="autoresponder") {
        const trigger=interaction.options.getString("trigger",true).trim();
        if(sub==="remove") c.responders=(c.responders||[]).filter(r=>r.trigger.toLowerCase()!==trigger.toLowerCase());
        else {c.responders||=[];c.responders=c.responders.filter(r=>r.trigger.toLowerCase()!==trigger.toLowerCase());c.responders.push({trigger,response:interaction.options.getString("response",true)});}
        await save();return interaction.reply({content:sub==="remove"?"Autoresponder removed.":"Autoresponder saved. It replies when a message contains that phrase.",flags:MessageFlags.Ephemeral});
      }
      if(name==="tempvoice") {
        if(sub==="disable"){c.tempVoice=null;await save();return interaction.reply({content:"Temporary voice channels disabled.",flags:MessageFlags.Ephemeral});}
        const lobby=interaction.options.getChannel("lobby",true),category=interaction.options.getChannel("category");
        const botMember=interaction.guild.members.me || await interaction.guild.members.fetchMe();
        const needed=[PermissionFlagsBits.ManageChannels,PermissionFlagsBits.MoveMembers,PermissionFlagsBits.ViewChannel,PermissionFlagsBits.Connect];
        if(!botMember.permissions.has(needed)) return interaction.reply({content:"The bot needs **Manage Channels**, **Move Members**, **View Channel** and **Connect** permissions before temporary voice rooms can work.",flags:MessageFlags.Ephemeral});
        if(category && category.type!==ChannelType.GuildCategory) return interaction.reply({content:"Choose a valid category channel.",flags:MessageFlags.Ephemeral});
        c.tempVoice={lobbyChannelId:lobby.id,categoryId:category?.id||""};await save();
        return interaction.reply({content:"Temporary voice channels enabled. Members joining "+lobby+" will receive their own room.",flags:MessageFlags.Ephemeral});
      }
      if(name==="serverstats") {
        if(sub==="disable"){
          const cat=await interaction.guild.channels.fetch(c.statsCategoryId).catch(()=>null);
          if(cat) for(const ch of cat.children.cache.values()) if(["Members:","Humans:","Bots:"].some(x=>ch.name.startsWith(x))) await ch.delete().catch(()=>{});
          c.statsCategoryId="";await save();return interaction.reply({content:"Server-stat counters removed.",flags:MessageFlags.Ephemeral});
        }
        const category=interaction.options.getChannel("category",true);c.statsCategoryId=category.id;await interaction.guild.members.fetch().catch(()=>{});
        for(const [label,count] of [["Members",interaction.guild.memberCount],["Humans",interaction.guild.members.cache.filter(m=>!m.user.bot).size],["Bots",interaction.guild.members.cache.filter(m=>m.user.bot).size]]) {
          if(!interaction.guild.channels.cache.some(x=>x.parentId===category.id&&x.name.startsWith(label+":"))) await interaction.guild.channels.create({name:label+": "+count,type:ChannelType.GuildVoice,parent:category.id,permissionOverwrites:[{id:interaction.guild.roles.everyone.id,deny:[PermissionFlagsBits.Connect]}]}).catch(()=>{});
        }
        await save();return interaction.reply({content:"Created live member, human and bot counters in "+category+".",flags:MessageFlags.Ephemeral});
      }
      if(name==="modmail") {
        if(sub==="disable"){c.modmailCategoryId="";c.modmailStaffRoleId="";await save();return interaction.reply({content:"Modmail disabled for this server.",flags:MessageFlags.Ephemeral});}
        c.modmailCategoryId=interaction.options.getChannel("category",true).id;c.modmailStaffRoleId=interaction.options.getRole("staff_role",true).id;await save();
        return interaction.reply({content:"Modmail enabled. Members can DM me to open a private staff ticket.",flags:MessageFlags.Ephemeral});
      }
      if(name==="modmailban") {
        const staffRoleId=conf(interaction.guildId).modmailStaffRoleId;
        if(!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageMessages) && !interaction.member?.roles?.cache?.has(staffRoleId))
          return interaction.reply({content:"Only configured modmail staff or members with Manage Messages can manage modmail restrictions.",flags:MessageFlags.Ephemeral});
        store.modmailBans ||= {};
        const bans = store.modmailBans[interaction.guildId] ||= {};
        if(sub==="add") {
          const user=interaction.options.getUser("user",true);
          const reason=interaction.options.getString("reason",true);
          if(user.bot) return interaction.reply({content:"Bots cannot be blocked from modmail.",flags:MessageFlags.Ephemeral});
          bans[user.id]={reason,moderatorId:interaction.user.id,createdAt:Date.now()};
          await save();
          return interaction.reply({content:"**"+user.tag+"** is now blocked from using modmail. They will not be able to open new tickets or reply to existing ones.",flags:MessageFlags.Ephemeral});
        }
        if(sub==="remove") {
          const user=interaction.options.getUser("user",true);
          if(!bans[user.id]) return interaction.reply({content:"That user is not blocked from modmail.",flags:MessageFlags.Ephemeral});
          delete bans[user.id]; await save();
          return interaction.reply({content:"**"+user.tag+"** can use modmail again.",flags:MessageFlags.Ephemeral});
        }
        const entries=Object.entries(bans);
        const description=entries.length ? entries.slice(0,25).map(([userId,data])=>"<@"+userId+"> — "+String(data.reason||"No reason").slice(0,180)).join("\n") : "No members are currently blocked from modmail.";
        return interaction.reply({content:"**Modmail restrictions ("+entries.length+")**\n"+description,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
      }
      if(name==="modmailclose") {
        const ticket=store.modmail[interaction.channelId];
        if(!ticket || ticket.closed) return interaction.reply({content:"This is not an open modmail ticket.",flags:MessageFlags.Ephemeral});
        const staff=conf(ticket.guildId).modmailStaffRoleId;
        if(!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageMessages) && !interaction.member.roles.cache.has(staff)) return interaction.reply({content:"Only support staff can close this ticket.",flags:MessageFlags.Ephemeral});
        ticket.closed=true;await save();await interaction.reply({content:"Ticket closed. Deleting this channel in 5 seconds."});setTimeout(()=>interaction.channel.delete("Modmail closed").catch(()=>{}),5000);
      }
    } catch(e) {
      console.error("Advanced feature error:",e);
      const msg="Couldn't complete that feature: "+(e.message||"Unknown error.");
      if(interaction.deferred||interaction.replied) await interaction.followUp({content:msg,flags:MessageFlags.Ephemeral}).catch(()=>{});
      else await interaction.reply({content:msg,flags:MessageFlags.Ephemeral}).catch(()=>{});
    }
  });
}
module.exports = { installAdvancedFeatures };
