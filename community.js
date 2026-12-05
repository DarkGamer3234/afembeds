const fs = require("node:fs/promises");
const path = require("node:path");
const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, PermissionsBitField, ChannelType, MessageFlags
} = require("discord.js");

const DATA = path.join(__dirname, "community-data.json");
const SUGGESTIONS = path.join(__dirname, "suggestions-data.json");
const REMINDERS = path.join(__dirname, "reminders-data.json");
let data = { guilds: {}, invites: {} };
let suggestions = {};
let reminders = {};
const reminderTimers = new Map();
const inviteCache = new Map();

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") console.error("Community data read failed:", e); return fallback; }
}
async function writeJson(file, value) {
  const temp = file + ".tmp";
  await fs.writeFile(temp, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(temp, file);
}
function cfg(guildId) {
  if (!data.guilds[guildId]) data.guilds[guildId] = {
    welcomeChannelId: "", welcomeMessage: "Welcome {user} to **{server}**! You are member #{memberCount}.",
    goodbyeChannelId: "", goodbyeMessage: "**{username}** has left {server}.",
    autoRoleId: "", suggestionChannelId: "", starboardChannelId: "", starboardThreshold: 3,
    eventLogChannelId: "", levelRewards: [], inviteCounts: {}
  };
  return data.guilds[guildId];
}
function isManager(i) { return i.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild) || i.memberPermissions?.has(PermissionsBitField.Flags.Administrator); }
function parseDuration(raw) {
  const m = /^(\d+)(s|m|h|d)$/i.exec(String(raw || "").trim());
  if (!m) return 0;
  const n = Number(m[1]), unit = m[2].toLowerCase();
  const ms = n * ({s:1000,m:60000,h:3600000,d:86400000}[unit]);
  return Number.isSafeInteger(ms) && ms > 0 && ms <= 30 * 86400000 ? ms : 0;
}
function channelOption(o, name, description) {
  return o.setName(name).setDescription(description).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true);
}
const commands = [
  new SlashCommandBuilder().setName("welcome").setDescription("Configure welcome messages.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("setup").setDescription("Set the welcome channel and message.")
      .addChannelOption(o => channelOption(o,"channel","Where welcomes are sent"))
      .addStringOption(o => o.setName("message").setDescription("Use {user}, {username}, {server}, {memberCount}").setMaxLength(1500).setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Disable welcome messages.")),
  new SlashCommandBuilder().setName("goodbye").setDescription("Configure goodbye messages.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("setup").setDescription("Set the goodbye channel and message.")
      .addChannelOption(o => channelOption(o,"channel","Where goodbye messages are sent"))
      .addStringOption(o => o.setName("message").setDescription("Use {username}, {server}, {memberCount}").setMaxLength(1500).setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Disable goodbye messages.")),
  new SlashCommandBuilder().setName("autorole").setDescription("Automatically give new members a role.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("set").setDescription("Set the role for new members.")
      .addRoleOption(o => o.setName("role").setDescription("Role to give").setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Disable automatic roles.")),
  new SlashCommandBuilder().setName("reactionrole").setDescription("Create self-assignable role buttons.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("create").setDescription("Post one self-assignable role button.")
      .addChannelOption(o => channelOption(o,"channel","Where to post the button"))
      .addRoleOption(o => o.setName("role").setDescription("Role members can toggle").setRequired(true))
      .addStringOption(o => o.setName("label").setDescription("Button label").setMaxLength(80).setRequired(true)))
    .addSubcommand(s => s.setName("panel").setDescription("Post multiple self-assignable roles in one panel (up to five).")
      .addChannelOption(o => channelOption(o,"channel","Where to post the role panel"))
      .addRoleOption(o => o.setName("role1").setDescription("First role").setRequired(true))
      .addRoleOption(o => o.setName("role2").setDescription("Second role").setRequired(false))
      .addRoleOption(o => o.setName("role3").setDescription("Third role").setRequired(false))
      .addRoleOption(o => o.setName("role4").setDescription("Fourth role").setRequired(false))
      .addRoleOption(o => o.setName("role5").setDescription("Fifth role").setRequired(false))),
  new SlashCommandBuilder().setName("suggestions").setDescription("Configure the suggestions channel.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("setup").setDescription("Set the suggestions channel.")
      .addChannelOption(o => channelOption(o,"channel","Where suggestions are posted")))
    .addSubcommand(s => s.setName("disable").setDescription("Disable suggestions.")),
  new SlashCommandBuilder().setName("suggest").setDescription("Submit a suggestion to the server.")
    .addStringOption(o => o.setName("idea").setDescription("Your suggestion").setMinLength(8).setMaxLength(1500).setRequired(true)),
  new SlashCommandBuilder().setName("starboard").setDescription("Configure the server starboard.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("setup").setDescription("Set starboard channel and reaction threshold.")
      .addChannelOption(o => channelOption(o,"channel","Where starred messages are posted"))
      .addIntegerOption(o => o.setName("threshold").setDescription("Star reactions required").setMinValue(1).setMaxValue(20).setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Disable the starboard.")),
  new SlashCommandBuilder().setName("eventlogs").setDescription("Configure server event logging.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("set").setDescription("Set the event log channel.")
      .addChannelOption(o => channelOption(o,"channel","Where events are logged")))
    .addSubcommand(s => s.setName("disable").setDescription("Disable event logs.")),
  new SlashCommandBuilder().setName("levelreward").setDescription("Give members roles when they reach XP levels.")
    .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageGuild)
    .addSubcommand(s => s.setName("set").setDescription("Add or replace a level reward.")
      .addIntegerOption(o => o.setName("level").setDescription("Required level").setMinValue(1).setMaxValue(500).setRequired(true))
      .addRoleOption(o => o.setName("role").setDescription("Reward role").setRequired(true)))
    .addSubcommand(s => s.setName("remove").setDescription("Remove a level reward.")
      .addIntegerOption(o => o.setName("level").setDescription("Level reward to remove").setMinValue(1).setMaxValue(500).setRequired(true))),
  new SlashCommandBuilder().setName("remind").setDescription("Set a personal reminder.")
    .addStringOption(o => o.setName("in").setDescription("Examples: 10m, 2h, 1d (maximum 30d)").setRequired(true))
    .addStringOption(o => o.setName("message").setDescription("What should I remind you about?").setMaxLength(500).setRequired(true)),
  new SlashCommandBuilder().setName("invites").setDescription("View invite counts and the server invite leaderboard.")
    .addUserOption(o => o.setName("user").setDescription("Member to check").setRequired(false))
];
function roleButton(roleId, label) {
  return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("community-role:" + roleId).setLabel(label).setStyle(ButtonStyle.Primary));
}
async function sendLog(guild, title, description) {
  const channelId = cfg(guild.id).eventLogChannelId;
  if (!channelId) return;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (channel?.isTextBased()) await channel.send({ embeds: [new EmbedBuilder().setColor(0xff9417).setTitle(title).setDescription(description.slice(0,4000)).setTimestamp()] }).catch(() => {});
}
function format(template, member) {
  return String(template || "").replaceAll("{user}", "<@" + member.id + ">")
    .replaceAll("{username}", member.user.username)
    .replaceAll("{server}", member.guild.name)
    .replaceAll("{memberCount}", String(member.guild.memberCount));
}
async function scheduleReminder(client, r) {
  const delay = r.dueAt - Date.now();
  if (delay <= 0) return deliverReminder(client, r);
  const timer = setTimeout(() => deliverReminder(client, r).catch(console.error), Math.min(delay, 2147480000));
  reminderTimers.set(r.id, timer);
}
async function deliverReminder(client, r) {
  if (r.dueAt > Date.now()) return scheduleReminder(client, r);
  const timer = reminderTimers.get(r.id); if (timer) clearTimeout(timer);
  reminderTimers.delete(r.id); delete reminders[r.id]; await writeJson(REMINDERS, reminders);
  const user = await client.users.fetch(r.userId).catch(() => null);
  if (user) await user.send("⏰ Reminder: " + r.message).catch(() => {});
}
async function loadInviteSnapshot(guild) {
  try {
    const invites = await guild.invites.fetch();
    inviteCache.set(guild.id, new Map(invites.map(i => [i.code, i.uses || 0])));
  } catch { /* The bot needs Manage Server to inspect invite uses. */ }
}
async function updateInviteSnapshot(guild) { await loadInviteSnapshot(guild); }

function installCommunityFeatures(client, baseCommands) {
  baseCommands.push(...commands);
  client.dashboardGetCommunitySettings = guildId => cfg(guildId);
  client.dashboardSaveCommunitySettings = () => writeJson(DATA, data);
  client.applyLevelRewards = async (guild, userId, level) => {
    const c = cfg(guild.id);
    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) return;
    for (const reward of c.levelRewards || []) {
      if (level >= reward.level && !member.roles.cache.has(reward.roleId)) {
        const role = await guild.roles.fetch(reward.roleId).catch(() => null);
        if (role && role.editable) await member.roles.add(role, guild.name + " XP level reward").catch(() => {});
      }
    }
  };
  client.once("clientReady", async () => {
    data = await readJson(DATA, { guilds: {}, invites: {} });
    suggestions = await readJson(SUGGESTIONS, {});
    reminders = await readJson(REMINDERS, {});
    for (const guild of client.guilds.cache.values()) await loadInviteSnapshot(guild);
    for (const r of Object.values(reminders)) scheduleReminder(client, r).catch(console.error);
  });
  client.on("guildCreate", guild => loadInviteSnapshot(guild));
  client.on("guildMemberAdd", async member => {
    const c = cfg(member.guild.id);
    if (c.autoRoleId) {
      const role = await member.guild.roles.fetch(c.autoRoleId).catch(() => null);
      if (role?.editable) await member.roles.add(role, "Configured automatic member role").catch(() => {});
    }
    if (c.welcomeChannelId) {
      const ch = await member.guild.channels.fetch(c.welcomeChannelId).catch(() => null);
      if (ch?.isTextBased()) await ch.send({ content: format(c.welcomeMessage, member), allowedMentions: { users: [member.id] } }).catch(() => {});
    }
    try {
      const invites = await member.guild.invites.fetch();
      const before = inviteCache.get(member.guild.id) || new Map();
      const used = invites.find(inv => (inv.uses || 0) > (before.get(inv.code) || 0));
      inviteCache.set(member.guild.id, new Map(invites.map(i => [i.code, i.uses || 0])));
      if (used?.inviter) {
        const g = cfg(member.guild.id);
        g.inviteCounts[used.inviter.id] = (g.inviteCounts[used.inviter.id] || 0) + 1;
        data.invites[member.guild.id] = g.inviteCounts;
        await writeJson(DATA, data);
        await sendLog(member.guild, "Invite used", member.user.tag + " joined using an invite from " + used.inviter.tag + ".");
      }
    } catch {}
    await sendLog(member.guild, "Member joined", member.user.tag + " (" + member.id + ") joined the server.");
  });
  client.on("guildMemberRemove", async member => {
    const c = cfg(member.guild.id);
    if (c.goodbyeChannelId) {
      const ch = await member.guild.channels.fetch(c.goodbyeChannelId).catch(() => null);
      if (ch?.isTextBased()) await ch.send({ content: String(c.goodbyeMessage || "").replaceAll("{username}", member.user.username).replaceAll("{server}", member.guild.name).replaceAll("{memberCount}", String(member.guild.memberCount)) }).catch(() => {});
    }
    await sendLog(member.guild, "Member left", member.user.tag + " (" + member.id + ") left the server.");
  });
  client.on("guildMemberUpdate", async (oldMember, newMember) => {
    const before = oldMember.roles.cache, after = newMember.roles.cache;
    const added = after.filter(r => !before.has(r.id)).map(r => r.name);
    const removed = before.filter(r => !after.has(r.id)).map(r => r.name);
    if (added.length || removed.length) await sendLog(newMember.guild, "Member roles updated", newMember.user.tag + "\nAdded: " + (added.join(", ") || "None") + "\nRemoved: " + (removed.join(", ") || "None"));
  });
  client.on("messageDelete", async message => {
    if (!message.guild || message.author?.bot) return;
    await sendLog(message.guild, "Message deleted", "Author: " + (message.author?.tag || "Unknown") + "\nChannel: " + message.channel + "\nContent: " + (message.content || "[No text content]").slice(0,2500));
  });
  client.on("messageUpdate", async (oldMessage, newMessage) => {
    if (!newMessage.guild || newMessage.author?.bot || oldMessage.content === newMessage.content) return;
    await sendLog(newMessage.guild, "Message edited", "Author: " + newMessage.author.tag + "\nChannel: " + newMessage.channel + "\nBefore: " + (oldMessage.content || "[empty]").slice(0,1000) + "\nAfter: " + (newMessage.content || "[empty]").slice(0,1000));
  });
  client.on("messageReactionAdd", async (reaction, user) => {
    try {
      if (reaction.partial) await reaction.fetch();
      if (reaction.message.partial) await reaction.message.fetch();
      const message = reaction.message;
      if (!message.guild || user.bot || reaction.emoji.name !== "⭐") return;
      const c = cfg(message.guild.id);
      if (!c.starboardChannelId || reaction.count < (c.starboardThreshold || 3)) return;
      if (message.author?.bot) return;
      const existing = Object.values(suggestions).find(x => x.starMessageId === message.id);
      if (existing) return;
      const target = await message.guild.channels.fetch(c.starboardChannelId).catch(() => null);
      if (!target?.isTextBased()) return;
      const embed = new EmbedBuilder().setColor(0xffd34d).setAuthor({ name: message.author.tag, iconURL: message.author.displayAvatarURL() })
        .setDescription((message.content || "[Attachment / embed]").slice(0,3500))
        .addFields({ name: "Source", value: "[Jump to message](" + message.url + ")" })
        .setTimestamp(message.createdAt);
      const posted = await target.send({ content: "⭐ **" + reaction.count + "** in " + message.channel, embeds: [embed] }).catch(() => null);
      if (posted) { suggestions["star:" + message.id] = { starMessageId: message.id, boardMessageId: posted.id }; await writeJson(SUGGESTIONS, suggestions); }
    } catch {}
  });
  client.on("interactionCreate", async interaction => {
    try {
      if (interaction.isButton() && interaction.customId.startsWith("community-role:")) {
        const roleId = interaction.customId.split(":")[1];
        const role = await interaction.guild.roles.fetch(roleId).catch(() => null);
        if (!role || !role.editable) return interaction.reply({ content: "I cannot assign that role. Check my role position and permissions.", flags: MessageFlags.Ephemeral });
        const member = await interaction.guild.members.fetch(interaction.user.id);
        if (member.roles.cache.has(roleId)) { await member.roles.remove(role); await interaction.reply({ content: "Removed " + role.name + ".", flags: MessageFlags.Ephemeral }); }
        else { await member.roles.add(role); await interaction.reply({ content: "Added " + role.name + ".", flags: MessageFlags.Ephemeral }); }
        return;
      }
      if (interaction.isButton() && interaction.customId.startsWith("suggest-vote:")) {
        const [, direction, suggestionId] = interaction.customId.split(":");
        const record = suggestions[suggestionId];
        if (!record) return interaction.reply({ content: "This suggestion is no longer available.", flags: MessageFlags.Ephemeral });
        record.votes ||= {};
        const old = record.votes[interaction.user.id];
        if (old === direction) delete record.votes[interaction.user.id]; else record.votes[interaction.user.id] = direction;
        const up = Object.values(record.votes).filter(v => v === "up").length;
        const down = Object.values(record.votes).filter(v => v === "down").length;
        await writeJson(SUGGESTIONS, suggestions);
        const embed = EmbedBuilder.from(interaction.message.embeds[0]).setFooter({ text: "👍 " + up + " • 👎 " + down + " • Suggestion ID: " + suggestionId });
        await interaction.update({ embeds: [embed] }); return;
      }
    } catch (e) {
      console.error("Community interaction failed:", e);
      if (!interaction.replied && !interaction.deferred) await interaction.reply({ content: "That action could not be completed.", flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  });
  client.on("interactionCreate", async interaction => {
    if (!interaction.isChatInputCommand()) return;
    try {
      const name = interaction.commandName;
      const sub = interaction.options.getSubcommand(false);
      if (["welcome","goodbye","autorole","suggestions","starboard","eventlogs","levelreward","reactionrole"].includes(name) && !isManager(interaction)) {
        await interaction.reply({ content: "You need Manage Server to configure this feature.", flags: MessageFlags.Ephemeral }); return;
      }
      const c = interaction.guildId ? cfg(interaction.guildId) : null;
      if (name === "welcome" || name === "goodbye") {
        const isWelcome = name === "welcome";
        if (sub === "disable") {
          if (isWelcome) c.welcomeChannelId = ""; else c.goodbyeChannelId = "";
          await writeJson(DATA, data);
          await interaction.reply({ content: name + " messages disabled.", flags: MessageFlags.Ephemeral }); return;
        }
        const channel = interaction.options.getChannel("channel");
        const message = interaction.options.getString("message");
        if (isWelcome) { c.welcomeChannelId = channel.id; c.welcomeMessage = message; }
        else { c.goodbyeChannelId = channel.id; c.goodbyeMessage = message; }
        await writeJson(DATA, data);
        await interaction.reply({ content: name + " messages will be sent in " + channel + ". Placeholders: {user}, {username}, {server}, {memberCount}.", flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "autorole") {
        c.autoRoleId = sub === "disable" ? "" : interaction.options.getRole("role").id;
        await writeJson(DATA, data);
        await interaction.reply({ content: c.autoRoleId ? "New members will receive <@&" + c.autoRoleId + ">." : "Automatic roles disabled.", flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "reactionrole") {
        const channel = interaction.options.getChannel("channel", true);
        if (sub === "panel") {
          const roles = ["role1","role2","role3","role4","role5"].map(key => interaction.options.getRole(key)).filter(Boolean);
          const unique = [...new Map(roles.map(role => [role.id, role])).values()];
          if (unique.length !== roles.length) return interaction.reply({ content: "Choose a different role in each slot.", flags: MessageFlags.Ephemeral });
          for (const role of unique) {
            if (role.managed || role.id === interaction.guild.roles.everyone.id) return interaction.reply({ content: "**" + role.name + "** cannot be self-assigned.", flags: MessageFlags.Ephemeral });
            if (!role.editable) return interaction.reply({ content: "I cannot assign **" + role.name + "**. Move my bot role above it and check Manage Roles.", flags: MessageFlags.Ephemeral });
          }
          const embed = new EmbedBuilder().setColor(0xff9417).setTitle("Choose your roles")
            .setDescription("Press a button below to add or remove the matching role. You can choose more than one.\n\n" + unique.map(role => "• **" + role.name + "**").join("\n"));
          const row = new ActionRowBuilder().addComponents(...unique.map(role => new ButtonBuilder().setCustomId("community-role:" + role.id).setLabel(role.name.slice(0, 80)).setStyle(ButtonStyle.Primary)));
          const posted = await channel.send({ embeds: [embed], components: [row] });
          await interaction.reply({ content: "Multi-role panel posted in " + channel + ": " + posted.url, flags: MessageFlags.Ephemeral }); return;
        }
        const role = interaction.options.getRole("role"), label = interaction.options.getString("label");
        if (role.managed || role.id === interaction.guild.roles.everyone.id) return interaction.reply({ content: "That role cannot be self-assigned.", flags: MessageFlags.Ephemeral });
        if (!role.editable) return interaction.reply({ content: "I cannot assign that role. Move my bot role above it and check Manage Roles.", flags: MessageFlags.Ephemeral });
        await channel.send({ embeds: [new EmbedBuilder().setColor(0xff9417).setTitle("Choose your role").setDescription("Press the button below to add or remove **" + role.name + "**.")], components: [roleButton(role.id,label)] });
        await interaction.reply({ content: "Reaction-role button posted in " + channel + ".", flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "suggestions") {
        c.suggestionChannelId = sub === "disable" ? "" : interaction.options.getChannel("channel").id;
        await writeJson(DATA, data);
        await interaction.reply({ content: c.suggestionChannelId ? "Suggestions will be posted in <#" + c.suggestionChannelId + ">." : "Suggestions disabled.", flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "suggest") {
        if (!c?.suggestionChannelId) return interaction.reply({ content: "Suggestions have not been configured yet.", flags: MessageFlags.Ephemeral });
        const channel = await interaction.guild.channels.fetch(c.suggestionChannelId).catch(() => null);
        if (!channel?.isTextBased()) return interaction.reply({ content: "The suggestions channel is unavailable.", flags: MessageFlags.Ephemeral });
        const id = interaction.id;
        suggestions[id] = { guildId: interaction.guildId, userId: interaction.user.id, votes: {} };
        const embed = new EmbedBuilder().setColor(0xff9417).setTitle("💡 New suggestion").setDescription(interaction.options.getString("idea")).addFields({ name: "Submitted by", value: interaction.user.toString() }).setFooter({ text: "👍 0 • 👎 0 • Suggestion ID: " + id });
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("suggest-vote:up:" + id).setLabel("👍 Upvote").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId("suggest-vote:down:" + id).setLabel("👎 Downvote").setStyle(ButtonStyle.Danger)
        );
        const posted = await channel.send({ embeds: [embed], components: [row] });
        suggestions[id].messageId = posted.id; suggestions[id].channelId = channel.id;
        await writeJson(SUGGESTIONS, suggestions);
        await interaction.reply({ content: "Your suggestion has been submitted: " + posted.url, flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "starboard") {
        c.starboardChannelId = sub === "disable" ? "" : interaction.options.getChannel("channel").id;
        if (sub === "setup") c.starboardThreshold = interaction.options.getInteger("threshold");
        await writeJson(DATA, data);
        await interaction.reply({ content: c.starboardChannelId ? "Starboard set to <#" + c.starboardChannelId + "> with a threshold of " + c.starboardThreshold + " stars." : "Starboard disabled.", flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "eventlogs") {
        c.eventLogChannelId = sub === "disable" ? "" : interaction.options.getChannel("channel").id;
        await writeJson(DATA, data);
        await interaction.reply({ content: c.eventLogChannelId ? "Server event logs will be sent to <#" + c.eventLogChannelId + ">." : "Event logs disabled.", flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "levelreward") {
        const level = interaction.options.getInteger("level");
        c.levelRewards ||= [];
        if (sub === "remove") c.levelRewards = c.levelRewards.filter(x => x.level !== level);
        else {
          const role = interaction.options.getRole("role");
          if (role.managed || role.id === interaction.guild.roles.everyone.id) return interaction.reply({ content: "That role cannot be used as a level reward.", flags: MessageFlags.Ephemeral });
          c.levelRewards = c.levelRewards.filter(x => x.level !== level);
          c.levelRewards.push({ level, roleId: role.id }); c.levelRewards.sort((a,b) => a.level-b.level);
        }
        await writeJson(DATA, data);
        await interaction.reply({ content: sub === "remove" ? "Removed the level " + level + " reward." : "Members will receive <@&" + c.levelRewards.find(x=>x.level===level).roleId + "> at level " + level + " and keep it at higher levels.", flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "remind") {
        const delay = parseDuration(interaction.options.getString("in"));
        if (!delay) return interaction.reply({ content: "Use a duration such as 10m, 2h or 1d (maximum 30 days).", flags: MessageFlags.Ephemeral });
        const id = interaction.id;
        reminders[id] = { id, userId: interaction.user.id, guildId: interaction.guildId, message: interaction.options.getString("message"), dueAt: Date.now()+delay };
        await writeJson(REMINDERS, reminders); await scheduleReminder(client, reminders[id]);
        await interaction.reply({ content: "⏰ I'll remind you in " + interaction.options.getString("in") + ".", flags: MessageFlags.Ephemeral }); return;
      }
      if (name === "invites") {
        const user = interaction.options.getUser("user") || interaction.user;
        const count = c?.inviteCounts?.[user.id] || 0;
        const ranking = Object.entries(c?.inviteCounts || {}).sort((a,b)=>b[1]-a[1]).slice(0,10);
        const lines = ranking.map(([id,n],i)=>(i+1)+". <@" + id + "> — **" + n + "**").join("\n") || "No tracked invites yet.";
        const embed = new EmbedBuilder().setColor(0xff9417).setTitle("📨 Invite tracker").setDescription(user.toString() + " has **" + count + "** tracked invite(s).\n\n**Top inviters**\n" + lines);
        await interaction.reply({ embeds:[embed], flags: MessageFlags.Ephemeral }); return;
      }
    } catch (e) {
      console.error("Community command failed:", e);
      const message = "Couldn't complete that command: " + (e.message || "Unknown error.");
      if (interaction.deferred || interaction.replied) await interaction.followUp({ content: message, flags: MessageFlags.Ephemeral }).catch(() => {});
      else await interaction.reply({ content: message, flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  });
}
module.exports = { installCommunityFeatures };
