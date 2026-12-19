require("dotenv").config();

const fs = require("node:fs/promises");
const path = require("node:path");
const {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder,
  PermissionFlagsBits: Permissions, MessageFlags, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType,
  ModalBuilder, TextInputBuilder, TextInputStyle, Partials, ActivityType,
  ApplicationIntegrationType, InteractionContextType
} = require("discord.js");

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
const { startDashboard } = require("./dashboard");
const { installCommunityFeatures } = require("./community");
const { installAdvancedFeatures } = require("./advanced");
const { installExtraFeatures } = require("./extras");
const { installAdventFeatures } = require("./advent");
if (!DISCORD_TOKEN) throw new Error("Missing DISCORD_TOKEN environment variable.");
if (!CLIENT_ID) throw new Error("Missing CLIENT_ID environment variable.");

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.DirectMessages, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.MessageContent], partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User] });
const DATA_FILE = path.join(__dirname, "giveaways.json");
const PARTNERS_FILE = path.join(__dirname, "partnerships.json");
const WARNS_FILE = path.join(__dirname, "warnings.json");
const XP_FILE = path.join(__dirname, "xp-data.json");
const DM_INBOX_FILE = path.join(__dirname, "dm-inbox.json");
const ARCANE_IMPORT_FILE = path.join(__dirname, "arcane-import.json");
const XP_COOLDOWN_MS = 60_000;
const XP_MIN_PER_MESSAGE = 15;
const XP_MAX_PER_MESSAGE = 25;
const OWNER_ID = process.env.OWNER_ID || "";
const ALT_OWNER_ID = "1357733641651748976";
function canUseOwnerRoleApplication(userId) { return userId === OWNER_ID || userId === ALT_OWNER_ID; }
// Server-specific IDs are configured in guild-settings.json via /settings or the dashboard. Never share channel/role IDs between servers.
const SETTINGS_FILE = path.join(__dirname, "guild-settings.json");
const BOT_PROFILE_FILE = path.join(__dirname, "bot-profile.json");
let botProfile = { status: "online", activityType: "Watching", activity: "your server", description: "Rux — your community bot." };
let guildSettings = {};
let ticketRecords = {};
const AUTOMOD_SPAM_LIMIT = Math.max(3, Math.min(10, Number(process.env.AUTOMOD_SPAM_LIMIT || 5)));
const DEFAULT_BAD_WORDS = ["fuck","fucking","fucker","motherfucker","shit","shitty","bullshit","bitch","bitches","bastard","asshole","dickhead","dick","pussy","cunt","wanker","twat","slut","whore"];
const activeTimers = new Map();
let giveaways = {};
let partnershipSubmissions = {};
let warningRecords = {};
let xpRecords = { members: {}, importedGuilds: {} };
let dmInbox = { conversations: {} };
let dmInboxSaveQueue = Promise.resolve();
const recentMessages = new Map();
const pendingDmJobs = new Map();

const commands = [
  new SlashCommandBuilder()
    .setName("postembed").setDescription("Post an embed or Components V2 message from a JSON file.")
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
    .addChannelOption(o => o.setName("channel").setDescription("Where to post (defaults to this chat)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(false))
    .addAttachmentOption(o => o.setName("json").setDescription("JSON message or embed file").setRequired(true)),

  new SlashCommandBuilder().setName("embed").setDescription("Create an embed in this chat or channel.")
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
    .addStringOption(o => o.setName("title").setDescription("Embed title").setMaxLength(256).setRequired(true))
    .addStringOption(o => o.setName("description").setDescription("Embed description").setMaxLength(4000).setRequired(true))
    .addStringOption(o => o.setName("color").setDescription("Hex colour, e.g. #ff8c00").setMaxLength(7)),

  new SlashCommandBuilder().setName("giveaway").setDescription("Create and manage giveaways.")
    .setDefaultMemberPermissions(Permissions.ManageGuild)
    .addSubcommand(s => s.setName("create").setDescription("Start a giveaway.")
      .addStringOption(o => o.setName("prize").setDescription("What can people win?").setMaxLength(200).setRequired(true))
      .addStringOption(o => o.setName("duration").setDescription("Examples: 10m, 2h, 1d (maximum 30d)").setRequired(true))
      .addIntegerOption(o => o.setName("winners").setDescription("Number of winners").setMinValue(1).setMaxValue(20).setRequired(true))
      .addChannelOption(o => o.setName("channel").setDescription("Giveaway channel").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
      .addRoleOption(o => o.setName("required_role").setDescription("Optional role required to enter"))
      .addRoleOption(o => o.setName("bonus_role").setDescription("Optional role that gets extra entries"))
      .addIntegerOption(o => o.setName("bonus_entries").setDescription("Extra entries for the bonus role").setMinValue(1).setMaxValue(5)))
    .addSubcommand(s => s.setName("end").setDescription("End a giveaway early.")
      .addStringOption(o => o.setName("message_id").setDescription("Giveaway message ID").setRequired(true)))
    .addSubcommand(s => s.setName("reroll").setDescription("Pick a new winner from an ended giveaway.")
      .addStringOption(o => o.setName("message_id").setDescription("Giveaway message ID").setRequired(true))),

  new SlashCommandBuilder().setName("partner").setDescription("Partnership applications and announcements.")
    .addSubcommand(s => s.setName("panel").setDescription("Staff: post the partnership application panel.")
      .addChannelOption(o => o.setName("channel").setDescription("Where to post the application panel").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)))
    .addSubcommand(s => s.setName("submit").setDescription("Submit your server for a partnership.")
      .addStringOption(o => o.setName("server_name").setDescription("Your server name").setMaxLength(100).setRequired(true))
      .addStringOption(o => o.setName("invite").setDescription("Permanent Discord invite").setMaxLength(200).setRequired(true))
      .addStringOption(o => o.setName("description").setDescription("Tell us about your server").setMaxLength(1000).setRequired(true))
      .addStringOption(o => o.setName("contact").setDescription("Optional contact or extra details").setMaxLength(300)))
    .addSubcommand(s => s.setName("announce").setDescription("Staff: announce an approved partner.")
      .addChannelOption(o => o.setName("channel").setDescription("Where to post").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
      .addStringOption(o => o.setName("server_name").setDescription("Partner server name").setMaxLength(100).setRequired(true))
      .addStringOption(o => o.setName("invite").setDescription("Discord invite").setMaxLength(200).setRequired(true))
      .addStringOption(o => o.setName("description").setDescription("Partner description").setMaxLength(1000).setRequired(true))),

  new SlashCommandBuilder().setName("mod").setDescription("Moderation tools.")
    .addSubcommand(s => s.setName("ban").setDescription("Ban a member.")
      .addUserOption(o => o.setName("user").setDescription("Member to ban").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500)))
    .addSubcommand(s => s.setName("kick").setDescription("Kick a member.")
      .addUserOption(o => o.setName("user").setDescription("Member to kick").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500)))
    .addSubcommand(s => s.setName("timeout").setDescription("Timeout a member.")
      .addUserOption(o => o.setName("user").setDescription("Member to timeout").setRequired(true))
      .addStringOption(o => o.setName("duration").setDescription("Examples: 10m, 2h, 1d").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500)))
    .addSubcommand(s => s.setName("unban").setDescription("Unban a user by ID.")
      .addStringOption(o => o.setName("user_id").setDescription("Discord user ID").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500)))
    .addSubcommand(s => s.setName("purge").setDescription("Delete recent messages.")
      .addIntegerOption(o => o.setName("amount").setDescription("Number of messages (1–100)").setMinValue(1).setMaxValue(100).setRequired(true)))
    .addSubcommand(s => s.setName("warn").setDescription("Send a warning to a member.")
      .addUserOption(o => o.setName("user").setDescription("Member to warn").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500).setRequired(true))),

  new SlashCommandBuilder().setName("warns").setDescription("View your warnings or a member’s warnings.")
    .addUserOption(o => o.setName("user").setDescription("Member to check (staff only)").setRequired(false)),
  new SlashCommandBuilder().setName("settings").setDescription("Open the bot settings panel."),
  new SlashCommandBuilder().setName("ticket").setDescription("Ticket system.")
    .addSubcommand(s => s.setName("panel").setDescription("Post a support ticket panel.")
      .addChannelOption(o => o.setName("channel").setDescription("Where to post the ticket panel").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))),
  new SlashCommandBuilder().setName("staffapply").setDescription("Post the staff application panel.")
    .addChannelOption(o => o.setName("channel").setDescription("Where to post the staff application panel").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)),
  new SlashCommandBuilder().setName("dm").setDescription("Send a direct message to a member, role or server members.")
    .addSubcommand(sub => sub.setName("user").setDescription("DM one specific member.")
      .addUserOption(o => o.setName("member").setDescription("Who to message").setRequired(true))
      .addStringOption(o => o.setName("message").setDescription("Message to send").setMaxLength(1800).setRequired(true)))
    .addSubcommand(sub => sub.setName("role").setDescription("DM members with a specific role.")
      .addRoleOption(o => o.setName("role").setDescription("Which role to message").setRequired(true))
      .addStringOption(o => o.setName("message").setDescription("Message to send").setMaxLength(1800).setRequired(true)))
    .addSubcommand(sub => sub.setName("everyone").setDescription("DM all non-bot server members.")
      .addStringOption(o => o.setName("message").setDescription("Message to send").setMaxLength(1800).setRequired(true))),
  new SlashCommandBuilder().setName("hostedon").setDescription("Owner only: show where this bot is hosted."),

  new SlashCommandBuilder().setName("poll").setDescription("Create a reaction poll.")
    .setDefaultMemberPermissions(Permissions.ManageMessages)
    .addStringOption(o => o.setName("question").setDescription("What are you asking?").setMaxLength(250).setRequired(true))
    .addStringOption(o => o.setName("choices").setDescription("Separate 2–10 choices with commas").setMaxLength(900).setRequired(true))
    .addChannelOption(o => o.setName("channel").setDescription("Where to post (defaults to this channel)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  new SlashCommandBuilder().setName("announce").setDescription("Post a clean server announcement.")
    .setDefaultMemberPermissions(Permissions.ManageGuild)
    .addChannelOption(o => o.setName("channel").setDescription("Where to post").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
    .addStringOption(o => o.setName("title").setDescription("Announcement title").setMaxLength(256).setRequired(true))
    .addStringOption(o => o.setName("message").setDescription("Announcement text").setMaxLength(4000).setRequired(true)),

  new SlashCommandBuilder().setName("fun").setDescription("Small fun commands.")
    .addSubcommand(s => s.setName("coinflip").setDescription("Flip a coin."))
    .addSubcommand(s => s.setName("roll").setDescription("Roll a number.")
      .addIntegerOption(o => o.setName("sides").setDescription("Number of sides (2–1000)").setMinValue(2).setMaxValue(1000)))
    .addSubcommand(s => s.setName("eightball").setDescription("Ask the magic 8-ball a question.")
      .addStringOption(o => o.setName("question").setDescription("Your question").setMaxLength(300).setRequired(true)))
    .addSubcommand(s => s.setName("rps").setDescription("Play rock, paper, scissors.")
      .addStringOption(o => o.setName("choice").setDescription("Your move").setRequired(true).addChoices({ name: "Rock", value: "rock" }, { name: "Paper", value: "paper" }, { name: "Scissors", value: "scissors" })))
    .addSubcommand(s => s.setName("choose").setDescription("Let the bot choose between two options.")
      .addStringOption(o => o.setName("first").setDescription("First option").setMaxLength(100).setRequired(true))
      .addStringOption(o => o.setName("second").setDescription("Second option").setMaxLength(100).setRequired(true)))
    .addSubcommand(s => s.setName("rate").setDescription("Get a random rating for something.")
      .addStringOption(o => o.setName("thing").setDescription("What should be rated?").setMaxLength(100).setRequired(true)))
    .addSubcommand(s => s.setName("ship").setDescription("Get a fun compatibility score.")
      .addUserOption(o => o.setName("user1").setDescription("First member").setRequired(true))
      .addUserOption(o => o.setName("user2").setDescription("Second member").setRequired(true)))
    .addSubcommand(s => s.setName("joke").setDescription("Get a random clean joke.")),

  new SlashCommandBuilder().setName("ownerrole").setDescription("Owner-only role controls.")
    .addSubcommand(s => s.setName("add").setDescription("Give a member a role.")
      .addUserOption(o => o.setName("member").setDescription("Member to give the role to").setRequired(true))
      .addRoleOption(o => o.setName("role").setDescription("Role to give").setRequired(true)))
    .addSubcommand(s => s.setName("remove").setDescription("Remove a role from a member.")
      .addUserOption(o => o.setName("member").setDescription("Member to remove the role from").setRequired(true))
      .addRoleOption(o => o.setName("role").setDescription("Role to remove").setRequired(true))),
  new SlashCommandBuilder().setName("serverinvites").setDescription("Get invite links for every server Rux is in."),
  new SlashCommandBuilder().setName("serverinfo").setDescription("Show information about this server."),
  new SlashCommandBuilder().setName("userinfo").setDescription("Show information about a server member.")
    .addUserOption(o => o.setName("user").setDescription("Member to look up")),

  new SlashCommandBuilder().setName("importxp").setDescription("Import the supplied Arcane XP leaderboard (one-time, Manage Server)."),
  new SlashCommandBuilder().setName("rank").setDescription("View your XP and level, or another member's.")
    .addUserOption(o => o.setName("user").setDescription("Member to check")),
  new SlashCommandBuilder().setName("leaderboard").setDescription("Show the top 10 server XP members."),
  new SlashCommandBuilder().setName("botprofile").setDescription("View or configure Rux's status and activity.")
    .addSubcommand(s => s.setName("view").setDescription("View Rux's current status and description."))
    .addSubcommand(s => s.setName("set").setDescription("Change Rux's status, activity and displayed description.")
      .addStringOption(o => o.setName("status").setDescription("Online status").setRequired(true).addChoices(
        { name: "Online", value: "online" }, { name: "Idle", value: "idle" },
        { name: "Do Not Disturb", value: "dnd" }, { name: "Invisible", value: "invisible" }))
      .addStringOption(o => o.setName("activity_type").setDescription("Activity type").setRequired(true).addChoices(
        { name: "Playing", value: "Playing" }, { name: "Watching", value: "Watching" },
        { name: "Listening", value: "Listening" }, { name: "Competing", value: "Competing" }))
      .addStringOption(o => o.setName("activity").setDescription("Activity text").setMaxLength(128).setRequired(true))
      .addStringOption(o => o.setName("description").setDescription("Description shown by /botprofile view").setMaxLength(400).setRequired(true))),
  new SlashCommandBuilder().setName("help").setDescription("Show all bot commands.")
];

installCommunityFeatures(client, commands);
installAdvancedFeatures(client, commands);
installExtraFeatures(client, commands);
installAdventFeatures(client, commands);

client.on("messageCreate", message => {
  if (message.guild || message.author.bot) return;
  recordDmMessage(message.author, { direction:"in", content:message.content, createdAt:message.createdTimestamp, attachments:[...message.attachments.values()].map(a=>({name:a.name || "Attachment",url:a.url})) }).catch(error=>console.error("Could not save incoming DM:",error));
});

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);
  const commandData = commands.map(c => c.toJSON());

  if (GUILD_ID) {
    // Keep the server's management commands guild-scoped, but publish /embed
    // globally so Discord can offer it in user-installed app DMs.
    const dmCommands = commandData.filter(command => command.name === "embed" || command.name === "postembed");
    const guildCommands = commandData.filter(command => command.name !== "embed" && command.name !== "postembed");
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: guildCommands });
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: dmCommands });
    console.log("Registered " + guildCommands.length + " guild slash commands and " + dmCommands.length + " global DM-capable commands.");
    return;
  }

  await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commandData });
  console.log("Registered " + commandData.length + " global slash commands.");
}

async function loadBotProfile() {
  try { botProfile = { ...botProfile, ...JSON.parse(await fs.readFile(BOT_PROFILE_FILE, "utf8")) }; }
  catch (error) { if (error.code !== "ENOENT") console.error("Could not read bot-profile.json:", error); }
}
async function saveBotProfile() {
  const temp = BOT_PROFILE_FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify(botProfile, null, 2), "utf8");
  await fs.rename(temp, BOT_PROFILE_FILE);
}
function applyBotPresence() {
  if (!client.user) return;
  const types = { Playing: ActivityType.Playing, Watching: ActivityType.Watching, Listening: ActivityType.Listening, Competing: ActivityType.Competing };
  client.user.setPresence({
    status: botProfile.status || "online",
    activities: botProfile.activity ? [{ name: botProfile.activity, type: types[botProfile.activityType] ?? ActivityType.Playing }] : []
  });
}
async function loadGiveaways() {
  try { giveaways = JSON.parse(await fs.readFile(DATA_FILE, "utf8")); }
  catch (error) {
    if (error.code !== "ENOENT") console.error("Could not read giveaways.json:", error);
    giveaways = {};
  }
}
async function saveGiveaways() {
  const temp = DATA_FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify(giveaways, null, 2), "utf8");
  await fs.rename(temp, DATA_FILE);
}
async function loadPartnerships() {
  try { partnershipSubmissions = JSON.parse(await fs.readFile(PARTNERS_FILE, "utf8")); }
  catch (error) { if (error.code !== "ENOENT") console.error("Could not read partnerships.json:", error); partnershipSubmissions = {}; }
}
async function savePartnerships() {
  const temp = PARTNERS_FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify(partnershipSubmissions, null, 2), "utf8");
  await fs.rename(temp, PARTNERS_FILE);
}

async function loadDmInbox() {
  try { dmInbox = JSON.parse(await fs.readFile(DM_INBOX_FILE, "utf8")); }
  catch (error) { if (error.code !== "ENOENT") console.error("Could not read dm-inbox.json:", error); dmInbox = { conversations: {} }; }
  dmInbox.conversations ||= {};
}
function saveDmInbox() {
  dmInboxSaveQueue = dmInboxSaveQueue.then(async () => {
    const temp = DM_INBOX_FILE + ".tmp";
    await fs.writeFile(temp, JSON.stringify(dmInbox, null, 2), "utf8");
    await fs.rename(temp, DM_INBOX_FILE);
  });
  return dmInboxSaveQueue;
}
async function recordDmMessage(user, message) {
  if (!user?.id || user.bot) return;
  const conversation = dmInbox.conversations[user.id] ||= { userId:user.id, username:user.tag || user.username || user.id, avatar:user.displayAvatarURL?.() || "", messages:[] };
  conversation.username = user.tag || user.username || conversation.username;
  conversation.avatar = user.displayAvatarURL?.() || conversation.avatar || "";
  conversation.lastMessageAt = Number(message.createdAt || Date.now());
  conversation.messages.push({
    direction:message.direction === "out" ? "out" : "in",
    content:String(message.content || "").slice(0,4000),
    createdAt:Number(message.createdAt || Date.now()),
    attachments:Array.isArray(message.attachments) ? message.attachments.slice(0,10) : []
  });
  if (conversation.messages.length > 500) conversation.messages.splice(0,conversation.messages.length-500);
  await saveDmInbox();
}

async function loadXpRecords() {
  try { xpRecords = JSON.parse(await fs.readFile(XP_FILE, "utf8")); }
  catch (error) { if (error.code !== "ENOENT") console.error("Could not read xp-data.json:", error); xpRecords = { members: {}, importedGuilds: {} }; }
  xpRecords.members ||= {}; xpRecords.importedGuilds ||= {};
}
async function saveXpRecords() {
  const temp = XP_FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify(xpRecords, null, 2), "utf8");
  await fs.rename(temp, XP_FILE);
}
function xpKey(guildId, userId) { return guildId + ":" + userId; }
function getXpRecord(guildId, userId) {
  const key = xpKey(guildId, userId);
  if (!xpRecords.members[key]) xpRecords.members[key] = { guildId, userId, xp: 0, level: 0, progressXp: 0, messageCount: 0, lastMessageAt: 0 };
  const record = xpRecords.members[key];
  record.progressXp ||= 0; record.messageCount ||= 0; record.level ||= 0; record.xp ||= 0;
  return record;
}
function xpNeededForNextLevel(level) { return 100 + Math.max(0, level) * 50; }

async function awardXpForActivity(guild, userId, amount, reason = "Activity reward") {
  const reward = Math.max(0, Math.floor(Number(amount) || 0));
  if (!guild?.id || !/^[0-9]{17,20}$/.test(String(userId)) || !reward) throw new Error("Invalid XP reward.");
  const record = getXpRecord(guild.id, String(userId));
  record.xp += reward;
  record.progressXp = (record.progressXp || 0) + reward;
  let levelsGained = 0;
  while (record.progressXp >= xpNeededForNextLevel(record.level)) {
    record.progressXp -= xpNeededForNextLevel(record.level);
    record.level++;
    levelsGained++;
  }
  await saveXpRecords();
  if (levelsGained) {
    await client.applyLevelRewards?.(guild, String(userId), record.level);
    const config = getSettings(guild.id);
    if (config.levelUpAnnouncements !== false) {
      const channel = config.levelUpChannelId ? await guild.channels.fetch(config.levelUpChannelId).catch(() => null) : null;
      if (channel?.isTextBased() && channel.send) await channel.send({ content:"🎄 <@" + userId + "> reached **Level " + record.level + "** from an Advent Calendar reward!", allowedMentions:{users:[String(userId)]} }).catch(()=>{});
    }
  }
  return { xp:reward, totalXp:record.xp, level:record.level, levelsGained, reason };
}

async function importArcaneForGuild(guildId) {
  if (xpRecords.importedGuilds[guildId]) throw new Error("Arcane XP has already been imported into this server. The import is locked to prevent duplicate XP.");
  const parsed = JSON.parse(await fs.readFile(ARCANE_IMPORT_FILE, "utf8"));
  if (!Array.isArray(parsed.levels) || !parsed.levels.length) throw new Error("The Arcane import file is empty or invalid.");
  let imported = 0, kept = 0;
  for (const entry of parsed.levels) {
    if (!/^\d{17,20}$/.test(String(entry.userId)) || !Number.isFinite(entry.xp) || !Number.isFinite(entry.level)) continue;
    const key = xpKey(guildId, entry.userId);
    if (xpRecords.members[key]) { kept++; continue; }
    xpRecords.members[key] = {
      guildId, userId: String(entry.userId), tag: String(entry.tag || ""), avatar: String(entry.avatar || ""),
      xp: Math.max(0, Math.floor(entry.xp)), level: Math.max(0, Math.floor(entry.level)),
      progressXp: 0, messageCount: Math.max(0, Math.floor(entry.messageCount || 0)), lastMessageAt: 0,
      importedFrom: "Arcane", importedAt: Date.now()
    };
    imported++;
  }
  xpRecords.importedGuilds[guildId] = { importedAt: Date.now(), imported, kept, source: "Arcane" };
  await saveXpRecords();
  return { imported, kept, total: imported + kept };
}
function serverName(guild) { return guild?.name || "your server"; }
function makeRankEmbed(guild, user, record) {
  const needed = xpNeededForNextLevel(record.level);
  const progress = Math.min(record.progressXp || 0, needed);
  const filled = Math.round((progress / needed) * 12);
  const bar = "🟧".repeat(filled) + "⬛".repeat(12 - filled);
  return new EmbedBuilder().setColor(0xff8c00).setTitle("🏆 " + user.username + "'s " + serverName(guild) + " Rank")
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: "Level", value: String(record.level), inline: true },
      { name: "Total XP", value: Number(record.xp).toLocaleString("en-GB"), inline: true },
      { name: "Messages", value: Number(record.messageCount || 0).toLocaleString("en-GB"), inline: true },
      { name: "Next level", value: bar + "\n" + progress + " / " + needed + " new XP", inline: false }
    ).setFooter({ text: serverName(guild) + " XP • Imported Arcane totals are preserved" });
}

async function loadWarnings() {
  try { warningRecords = JSON.parse(await fs.readFile(WARNS_FILE, "utf8")); }
  catch (error) { if (error.code !== "ENOENT") console.error("Could not read warnings.json:", error); warningRecords = {}; }
}
async function saveWarnings() {
  const temp = WARNS_FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify(warningRecords, null, 2), "utf8");
  await fs.rename(temp, WARNS_FILE);
}
async function loadGuildSettings() {
  try { const data = JSON.parse(await fs.readFile(SETTINGS_FILE, "utf8")); guildSettings = data.settings || {}; ticketRecords = data.tickets || {}; }
  catch (error) { if (error.code !== "ENOENT") console.error("Could not read guild-settings.json:", error); guildSettings = {}; ticketRecords = {}; }
}
async function saveGuildSettings() {
  const temp = SETTINGS_FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify({ settings: guildSettings, tickets: ticketRecords }, null, 2), "utf8");
  await fs.rename(temp, SETTINGS_FILE);
}
async function collectTicketTranscript(channel) {
  const collected = [];
  let before;
  while (true) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) break;
    collected.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  return collected.sort((a,b) => a.createdTimestamp-b.createdTimestamp).map(m => ({
    author: m.author?.tag || "Unknown",
    userId: m.author?.id || "",
    content: m.content || "",
    createdAt: m.createdTimestamp,
    attachments: [...m.attachments.values()].map(a => ({ name: a.name || "Attachment", url: a.url })),
    embeds: m.embeds.map(e => ({ title: e.title || "", description: e.description || "", fields: (e.fields || []).map(f => ({ name: f.name, value: f.value })) }))
  }));
}
function makePartnershipApplicationEmbed(submission) {
  return new EmbedBuilder().setColor(0xff8c00).setTitle("🤝 Partnership Application")
    .setDescription("Review the server details below. The applicant can update their advert using the button in this ticket.")
    .addFields(
      { name: "🌐 Server", value: String(submission.serverName || "Not provided").slice(0, 256) },
      { name: "🔗 Invite", value: String(submission.invite || "Not provided").slice(0, 1024) },
      { name: "📝 Description", value: String(submission.description || "Not provided").slice(0, 1024) },
      { name: "📬 Contact / extra details", value: String(submission.contact || "Not provided").slice(0, 1024) },
      { name: "👤 Applicant", value: "<@" + submission.userId + ">", inline: true },
      { name: "📌 Status", value: String(submission.status || "pending").toUpperCase(), inline: true }
    ).setFooter({ text: serverName(client.guilds.cache.get(submission.guildId)) + " Partnerships • Use Update advert to edit your details" }).setTimestamp();
}
function getSettings(guildId) {
  const defaults = {
    partnerPanelChannelId: "", partnerAnnouncementChannelId: "", partnerPingUserId: "",
    staffRoleId: "", reviewChannelId: "", ticketPanelChannelId: "", staffLogChannelId: "", supportCategoryId: "", partnerCategoryId: "",
    staffApplicationRoles: ["Moderator", "Helper", "Trial Moderator"], staffApplicationChannelId: "",
    levelUpAnnouncements: true, levelUpChannelId: "",
    partnerAutoPanel: true, ticketsEnabled: true, ticketPing: true,
    autoModEnabled: true, filterBadWords: true, filterInvites: true, filterLinks: false, filterMentions: true, filterSpam: true, customBadWords: []
  };
  guildSettings[guildId] = { ...defaults, ...(guildSettings[guildId] || {}) };
  return guildSettings[guildId];
}
function makePartnerPanel(guild) {
  return { embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("🤝 Become a " + serverName(guild) + " Partner")
    .setDescription("Grow alongside " + serverName(guild) + " by applying for an official community partnership. Press the button below to open a private application ticket.")
    .addFields(
      { name: "📋 What you will need", value: "• Your server name\n• A permanent Discord invite\n• A clear description of your community\n• A contact method for our team", inline: true },
      { name: "🔎 What happens next?", value: "Our partnership team will review your application in a private ticket. You can update your advert later using the **Update advert** button in that ticket.", inline: true }
    ).setFooter({ text: serverName(guild) + " Partnerships • Please submit genuine community details" })],
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("partner:open").setLabel("Start partnership application").setEmoji("🤝").setStyle(ButtonStyle.Primary))] };
}
function makeTicketPanel(guild) {
  return { embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("🎫 " + serverName(guild) + " Support Centre")
    .setDescription("Need help from the " + serverName(guild) + " team? Open a private support ticket and explain what you need. A member of staff will respond as soon as possible.")
    .addFields(
      { name: "🛠️ What can I ask about?", value: "Player support • Account issues • Reports • Questions • Other assistance", inline: true },
      { name: "🔒 Your privacy", value: "Only you and authorised staff can view your ticket. Please do not share passwords or sensitive personal information.", inline: true },
      { name: "📌 Before opening", value: "Please keep one ticket open at a time and include as much useful detail as possible." }
    ).setFooter({ text: serverName(guild) + " Support • Your conversation can be transcribed by staff" })],
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket:open").setLabel("Create support ticket").setEmoji("🎫").setStyle(ButtonStyle.Primary))] };
}
async function ensurePanel(guild, type, channelId) {
  if (!channelId) return;
  const config = getSettings(guild.id);
  const messageKey = type === "partner" ? "partnerPanelMessageId" : "ticketPanelMessageId";
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (!channel || !channel.isTextBased() || !channel.send) { console.warn(type + " panel channel unavailable: " + channelId); return; }
  const panelPayload = type === "partner" ? makePartnerPanel(guild) : makeTicketPanel(guild);
  if (config[messageKey]) {
    const saved = await channel.messages.fetch(config[messageKey]).catch(() => null);
    if (saved && saved.author.id === client.user.id) { await saved.edit(panelPayload); return; }
    delete config[messageKey];
  }
  const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  const customId = type === "partner" ? "partner:open" : "ticket:open";
  const existing = recent?.find(m => m.author.id === client.user.id && m.components?.some(row => row.components?.some(c => c.customId === customId)));
  if (existing) { await existing.edit(panelPayload); config[messageKey] = existing.id; }
  else {
    const posted = await channel.send(panelPayload);
    config[messageKey] = posted.id;
  }
  await saveGuildSettings();
}
function settingsEmbed(guildId) {
  const x = getSettings(guildId);
  return new EmbedBuilder().setColor(0xff8c00).setTitle("⚙️ " + serverName(client.guilds.cache.get(guildId)) + " Bot Settings")
    .setDescription("Use the buttons to toggle features or edit channel, role and ping IDs. Changes save automatically.")
    .addFields(
      { name: "Partnership auto-panel", value: x.partnerAutoPanel ? "🟢 Enabled" : "🔴 Disabled", inline: true },
      { name: "Support tickets", value: x.ticketsEnabled ? "🟢 Enabled" : "🔴 Disabled", inline: true },
      { name: "Ticket ping", value: x.ticketPing ? "🟢 Enabled" : "🔴 Disabled", inline: true },
      { name: "Partnership panel", value: x.partnerPanelChannelId ? "<#" + x.partnerPanelChannelId + ">" : "Not set", inline: true },
      { name: "Ticket panel", value: x.ticketPanelChannelId ? "<#" + x.ticketPanelChannelId + ">" : "Not set", inline: true },
      { name: "Review channel", value: x.reviewChannelId ? "<#" + x.reviewChannelId + ">" : "Not set", inline: true },
      { name: "Staff log channel", value: x.staffLogChannelId ? "<#" + x.staffLogChannelId + ">" : "Not set", inline: true },
      { name: "Staff role", value: x.staffRoleId ? "<@&" + x.staffRoleId + ">" : "Not set", inline: true },
      { name: "Ticket category", value: x.supportCategoryId ? "<#" + x.supportCategoryId + ">" : "Not set", inline: true },
      { name: "Partner category", value: x.partnerCategoryId ? "<#" + x.partnerCategoryId + ">" : "Not set", inline: true },
      { name: "Staff application roles", value: (x.staffApplicationRoles || []).join(", ").slice(0, 1024) || "None", inline: false },
      { name: "Ping user", value: x.partnerPingUserId ? "<@" + x.partnerPingUserId + ">" : "Not set", inline: true },
      { name: "AutoMod", value: x.autoModEnabled ? "🟢 Enabled" : "🔴 Disabled", inline: true },
      { name: "Bad-word filter", value: x.filterBadWords ? "🟢 On" : "🔴 Off", inline: true },
      { name: "Invite filter", value: x.filterInvites ? "🟢 On" : "🔴 Off", inline: true },
      { name: "Link filter", value: x.filterLinks ? "🟢 On" : "🔴 Off", inline: true },
      { name: "Mention filter", value: x.filterMentions ? "🟢 On" : "🔴 Off", inline: true },
      { name: "Spam filter", value: x.filterSpam ? "🟢 On" : "🔴 Off", inline: true },
      { name: "Custom blocked words", value: String((x.customBadWords || []).length), inline: true },
      { name: "Level-up announcements", value: x.levelUpAnnouncements ? "🟢 Enabled" : "🔴 Disabled", inline: true },
      { name: "Level-up channel", value: x.levelUpChannelId ? "<#" + x.levelUpChannelId + ">" : "Same channel as the message", inline: true }
    ).setFooter({ text: serverName(client.guilds.cache.get(guildId)) + " • Per-server settings" });
}
function settingsRows() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("settings:toggle:partnerAutoPanel").setLabel("Toggle partner panel").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:toggle:ticketsEnabled").setLabel("Toggle tickets").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:toggle:ticketPing").setLabel("Toggle ping").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("settings:edit").setLabel("Edit channels, role & ping").setEmoji("🛠️").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("settings:log-edit").setLabel("Set staff log channel").setEmoji("📋").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:ticket-categories").setLabel("Ticket categories").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:staff-roles").setLabel("Staff application roles").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("settings:automod-toggle:autoModEnabled").setLabel("Toggle AutoMod").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("settings:automod-toggle:filterBadWords").setLabel("Bad words").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:automod-toggle:filterInvites").setLabel("Invites").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:automod-toggle:filterLinks").setLabel("Links").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:automod-toggle:filterMentions").setLabel("Mentions").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("settings:automod-toggle:filterSpam").setLabel("Spam").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:badwords-edit").setLabel("Edit custom blocked words").setEmoji("🚫").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("settings:toggle:levelUpAnnouncements").setLabel("Toggle level-up messages").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("settings:xp-edit").setLabel("Set level-up channel").setEmoji("🏆").setStyle(ButtonStyle.Primary)
    )
  ];
}
function parseModerationDuration(input) {
  const match = /^(\\d+)(m|h|d)$/i.exec(input.trim());
  if (!match) throw new Error("Use a duration such as 10m, 2h or 1d.");
  const ms = Number(match[1]) * { m: 60000, h: 3600000, d: 86400000 }[match[2].toLowerCase()];
  if (!Number.isSafeInteger(ms) || ms < 60000 || ms > 28 * 86400000) throw new Error("Timeout duration must be between 1 minute and 28 days.");
  return ms;
}
function isBotOwner(userId) { return !!OWNER_ID && userId === OWNER_ID; }
function parseDuration(input) {
  const match = /^(\d+)(s|m|h|d)$/i.exec(input.trim());
  if (!match) throw new Error("Use a duration such as 30s, 10m, 2h or 1d.");
  const ms = Number(match[1]) * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2].toLowerCase()];
  if (!Number.isSafeInteger(ms) || ms < 10000 || ms > 30 * 86400000) throw new Error("Giveaway duration must be between 10 seconds and 30 days.");
  return ms;
}
function giveawayEmbed(g) {
  return new EmbedBuilder().setColor(0xff8c00).setTitle("🎉 " + g.prize)
    .setDescription((g.ended ? "**Giveaway ended**" : "**Press the button below to enter!**") +
      (g.requiredRoleId ? "\n🔒 **Required role:** <@&" + g.requiredRoleId + ">" : "") +
      (g.bonusRoleId ? "\n✨ **Bonus role:** <@&" + g.bonusRoleId + "> gets " + g.bonusEntries + " extra entries" : "") +
      "\n\n🏆 **Winners:** " + g.winnerCount + "\n👥 **Entries:** " + new Set(g.entries || []).size +
      "\n⏰ **" + (g.ended ? "Ended" : "Ends") + ":** <t:" + Math.floor((g.ended ? g.endedAt : g.endsAt) / 1000) + ":R>" +
      (g.winners && g.winners.length ? "\n\n🎊 **Winner(s):** " + g.winners.map(id => "<@" + id + ">").join(", ") : ""))
    .setFooter({ text: serverName(client.guilds.cache.get(g.guildId)) + " Giveaways • Message ID: " + g.messageId });
}
function giveawayButtons(messageId, disabled) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("giveaway:join:" + messageId).setLabel("Enter giveaway").setEmoji("🎉").setStyle(ButtonStyle.Success).setDisabled(!!disabled),
    new ButtonBuilder().setCustomId("giveaway:leave:" + messageId).setLabel("Leave").setStyle(ButtonStyle.Secondary).setDisabled(!!disabled)
  );
}
function scheduleGiveaway(g) {
  if (!g || g.ended) return;
  if (activeTimers.has(g.messageId)) clearTimeout(activeTimers.get(g.messageId));
  const remaining = g.endsAt - Date.now();
  const timer = setTimeout(async () => {
    if (Date.now() < g.endsAt) return scheduleGiveaway(g);
    await finishGiveaway(g.messageId).catch(err => console.error("Giveaway end failed:", err));
  }, Math.max(0, Math.min(remaining, 2147483000)));
  activeTimers.set(g.messageId, timer);
}
async function fetchGiveawayMessage(g) {
  const channel = await client.channels.fetch(g.channelId);
  if (!channel || !channel.isTextBased()) throw new Error("The giveaway channel is unavailable.");
  return { channel, message: await channel.messages.fetch(g.messageId) };
}
async function finishGiveaway(messageId) {
  const g = giveaways[messageId];
  if (!g || g.ended) throw new Error("That giveaway was not found or has already ended.");
  const pool = [...(g.entries || [])];
  const winners = [];
  while (pool.length && winners.length < g.winnerCount) {
    const winner = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    if (winners.includes(winner)) continue;
    winners.push(winner);
    for (let i = pool.length - 1; i >= 0; i--) if (pool[i] === winner) pool.splice(i, 1);
  }
  g.ended = true; g.endedAt = Date.now(); g.winners = winners;
  await saveGiveaways();
  if (activeTimers.has(messageId)) clearTimeout(activeTimers.get(messageId));
  activeTimers.delete(messageId);
  try {
    const { channel, message } = await fetchGiveawayMessage(g);
    await message.edit({ embeds: [giveawayEmbed(g)], components: [giveawayButtons(messageId, true)] });
    if (winners.length) await channel.send({ content: "🎉 Congratulations " + winners.map(id => "<@" + id + ">").join(", ") + "! You won **" + g.prize + "**!", allowedMentions: { users: winners } });
    else await channel.send("The giveaway for **" + g.prize + "** ended with no entries.");
  } catch (error) { console.error("Could not update ended giveaway message:", error); }
  return winners;
}

function validatePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("The JSON root must be an object.");
  if (Array.isArray(payload.components)) {
    if (payload.components.length < 1 || payload.components.length > 40) throw new Error("Components V2 messages need 1–40 top-level components.");
    if (payload.embeds || payload.content) throw new Error("Components V2 cannot be mixed with traditional embeds or message content.");
    const flags = Number(payload.flags || 0);
    if (!Number.isInteger(flags) || flags < 0) throw new Error("The flags value must be a non-negative integer.");
    return { ...payload, flags: flags | 32768 };
  }
  const normalized = Array.isArray(payload.embeds) ? payload : { embeds: [payload] };
  if (!Array.isArray(normalized.embeds) || normalized.embeds.length < 1 || normalized.embeds.length > 10) throw new Error("Provide 1–10 embeds, or a Components V2 components array.");
  for (const embed of normalized.embeds) if (!embed || typeof embed !== "object" || Array.isArray(embed)) throw new Error("Each embed must be a JSON object.");
  return normalized;
}
function isAllowedInvite(input) {
  try {
    const url = new URL(input);
    return url.protocol === "https:" &&
      ((url.hostname === "discord.gg") || ((url.hostname === "discord.com" || url.hostname === "www.discord.com") && url.pathname.startsWith("/invite/")));
  } catch { return false; }
}
function hasPermission(interaction, permission) {
  return !!interaction.memberPermissions?.has(permission);
}
async function logStaffAction(guild, moderator, action, target, reason, extra = "") {
  const config = getSettings(guild.id);
  if (!config.staffLogChannelId) return;
  const channel = await guild.channels.fetch(config.staffLogChannelId).catch(() => null);
  if (!channel || !channel.isTextBased() || typeof channel.send !== "function") return;
  const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("🛡️ Staff action: " + action)
    .addFields(
      { name: "Moderator", value: moderator ? moderator.tag + " (`" + moderator.id + "`)" : "Unknown", inline: true },
      { name: "Target", value: target || "Not applicable", inline: true },
      { name: "Reason", value: (reason || "No reason provided.").slice(0, 1024) }
    ).setTimestamp();
  if (extra) embed.addFields({ name: "Details", value: extra.slice(0, 1024) });
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(error => console.error("Staff action log failed:", error));
}
function hasModRole(interaction) {
  const roles = interaction.member?.roles;
  const roleId = interaction.guildId ? getSettings(interaction.guildId).staffRoleId : "";
  if (!roleId) return !!interaction.memberPermissions?.has(Permissions.ManageGuild);
  return !!(roles?.cache?.has(roleId) || (Array.isArray(roles) && roles.includes(roleId)) || interaction.memberPermissions?.has(Permissions.Administrator));
}

client.once("clientReady", async () => {
  console.log("Logged in as " + client.user.tag);
  await loadPartnerships();
  await loadGuildSettings();
  await loadWarnings();
  await loadXpRecords();
  await loadBotProfile();
  applyBotPresence();
  for (const g of Object.values(giveaways)) if (!g.ended) scheduleGiveaway(g);
  for (const guild of client.guilds.cache.values()) {
    const config = getSettings(guild.id);
    if (config.partnerAutoPanel) await ensurePanel(guild, "partner", config.partnerPanelChannelId).catch(e => console.error("Partner panel auto-post failed:", e));
    if (config.ticketsEnabled && config.ticketPanelChannelId) await ensurePanel(guild, "ticket", config.ticketPanelChannelId).catch(e => console.error("Ticket panel auto-post failed:", e));
  }
});

client.on("interactionCreate", async interaction => {
  if (interaction.isButton() && interaction.customId.startsWith("xpimport:")) {
    const [, action, guildId, requesterId] = interaction.customId.split(":");
    if (interaction.guildId !== guildId || interaction.user.id !== requesterId || !interaction.memberPermissions?.has(Permissions.ManageGuild)) {
      await interaction.reply({ content: "This import confirmation belongs to the staff member who started it in the original server.", flags: MessageFlags.Ephemeral }); return;
    }
    if (action === "cancel") { await interaction.update({ content: "Arcane XP import cancelled. No XP was changed.", components: [], embeds: [] }); return; }
    if (action !== "confirm") return;
    await interaction.deferUpdate();
    try {
      const result = await importArcaneForGuild(guildId);
      await interaction.editReply({ content: "✅ Arcane XP import complete. Imported **" + result.imported + "** members, kept **" + result.kept + "** existing " + serverName(interaction.guild) + " records, total **" + result.total + "**. Run /leaderboard to see the rankings.", embeds: [], components: [] });
    } catch (error) {
      await interaction.editReply({ content: "❌ " + error.message, embeds: [], components: [] });
    }
    return;
  }
  if (interaction.isButton() && interaction.customId.startsWith("dm:")) {
    const [, action, jobId] = interaction.customId.split(":");
    const job = pendingDmJobs.get(jobId);
    if (!job || job.requesterId !== interaction.user.id) {
      await interaction.reply({ content: "This DM confirmation has expired or belongs to someone else.", flags: MessageFlags.Ephemeral }); return;
    }
    if (action === "cancel") {
      pendingDmJobs.delete(jobId);
      await interaction.update({ content: "DM broadcast cancelled.", embeds: [], components: [] }); return;
    }
    if (action !== "confirm") return;
    pendingDmJobs.delete(jobId);
    await interaction.update({ content: "Starting DM delivery… I'll report how many succeeded and failed.", embeds: [], components: [] });
    try {
      let recipients = [];
      if (job.type === "user") {
        const user = await client.users.fetch(job.targetId);
        recipients = [user];
      } else {
        const guild = await client.guilds.fetch(job.guildId);
        const members = await guild.members.fetch();
        recipients = [...members.values()]
          .filter(member => !member.user.bot && (job.type === "everyone" || member.roles.cache.has(job.targetId)))
          .map(member => member.user);
      }
      let sent = 0, failed = 0, skipped = 0;
      for (const user of recipients) {
        if (user.bot) { skipped++; continue; }
        try { await user.send({ content: job.message, allowedMentions: { parse: [] } }); await recordDmMessage(user,{direction:"out",content:job.message,createdAt:Date.now()}); sent++; }
        catch { failed++; }
        await new Promise(resolve => setTimeout(resolve, 1200));
      }
      await interaction.followUp({ content: "DM delivery finished. Sent: **" + sent + "** • Failed/DMs closed: **" + failed + "** • Skipped bots: **" + skipped + "**.", flags: MessageFlags.Ephemeral });
    } catch (error) {
      console.error("DM delivery failed:", error);
      await interaction.followUp({ content: "Couldn't complete the DM delivery. Check that the Server Members Intent is enabled and that I have access to the members.", flags: MessageFlags.Ephemeral }).catch(() => {});
    }
    return;
  }
  if (interaction.isButton() && interaction.customId.startsWith("giveaway:")) {
    const [prefix, action, messageId] = interaction.customId.split(":");
    const g = giveaways[messageId];
    if (!g || g.ended) {
      await interaction.reply({ content: "This giveaway has ended or is unavailable.", flags: MessageFlags.Ephemeral }); return;
    }
    const entered = g.entries.includes(interaction.user.id);
    if (action === "join") {
      if (entered) { await interaction.reply({ content: "You're already entered!", flags: MessageFlags.Ephemeral }); return; }
      const member = await interaction.guild.members.fetch(interaction.user.id);
      if (g.requiredRoleId && !member.roles.cache.has(g.requiredRoleId)) { await interaction.reply({ content: "You need <@&" + g.requiredRoleId + "> to enter this giveaway.", flags: MessageFlags.Ephemeral }); return; }
      const extra = g.bonusRoleId && member.roles.cache.has(g.bonusRoleId) ? Math.max(0, Math.min(5, Number(g.bonusEntries) || 0)) : 0;
      g.entries.push(interaction.user.id, ...Array(extra).fill(interaction.user.id));
    } else if (action === "leave") {
      if (!entered) { await interaction.reply({ content: "You haven't entered this giveaway.", flags: MessageFlags.Ephemeral }); return; }
      g.entries = g.entries.filter(id => id !== interaction.user.id);
    } else return;
    await saveGiveaways();
    await interaction.update({ embeds: [giveawayEmbed(g)], components: [giveawayButtons(messageId, false)] });
    return;
  }

  if (interaction.isButton() && interaction.customId.startsWith("settings:")) {
    if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ content: "You need Manage Server to change bot settings.", flags: MessageFlags.Ephemeral }); return; }
    const config = getSettings(interaction.guildId);
    if (interaction.customId === "settings:xp-edit") {
      const modal = new ModalBuilder().setCustomId("settings:xp-modal").setTitle("Level-up announcement channel");
      modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("xp_channel").setLabel("Channel ID (blank = message channel)").setStyle(TextInputStyle.Short).setRequired(false).setValue(config.levelUpChannelId || "").setMaxLength(25)));
      await interaction.showModal(modal); return;
    }
    if (interaction.customId === "settings:badwords-edit") {
      const modal = new ModalBuilder().setCustomId("settings:badwords-modal").setTitle("Custom blocked words");
      modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("custom_bad_words").setLabel("Extra words, comma-separated (blank clears)").setStyle(TextInputStyle.Paragraph).setRequired(false).setValue((config.customBadWords || []).join(", ").slice(0, 4000)).setMaxLength(4000)));
      await interaction.showModal(modal); return;
    }
    if (interaction.customId.startsWith("settings:automod-toggle:")) {
      const key = interaction.customId.split(":")[2];
      if (["autoModEnabled", "filterBadWords", "filterInvites", "filterLinks", "filterMentions", "filterSpam"].includes(key)) {
        config[key] = !config[key]; await saveGuildSettings();
        await interaction.update({ embeds: [settingsEmbed(interaction.guildId)], components: settingsRows() });
      }
      return;
    }
    if (interaction.customId === "settings:ticket-categories") {
      const modal = new ModalBuilder().setCustomId("settings:ticket-categories-modal").setTitle("Ticket channel categories");
      modal.addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("support_category").setLabel("Support ticket category ID").setStyle(TextInputStyle.Short).setRequired(false).setValue(config.supportCategoryId || "").setMaxLength(25)),
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("partner_category").setLabel("Partnership ticket category ID").setStyle(TextInputStyle.Short).setRequired(false).setValue(config.partnerCategoryId || "").setMaxLength(25))
      );
      await interaction.showModal(modal); return;
    }
    if (interaction.customId === "settings:staff-roles") {
      const modal = new ModalBuilder().setCustomId("settings:staff-roles-modal").setTitle("Staff application roles");
      modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("staff_roles").setLabel("Role names, separated by commas").setStyle(TextInputStyle.Paragraph).setRequired(true).setValue((config.staffApplicationRoles || []).join(", ").slice(0, 1000)).setMaxLength(1000)));
      await interaction.showModal(modal); return;
    }
    if (interaction.customId === "settings:log-edit") {
      const modal = new ModalBuilder().setCustomId("settings:log-modal").setTitle("Staff action log channel");
      modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("staff_log_channel").setLabel("Staff log channel ID (blank disables logs)").setStyle(TextInputStyle.Short).setRequired(false).setValue(config.staffLogChannelId || "").setMaxLength(25)));
      await interaction.showModal(modal); return;
    }
    if (interaction.customId === "settings:edit") {
      const modal = new ModalBuilder().setCustomId("settings:edit-modal").setTitle(serverName(interaction.guild) + " Settings");
      const fields = [
        ["partner_channel", "Partnership panel channel ID", config.partnerPanelChannelId],
        ["ticket_channel", "Support ticket panel channel ID", config.ticketPanelChannelId],
        ["review_channel", "Partnership review channel ID", config.reviewChannelId],
        ["staff_role", "Staff role ID", config.staffRoleId],
        ["ping_user", "Ticket ping user ID", config.partnerPingUserId]
      ];
      for (const [key, label, value] of fields) modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(key).setLabel(label).setStyle(TextInputStyle.Short).setRequired(false).setValue(value || "").setMaxLength(25)));
      await interaction.showModal(modal); return;
    }
    const key = interaction.customId.split(":")[2];
    if (["partnerAutoPanel", "ticketsEnabled", "ticketPing", "levelUpAnnouncements"].includes(key)) {
      config[key] = !config[key]; await saveGuildSettings();
      if (key === "partnerAutoPanel" && config.partnerAutoPanel) await ensurePanel(interaction.guild, "partner", config.partnerPanelChannelId);
      if (key === "ticketsEnabled" && config.ticketsEnabled && config.ticketPanelChannelId) await ensurePanel(interaction.guild, "ticket", config.ticketPanelChannelId);
      await interaction.update({ embeds: [settingsEmbed(interaction.guildId)], components: settingsRows() });
    }
    return;
  }

  if (interaction.isModalSubmit() && interaction.customId === "settings:xp-modal") {
    if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ content: "You need Manage Server to change bot settings.", flags: MessageFlags.Ephemeral }); return; }
    const value = interaction.fields.getTextInputValue("xp_channel").trim();
    if (value && !/^\d{17,20}$/.test(value)) { await interaction.reply({ content: "Enter a valid Discord text channel ID, or leave it blank to use the channel where the member levels up.", flags: MessageFlags.Ephemeral }); return; }
    getSettings(interaction.guildId).levelUpChannelId = value;
    await saveGuildSettings();
    await interaction.reply({ content: value ? "Level-up announcements will be sent to <#" + value + ">." : "Level-up announcements will be sent in the channel where the member earns the level.", flags: MessageFlags.Ephemeral }); return;
  }
  if (interaction.isModalSubmit() && interaction.customId === "settings:badwords-modal") {
    if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ content: "You need Manage Server to change bot settings.", flags: MessageFlags.Ephemeral }); return; }
    const raw = interaction.fields.getTextInputValue("custom_bad_words");
    const words = [...new Set(raw.split(",").map(w => w.trim().toLowerCase()).filter(w => w && w.length <= 50))].slice(0, 100);
    getSettings(interaction.guildId).customBadWords = words; await saveGuildSettings();
    await interaction.reply({ content: "Saved " + words.length + " custom blocked words. The built-in list remains active.", flags: MessageFlags.Ephemeral }); return;
  }
  if (interaction.isModalSubmit() && interaction.customId === "settings:ticket-categories-modal") {
    if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ content: "You need Manage Server to change bot settings.", flags: MessageFlags.Ephemeral }); return; }
    const config = getSettings(interaction.guildId);
    const support = interaction.fields.getTextInputValue("support_category").trim();
    const partner = interaction.fields.getTextInputValue("partner_category").trim();
    for (const value of [support, partner]) if (value && !/^\d{17,20}$/.test(value)) { await interaction.reply({ content: "Enter valid category IDs, or leave a field blank.", flags: MessageFlags.Ephemeral }); return; }
    config.supportCategoryId = support; config.partnerCategoryId = partner; await saveGuildSettings();
    await interaction.reply({ content: "Saved ticket categories. New tickets will be created in the selected categories.", flags: MessageFlags.Ephemeral }); return;
  }
  if (interaction.isModalSubmit() && interaction.customId === "settings:staff-roles-modal") {
    if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ content: "You need Manage Server to change bot settings.", flags: MessageFlags.Ephemeral }); return; }
    const roles = [...new Set(interaction.fields.getTextInputValue("staff_roles").split(",").map(x => x.trim()).filter(x => x && x.length <= 60))].slice(0, 5);
    if (!roles.length) { await interaction.reply({ content: "Add at least one role name.", flags: MessageFlags.Ephemeral }); return; }
    getSettings(interaction.guildId).staffApplicationRoles = roles; await saveGuildSettings();
    await interaction.reply({ content: "Saved staff application roles: " + roles.join(", "), flags: MessageFlags.Ephemeral }); return;
  }
  if (interaction.isModalSubmit() && interaction.customId === "settings:log-modal") {
    if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ content: "You need Manage Server to change bot settings.", flags: MessageFlags.Ephemeral }); return; }
    const value = interaction.fields.getTextInputValue("staff_log_channel").trim();
    if (value && !/^\d{17,20}$/.test(value)) { await interaction.reply({ content: "Enter a valid Discord channel ID, or leave it blank to disable staff logs.", flags: MessageFlags.Ephemeral }); return; }
    getSettings(interaction.guildId).staffLogChannelId = value;
    await saveGuildSettings();
    await interaction.reply({ embeds: [settingsEmbed(interaction.guildId)], components: settingsRows(), flags: MessageFlags.Ephemeral });
    return;
  }
  if (interaction.isModalSubmit() && interaction.customId === "settings:edit-modal") {
    if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ content: "You need Manage Server to change bot settings.", flags: MessageFlags.Ephemeral }); return; }
    const config = getSettings(interaction.guildId);
    const fields = { partnerPanelChannelId: "partner_channel", ticketPanelChannelId: "ticket_channel", reviewChannelId: "review_channel", staffRoleId: "staff_role", partnerPingUserId: "ping_user" };
    for (const [key, field] of Object.entries(fields)) {
      const value = interaction.fields.getTextInputValue(field).trim();
      if (value && !/^[0-9]{17,20}$/.test(value)) { await interaction.reply({ content: "Enter a valid Discord ID for " + key + ", or leave it blank to clear it.", flags: MessageFlags.Ephemeral }); return; }
      config[key] = value;
    }
    await saveGuildSettings();
    if (config.partnerAutoPanel) await ensurePanel(interaction.guild, "partner", config.partnerPanelChannelId);
    if (config.ticketsEnabled && config.ticketPanelChannelId) await ensurePanel(interaction.guild, "ticket", config.ticketPanelChannelId);
    await interaction.reply({ embeds: [settingsEmbed(interaction.guildId)], components: settingsRows(), flags: MessageFlags.Ephemeral }); return;
  }

  if (interaction.isButton() && interaction.customId === "ticket:open") {
    const config = getSettings(interaction.guildId);
    if (!config.ticketsEnabled) { await interaction.reply({ content: "Tickets are disabled in this server.", flags: MessageFlags.Ephemeral }); return; }
    if (!config.staffRoleId) { await interaction.reply({ content: "This server needs a staff role configured first. Ask an administrator to set it in /settings.", flags: MessageFlags.Ephemeral }); return; }
    const existing = Object.values(ticketRecords).find(t => t.guildId === interaction.guildId && t.userId === interaction.user.id && !t.closed);
    if (existing) { await interaction.reply({ content: "You already have an open ticket: <#" + existing.channelId + ">.", flags: MessageFlags.Ephemeral }); return; }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const safe = interaction.user.username.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30) || "member";
    const ticket = await interaction.guild.channels.create({
      name: "ticket-" + safe, type: ChannelType.GuildText,
      parent: config.supportCategoryId || undefined,
      topic: "Support ticket opened by " + interaction.user.tag + " (" + interaction.user.id + ")",
      permissionOverwrites: [
        { id: interaction.guild.roles.everyone.id, deny: [Permissions.ViewChannel] },
        { id: interaction.user.id, allow: [Permissions.ViewChannel, Permissions.SendMessages, Permissions.ReadMessageHistory, Permissions.AttachFiles, Permissions.EmbedLinks] },
        ...(config.staffRoleId ? [{ id: config.staffRoleId, allow: [Permissions.ViewChannel, Permissions.SendMessages, Permissions.ReadMessageHistory, Permissions.ManageMessages] }] : []),
        { id: client.user.id, allow: [Permissions.ViewChannel, Permissions.SendMessages, Permissions.ReadMessageHistory, Permissions.ManageChannels] }
      ]
    });
    const ticketId = interaction.id;
    ticketRecords[ticketId] = { guildId: interaction.guildId, userId: interaction.user.id, channelId: ticket.id, closed: false, createdAt: Date.now(), type: "support" };
    await saveGuildSettings();
    const pingId = config.partnerPingUserId || "";
    const ping = config.ticketPing && pingId ? " <@" + pingId + ">" : "";
    await ticket.send({ content: "<@" + interaction.user.id + ">" + ping +  (config.staffRoleId ? " <@&" + config.staffRoleId + ">" : ""), embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("🎫 Support Request Opened").setDescription("Welcome to your private " + serverName(interaction.guild) + " support ticket. Please explain the issue below and include any relevant details or screenshots. A staff member will be with you shortly.")
      .addFields({ name: "👤 Ticket owner", value: "<@" + interaction.user.id + ">", inline: true }, { name: "📌 Status", value: "🟢 Open", inline: true }, { name: "🧭 Next step", value: "Send your message in this channel. Staff can review the conversation and export a full transcript when needed." })
      .setFooter({ text: serverName(interaction.guild) + " Support • Keep all updates in this ticket" }).setTimestamp()], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket:close:" + ticketId).setLabel("Close ticket").setEmoji("🔒").setStyle(ButtonStyle.Danger))], allowedMentions: { users: [interaction.user.id, ...(config.ticketPing && pingId ? [pingId] : [])], roles: config.staffRoleId ? [config.staffRoleId] : [] } });
    await interaction.editReply("Your private support ticket is open: <#" + ticket.id + ">."); return;
  }

  if (interaction.isButton() && interaction.customId.startsWith("ticket:close:")) {
    const ticketId = interaction.customId.split(":")[2], record = ticketRecords[ticketId];
    if (!record || record.channelId !== interaction.channelId) { await interaction.reply({ content: "Ticket not found.", flags: MessageFlags.Ephemeral }); return; }
    if (interaction.user.id !== record.userId && !hasModRole(interaction) && !interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ content: "Only the ticket owner or staff can close this ticket.", flags: MessageFlags.Ephemeral }); return; }
    record.transcript = await collectTicketTranscript(interaction.channel);
    record.closed = true; record.closedAt = Date.now(); await saveGuildSettings();
    await interaction.reply("🔒 Ticket transcript saved. This ticket will be deleted in 5 seconds.");
    setTimeout(() => interaction.channel?.delete("Support ticket closed").catch(() => {}), 5000); return;
  }

  if (interaction.isButton() && interaction.customId.startsWith("staffapply:open:")) {
    const index = Number(interaction.customId.split(":")[2]);
    const role = getSettings(interaction.guildId).staffApplicationRoles?.[index];
    if (!role) { await interaction.reply({ content: "That staff role is no longer available. Please use the latest application panel.", flags: MessageFlags.Ephemeral }); return; }
    const modal = new ModalBuilder().setCustomId("staffapply:submit:" + index).setTitle("Apply: " + role.slice(0, 35));
    modal.addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("age").setLabel("Your age (optional)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(10)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("experience").setLabel("Why should we choose you?").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("availability").setLabel("Your availability").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(200))
    );
    await interaction.showModal(modal); return;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("staffapply:submit:")) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const index = Number(interaction.customId.split(":")[2]);
    const role = getSettings(interaction.guildId).staffApplicationRoles?.[index];
    const reviewId = getSettings(interaction.guildId).reviewChannelId;
    const channel = reviewId ? await interaction.guild.channels.fetch(reviewId).catch(() => null) : null;
    if (!role || !channel?.isTextBased() || !channel.send) throw new Error("Staff application review channel is not configured. Ask an administrator to set the review channel in /settings.");
    const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("📝 Staff Application")
      .addFields(
        { name: "Applicant", value: interaction.user.tag + " (" + interaction.user.id + ")" },
        { name: "Role", value: role, inline: true },
        { name: "Age", value: interaction.fields.getTextInputValue("age") || "Not provided", inline: true },
        { name: "Why should we choose you?", value: interaction.fields.getTextInputValue("experience") },
        { name: "Availability", value: interaction.fields.getTextInputValue("availability") }
      ).setTimestamp();
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    await interaction.editReply("Your application for **" + role + "** has been sent to the staff team. Thank you!");
    return;
  }
  if (interaction.isButton() && interaction.customId === "partner:open") {
    const modal = new ModalBuilder().setCustomId("partner:application").setTitle(serverName(interaction.guild) + " Partnership Application");
    const server = new TextInputBuilder().setCustomId("server_name").setLabel("Server name").setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(true);
    const invite = new TextInputBuilder().setCustomId("invite").setLabel("Permanent Discord invite").setStyle(TextInputStyle.Short).setMaxLength(200).setRequired(true);
    const description = new TextInputBuilder().setCustomId("description").setLabel("Tell us about your server").setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true);
    const contact = new TextInputBuilder().setCustomId("contact").setLabel("Contact / extra details (optional)").setStyle(TextInputStyle.Paragraph).setMaxLength(300).setRequired(false);
    modal.addComponents(new ActionRowBuilder().addComponents(server),new ActionRowBuilder().addComponents(invite),new ActionRowBuilder().addComponents(description),new ActionRowBuilder().addComponents(contact));
    await interaction.showModal(modal);
    return;
  }

  if (interaction.isModalSubmit() && interaction.customId === "partner:application") {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const serverName = interaction.fields.getTextInputValue("server_name").trim();
    const invite = interaction.fields.getTextInputValue("invite").trim();
    const description = interaction.fields.getTextInputValue("description").trim();
    const contact = interaction.fields.getTextInputValue("contact")?.trim() || "Not provided";
    if (!isAllowedInvite(invite)) throw new Error("Please provide a valid HTTPS Discord invite (discord.gg or discord.com/invite).");
    if (!interaction.guild) throw new Error("Submit partnership applications inside " + serverName(interaction.guild) + ".");
    const safeName = serverName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 35) || "application";
    const config = getSettings(interaction.guildId);
    if (!config.staffRoleId) throw new Error("This server needs a staff role configured first. Ask an administrator to set it in /settings.");
    const ticket = await interaction.guild.channels.create({
      name: "partner-" + safeName,
      type: ChannelType.GuildText,
      parent: config.partnerCategoryId || undefined,
      topic: "Partnership application from " + interaction.user.tag + " (" + interaction.user.id + ")",
      permissionOverwrites: [
        { id: interaction.guild.roles.everyone.id, deny: [Permissions.ViewChannel] },
        { id: interaction.user.id, allow: [Permissions.ViewChannel, Permissions.SendMessages, Permissions.ReadMessageHistory, Permissions.AttachFiles, Permissions.EmbedLinks] },
        ...(config.staffRoleId ? [{ id: config.staffRoleId, allow: [Permissions.ViewChannel, Permissions.SendMessages, Permissions.ReadMessageHistory, Permissions.ManageMessages] }] : []),
        { id: client.user.id, allow: [Permissions.ViewChannel, Permissions.SendMessages, Permissions.ReadMessageHistory, Permissions.ManageChannels, Permissions.ManageMessages] }
      ]
    });
    const submissionId = interaction.id;
    const submission = { userId: interaction.user.id, serverName, invite, description, contact, status: "pending", ticketChannelId: ticket.id, guildId: interaction.guildId, createdAt: Date.now() };
    const embed = makePartnershipApplicationEmbed(submission);
    const closeRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("partner:edit:" + submissionId).setLabel("Update advert").setEmoji("✏️").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("partner:close:" + submissionId).setLabel("Close ticket").setEmoji("🔒").setStyle(ButtonStyle.Secondary)
    );
    const pingId = config.partnerPingUserId || "";
    const alreadyPinged = embed.data?.description?.includes("<@" + pingId + ">") || false;
    const ping = config.ticketPing && pingId && !alreadyPinged ? " <@" + pingId + ">" : "";
    const ticketMessage = await ticket.send({ content: "<@" + interaction.user.id + ">" + (config.staffRoleId ? " <@&" + config.staffRoleId + ">" : "") + ping, embeds: [embed], components: [closeRow], allowedMentions: { users: [interaction.user.id, ...(ping ? [pingId] : [])], roles: config.staffRoleId ? [config.staffRoleId] : [] } });
    submission.ticketMessageId = ticketMessage.id;
    partnershipSubmissions[submissionId] = submission;
    await savePartnerships();
    const reviewChannelId = config.reviewChannelId;
    if (reviewChannelId) {
      const reviewChannel = await client.channels.fetch(reviewChannelId).catch(() => null);
      if (reviewChannel?.isTextBased() && reviewChannel.send) {
        const reviewRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("partner:approve:" + submissionId).setLabel("Approve").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId("partner:decline:" + submissionId).setLabel("Decline").setStyle(ButtonStyle.Danger)
        );
        const reviewMessage = await reviewChannel.send({ embeds: [embed], components: [reviewRow] });
        partnershipSubmissions[submissionId].reviewChannelId = reviewChannel.id;
        partnershipSubmissions[submissionId].reviewMessageId = reviewMessage.id;
        await savePartnerships();
      }
    }
    await interaction.editReply("✅ Your private partnership ticket has been opened: <#" + ticket.id + ">. Our staff will be with you soon.");
    return;
  }

  if (interaction.isButton() && interaction.customId.startsWith("partner:edit:")) {
    const submissionId = interaction.customId.split(":")[2];
    const submission = partnershipSubmissions[submissionId];
    if (!submission || submission.ticketChannelId !== interaction.channelId || submission.userId !== interaction.user.id) {
      await interaction.reply({ content: "Only the applicant can update this partnership advert.", flags: MessageFlags.Ephemeral }); return;
    }
    const modal = new ModalBuilder().setCustomId("partner:edit-submit:" + submissionId).setTitle("Update partnership advert");
    modal.addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("server_name").setLabel("Server name").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100).setValue(String(submission.serverName || "").slice(0,100))),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("invite").setLabel("Permanent Discord invite").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(200).setValue(String(submission.invite || "").slice(0,200))),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("description").setLabel("Server advert / description").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000).setValue(String(submission.description || "").slice(0,1000))),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("contact").setLabel("Contact / extra details").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(300).setValue(String(submission.contact || "").slice(0,300)))
    );
    await interaction.showModal(modal); return;
  }

  if (interaction.isModalSubmit() && interaction.customId.startsWith("partner:edit-submit:")) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const submissionId = interaction.customId.split(":")[2];
    const submission = partnershipSubmissions[submissionId];
    if (!submission || submission.userId !== interaction.user.id || submission.guildId !== interaction.guildId) throw new Error("You cannot edit this partnership application.");
    const serverName = interaction.fields.getTextInputValue("server_name").trim();
    const invite = interaction.fields.getTextInputValue("invite").trim();
    const description = interaction.fields.getTextInputValue("description").trim();
    const contact = interaction.fields.getTextInputValue("contact").trim() || "Not provided";
    if (!serverName || !description || !isAllowedInvite(invite)) throw new Error("Enter a server name, description and a valid HTTPS Discord invite.");
    Object.assign(submission, { serverName, invite, description, contact, updatedAt: Date.now() });
    await savePartnerships();
    const updatedEmbed = makePartnershipApplicationEmbed(submission);
    const ticketChannel = await interaction.guild.channels.fetch(submission.ticketChannelId).catch(() => null);
    if (ticketChannel?.isTextBased()) {
      const original = submission.ticketMessageId ? await ticketChannel.messages.fetch(submission.ticketMessageId).catch(() => null) : null;
      if (original) await original.edit({ embeds: [updatedEmbed] });
    }
    if (submission.reviewChannelId && submission.reviewMessageId) {
      const reviewChannel = await interaction.guild.channels.fetch(submission.reviewChannelId).catch(() => null);
      const reviewMessage = reviewChannel?.isTextBased() ? await reviewChannel.messages.fetch(submission.reviewMessageId).catch(() => null) : null;
      if (reviewMessage) await reviewMessage.edit({ embeds: [updatedEmbed] });
    }
    if (submission.status === "approved" && submission.announcementChannelId && submission.announcementMessageId) {
      const announcementChannel = await interaction.guild.channels.fetch(submission.announcementChannelId).catch(() => null);
      const announcementMessage = announcementChannel?.isTextBased() ? await announcementChannel.messages.fetch(submission.announcementMessageId).catch(() => null) : null;
      if (announcementMessage) {
        const announcement = new EmbedBuilder().setColor(0xff9417).setTitle("🤝 New Partnership: " + serverName.slice(0,240))
          .setDescription(description.slice(0,3500) + "\n\n**Join our partner:** " + invite)
          .addFields({ name: "🌐 Community", value: "[" + serverName.replace(/[\[\]]/g,"") + "](" + invite + ")" })
          .setFooter({ text: serverName(interaction.guild) + " • Partnerships" }).setTimestamp();
        await announcementMessage.edit({ embeds: [announcement] });
      }
    }
    await interaction.editReply("✅ Your partnership details have been updated in the ticket and staff review. " + (submission.status === "approved" ? "The published advert has also been updated where it was linked." : ""));
    return;
  }

  if (interaction.isButton() && interaction.customId.startsWith("partner:close:")) {
    const submissionId = interaction.customId.split(":")[2];
    const submission = partnershipSubmissions[submissionId];
    if (!submission || submission.ticketChannelId !== interaction.channelId) {
      await interaction.reply({ content: "This ticket could not be found.", flags: MessageFlags.Ephemeral }); return;
    }
    const isApplicant = interaction.user.id === submission.userId;
    const isStaff = hasModRole(interaction) || interaction.memberPermissions?.has(Permissions.ManageGuild);
    if (!isApplicant && !isStaff) {
      await interaction.reply({ content: "Only the applicant or staff can close this ticket.", flags: MessageFlags.Ephemeral }); return;
    }
    submission.transcript = await collectTicketTranscript(interaction.channel);
    submission.closed = true; submission.closedAt = Date.now(); await savePartnerships();
    await interaction.reply({ content: "🔒 Partnership transcript saved. This ticket will be deleted in 5 seconds." });
    setTimeout(() => interaction.channel?.delete("Partnership ticket closed by " + interaction.user.tag).catch(() => {}), 5000);
    return;
  }

  if (interaction.isButton() && interaction.customId.startsWith("partner:")) {
    const [, action, submissionId] = interaction.customId.split(":");
    const submission = partnershipSubmissions[submissionId];
    if (!submission || submission.status !== "pending") {
      await interaction.reply({ content: "This application has already been reviewed or is unavailable.", flags: MessageFlags.Ephemeral }); return;
    }
    if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) {
      await interaction.reply({ content: "Only staff with Manage Server can review partnership applications.", flags: MessageFlags.Ephemeral }); return;
    }
    submission.status = action === "approve" ? "approved" : "declined";
    submission.reviewedBy = interaction.user.id;
    submission.reviewedAt = Date.now();
    await savePartnerships();
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("partner:approve:" + submissionId).setLabel("Approve").setStyle(ButtonStyle.Success).setDisabled(true),
      new ButtonBuilder().setCustomId("partner:decline:" + submissionId).setLabel("Decline").setStyle(ButtonStyle.Danger).setDisabled(true)
    );
    const updated = EmbedBuilder.from(interaction.message.embeds[0]).setColor(action === "approve" ? 0x2ecc71 : 0xe74c3c)
      .addFields({ name: "Review", value: (action === "approve" ? "Approved" : "Declined") + " by " + interaction.user.tag });
    await interaction.update({ embeds: [updated], components: [row] });
    if (action === "approve" && !submission.announcementChannelId) {
      const config = getSettings(interaction.guildId);
      const announcementChannelId = config.partnerAnnouncementChannelId || config.partnerPanelChannelId;
      const announcementChannel = announcementChannelId ? await interaction.guild.channels.fetch(announcementChannelId).catch(() => null) : null;
      if (announcementChannel?.isTextBased() && announcementChannel.send) {
        const pingId = String(config.partnerPingUserId || "").trim();
        const ping = /^\d{17,20}$/.test(pingId) ? "<@" + pingId + ">" : "";
        const announcement = new EmbedBuilder().setColor(0xff9417)
          .setTitle("🤝 New Partnership: " + String(submission.serverName || "Partner").slice(0, 240))
          .setDescription(String(submission.description || "").slice(0, 3500) + "\n\n**Join our partner:** " + String(submission.invite || ""))
          .addFields({ name: "🌐 Community", value: "[" + String(submission.serverName || "Partner").replace(/[\[\]]/g, "") + "](" + String(submission.invite || "") + ")" })
          .setFooter({ text: serverName(interaction.guild) + " • Partnerships" }).setTimestamp();
        const announcementMessage = await announcementChannel.send({ content: ping || undefined, embeds: [announcement], allowedMentions: ping ? { users: [pingId] } : { parse: [] } });
        submission.announcementChannelId = announcementChannel.id;
        submission.announcementMessageId = announcementMessage.id;
        await savePartnerships();
      } else {
        console.warn("Partnership approved but no valid announcement channel is configured for guild " + interaction.guildId);
      }
    }
    const applicant = await client.users.fetch(submission.userId).catch(() => null);
    if (applicant) await applicant.send("Your " + serverName(interaction.guild) + " partnership application for **" + submission.serverName + "** was **" + submission.status + "**.").catch(() => {});
    return;
  }

  if (!interaction.isChatInputCommand()) return;
  const ephemeral = { flags: MessageFlags.Ephemeral };
  try {
    if (interaction.commandName === "postembed") {
      const userInstalled = interaction.authorizingIntegrationOwners?.[ApplicationIntegrationType.UserInstall] === interaction.user.id;
      if (interaction.guild && !userInstalled && !hasPermission(interaction, Permissions.ManageMessages)) {
        await interaction.reply({ ...ephemeral, content: "You need Manage Messages to use this command here." }); return;
      }
      await interaction.deferReply(ephemeral);
      const channel = interaction.options.getChannel("channel") || interaction.channel;
      const attachment = interaction.options.getAttachment("json");
      if (!channel || !channel.isTextBased() || typeof channel.send !== "function") throw new Error("I can't post in this chat. Try a text channel or DM.");
      if (!attachment.name.toLowerCase().endsWith(".json")) throw new Error("The attachment must be a .json file.");
      if (attachment.size > 100000) throw new Error("The JSON file is too large (100 KB maximum).");
      const response = await fetch(attachment.url);
      if (!response.ok) throw new Error("I couldn't download that attachment.");
      let parsed;
      try { parsed = JSON.parse(await response.text()); } catch { throw new Error("That file isn't valid JSON. Check its quotes, commas and brackets."); }
      await channel.send(validatePayload(parsed));
      await interaction.editReply("Message posted successfully in <#" + channel.id + ">.");
      return;
    }

    if (interaction.commandName === "embed") {
      const userInstalled = interaction.authorizingIntegrationOwners?.[ApplicationIntegrationType.UserInstall] === interaction.user.id;
      if (interaction.guild && !userInstalled && !hasModRole(interaction)) {
        await interaction.reply({ ...ephemeral, content: "You need the designated " + serverName(interaction.guild) + " staff role to post embeds here." });
        return;
      }
      await interaction.deferReply(ephemeral);
      const channel = interaction.channel;
      if (!channel || !channel.isTextBased() || typeof channel.send !== "function") {
        throw new Error("I can't send an embed in this chat. Try a normal text channel or DM.");
      }
      const title = interaction.options.getString("title", true).trim();
      const description = interaction.options.getString("description", true).trim();
      const rawColor = interaction.options.getString("color") || "#ff8c00";
      if (!title || !description) throw new Error("Please add both a title and a description.");
      if (!/^#?[0-9a-fA-F]{6}$/.test(rawColor)) throw new Error("Colour must be a 6-digit hex value, such as #ff8c00.");
      const embed = new EmbedBuilder()
        .setColor(parseInt(rawColor.replace("#", ""), 16))
        .setTitle(title)
        .setDescription(description)
        .setTimestamp();
      if (interaction.guild) embed.setFooter({ text: serverName(interaction.guild) });
      await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
      await interaction.editReply("Your embed has been posted in this chat.");
      return;
    }

    if (interaction.commandName === "giveaway") {
      if (!hasPermission(interaction, Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to manage giveaways." }); return; }
      const sub = interaction.options.getSubcommand();
      if (sub === "create") {
        const prize = interaction.options.getString("prize", true);
        const duration = parseDuration(interaction.options.getString("duration", true));
        const winnerCount = interaction.options.getInteger("winners", true);
        const channel = interaction.options.getChannel("channel", true);
        const requiredRole = interaction.options.getRole("required_role");
        const bonusRole = interaction.options.getRole("bonus_role");
        const bonusEntries = interaction.options.getInteger("bonus_entries") || 1;
        const endsAt = Date.now() + duration;
        const draft = { prize, winnerCount, channelId: channel.id, guildId: interaction.guildId, hostId: interaction.user.id, endsAt, requiredRoleId: requiredRole?.id || "", bonusRoleId: bonusRole?.id || "", bonusEntries: bonusRole ? bonusEntries : 0, entries: [], ended: false, winners: [] };
        const message = await channel.send({ embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("🎉 " + prize).setDescription("**Press the button below to enter!**\n\n🏆 **Winners:** " + winnerCount + "\n👥 **Entries:** 0\n⏰ **Ends:** <t:" + Math.floor(endsAt / 1000) + ":R>").setFooter({ text: serverName(interaction.guild) + " Giveaways" })], components: [giveawayButtons("pending", false)] });
        draft.messageId = message.id;
        await message.edit({ embeds: [giveawayEmbed(draft)], components: [giveawayButtons(message.id, false)] });
        giveaways[message.id] = draft;
        await saveGiveaways(); scheduleGiveaway(draft);
        await interaction.reply({ ...ephemeral, content: "Giveaway created in <#" + channel.id + ">! Message ID: " + message.id });
        return;
      }
      const messageId = interaction.options.getString("message_id", true);
      const g = giveaways[messageId];
      if (!g) throw new Error("I couldn't find a giveaway with that message ID.");
      if (sub === "end") {
        const winners = await finishGiveaway(messageId);
        await interaction.reply({ ...ephemeral, content: winners.length ? "Giveaway ended. Winner(s): " + winners.map(id => "<@" + id + ">").join(", ") : "Giveaway ended, but nobody entered." });
        return;
      }
      if (sub === "reroll") {
        if (!g.ended) throw new Error("End the giveaway before rerolling it.");
        g.previousWinners = [...new Set([...(g.previousWinners || []), ...(g.winners || [])])];
        const previous = new Set(g.previousWinners);
        const pool = g.entries.filter(id => !previous.has(id));
        if (!pool.length) throw new Error("There are no other entrants to reroll.");
        const winner = pool[Math.floor(Math.random() * pool.length)];
        g.winners = [winner]; g.endedAt = Date.now(); await saveGiveaways();
        const { channel } = await fetchGiveawayMessage(g);
        await channel.send({ content: "🎉 Reroll winner for **" + g.prize + "**: <@" + winner + ">!", allowedMentions: { users: [winner] } });
        await interaction.reply({ ...ephemeral, content: "Rerolled! New winner: <@" + winner + ">." });
        return;
      }
    }


    if (interaction.commandName === "importxp") {
      if (!interaction.guild || !interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server and must run this inside " + serverName(interaction.guild) + "." }); return; }
      if (xpRecords.importedGuilds[interaction.guildId]) { await interaction.reply({ ...ephemeral, content: "Arcane XP has already been imported into this server." }); return; }
      const parsed = JSON.parse(await fs.readFile(ARCANE_IMPORT_FILE, "utf8"));
      const existing = parsed.levels.filter(entry => xpRecords.members[xpKey(interaction.guildId, String(entry.userId))]).length;
      const importable = parsed.levels.length - existing;
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("xpimport:confirm:" + interaction.guildId + ":" + interaction.user.id).setLabel("Confirm XP import").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId("xpimport:cancel:" + interaction.guildId + ":" + interaction.user.id).setLabel("Cancel").setStyle(ButtonStyle.Secondary)
      );
      await interaction.reply({ ...ephemeral, content: "**Arcane XP import preview**\\nMembers in export: **" + parsed.levels.length + "**\\nNew records to import: **" + importable + "**\\nExisting " + serverName(interaction.guild) + " records to keep: **" + existing + "**\\n\\nThis is a one-time import for this server. Imported XP and levels will be preserved. New level progress starts at zero. Continue?", components: [row] });
      return;
    }
    if (interaction.commandName === "rank") {
      if (!interaction.guild) throw new Error("Use this command inside " + serverName(interaction.guild) + ".");
      const user = interaction.options.getUser("user") || interaction.user;
      const record = getXpRecord(interaction.guildId, user.id);
      await interaction.reply({ embeds: [makeRankEmbed(interaction.guild, user, record)], ...ephemeral }); return;
    }
    if (interaction.commandName === "leaderboard") {
      if (!interaction.guild) throw new Error("Use this command inside " + serverName(interaction.guild) + ".");
      const rows = Object.values(xpRecords.members).filter(r => r.guildId === interaction.guildId).sort((a,b) => b.xp - a.xp || b.level - a.level).slice(0,10);
      const description = rows.length ? rows.map((r,i) => "**" + (i+1) + ".** <@" + r.userId + "> — Level **" + r.level + "** · **" + Number(r.xp).toLocaleString("en-GB") + " XP**").join("\n") : "No XP records yet. Run /importxp to import the Arcane leaderboard.";
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("🏆 " + serverName(interaction.guild) + " XP Leaderboard").setDescription(description).setFooter({ text: "Top 10 members • " + serverName(interaction.guild) })], ...ephemeral }); return;
    }

    if (interaction.commandName === "settings") {
      if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to open and change bot settings." }); return; }
      await interaction.reply({ embeds: [settingsEmbed(interaction.guildId)], components: settingsRows(), ...ephemeral }); return;
    }
    if (interaction.commandName === "staffapply") {
      if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to post the staff application panel." }); return; }
      const channel = interaction.options.getChannel("channel", true);
      const roles = getSettings(interaction.guildId).staffApplicationRoles || [];
      const rows = [];
      for (let i = 0; i < roles.length; i += 5) rows.push(new ActionRowBuilder().addComponents(...roles.slice(i, i + 5).map((role, j) => new ButtonBuilder().setCustomId("staffapply:open:" + (i + j)).setLabel(role.slice(0, 80)).setStyle(ButtonStyle.Primary))));
      const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("🧡 Join the " + serverName(interaction.guild) + " Staff Team")
        .setDescription("Interested in helping the community? Choose the role you want to apply for below and complete the application form. Applications are sent privately to the staff review channel.")
        .addFields({ name: "Available roles", value: roles.map(r => "• " + r).join("\n").slice(0, 1024) || "No roles configured." })
        .setFooter({ text: serverName(interaction.guild) + " Staff Applications" });
      await channel.send({ embeds: [embed], components: rows });
      await interaction.reply({ ...ephemeral, content: "Staff application panel posted in <#" + channel.id + ">." }); return;
    }
    if (interaction.commandName === "ticket" && interaction.options.getSubcommand() === "panel") {
      if (!interaction.memberPermissions?.has(Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to post the ticket panel." }); return; }
      const channel = interaction.options.getChannel("channel", true), config = getSettings(interaction.guildId);
      config.ticketPanelChannelId = channel.id; await saveGuildSettings(); await ensurePanel(interaction.guild, "ticket", channel.id);
      await interaction.reply({ ...ephemeral, content: "Ticket panel configured in <#" + channel.id + ">." }); return;
    }

    if (interaction.commandName === "dm") {
      if (!interaction.guild) { await interaction.reply({ ...ephemeral, content: "Use this command inside " + serverName(interaction.guild) + "." }); return; }
      if (!hasModRole(interaction)) { await interaction.reply({ ...ephemeral, content: "You need the designated " + serverName(interaction.guild) + " staff role to use DM tools." }); return; }
      const sub = interaction.options.getSubcommand();
      const message = interaction.options.getString("message", true).trim();
      if (!message) throw new Error("Please provide a message.");
      let type, targetId = null, targetLabel;
      if (sub === "user") {
        const member = interaction.options.getUser("member", true);
        type = "user"; targetId = member.id; targetLabel = member.tag;
      } else if (sub === "role") {
        const role = interaction.options.getRole("role", true);
        type = "role"; targetId = role.id; targetLabel = "members with " + role.name;
      } else {
        type = "everyone"; targetLabel = "all non-bot members";
      }
      if (type !== "user" && !interaction.guild.members.me?.permissions.has(Permissions.ViewChannel)) {
        await interaction.reply({ ...ephemeral, content: "I need access to server members before I can send this broadcast." }); return;
      }
      const jobId = interaction.id;
      pendingDmJobs.set(jobId, { requesterId: interaction.user.id, guildId: interaction.guildId, type, targetId, message });
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("dm:confirm:" + jobId).setLabel("Confirm and send").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId("dm:cancel:" + jobId).setLabel("Cancel").setStyle(ButtonStyle.Secondary)
      );
      await interaction.reply({ ...ephemeral, content: "⚠️ **Confirm direct messages**\nTarget: **" + targetLabel + "**\nMessage preview:\n> " + message.replace(/\n/g, "\n> ") + "\n\nThis sends a separate DM to each matching member. Some members may have DMs disabled. Only send relevant server updates and respect members who do not want DMs.", components: [row] });
      return;
    }

    if (interaction.commandName === "hostedon") {
      if (!isBotOwner(interaction.user.id)) { await interaction.reply({ ...ephemeral, content: "This command is restricted to the bot owner." }); return; }
      await interaction.reply({ ...ephemeral, content: "🖥️ **" + serverName(interaction.guild) + " is hosted on FadeHost.**" });
      return;
    }

    if (interaction.commandName === "warns") {
      const requested = interaction.options.getUser("user");
      if (requested && requested.id !== interaction.user.id && !hasModRole(interaction)) {
        await interaction.reply({ ...ephemeral, content: "You can only view your own warnings. Staff can check another member by specifying them." }); return;
      }
      const target = requested || interaction.user;
      const records = (warningRecords[interaction.guildId + ":" + target.id] || []).slice(-10).reverse();
      const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("⚠️ Warnings for " + target.tag)
        .setDescription(records.length ? records.map((w, i) => "**#" + (records.length - i) + "** • <t:" + Math.floor(w.timestamp / 1000) + ":f>\nModerator: <@" + w.moderatorId + ">\nReason: " + w.reason).join("\n\n").slice(0, 4000) : "No warnings recorded for this member.")
        .setFooter({ text: "Showing up to the 10 most recent warnings" });
      await interaction.reply({ ...ephemeral, embeds: [embed] }); return;
    }

    if (interaction.commandName === "mod") {
      if (!hasModRole(interaction)) { await interaction.reply({ ...ephemeral, content: "You need the designated " + serverName(interaction.guild) + " staff role to use moderation commands." }); return; }
      const sub = interaction.options.getSubcommand();
      const reason = interaction.options.getString("reason") || "No reason provided.";
      if (sub === "ban" || sub === "kick" || sub === "timeout" || sub === "warn") {
        const user = interaction.options.getUser("user", true);
        const member = await interaction.guild.members.fetch(user.id).catch(() => null);
        if (!member) throw new Error("That user is not currently in this server.");
        if (member.id === interaction.user.id) throw new Error("You cannot moderate yourself.");
        if (member.id === interaction.guild.ownerId) throw new Error("You cannot moderate the server owner.");
        if (!member.moderatable && sub !== "warn") throw new Error("I cannot moderate that member. Check my role is above theirs.");
        if (sub === "ban") { await member.ban({ reason: reason + " | Moderator: " + interaction.user.tag }); await logStaffAction(interaction.guild, interaction.user, "Ban", user.tag + " (" + user.id + ")", reason); await interaction.reply({ ...ephemeral, content: "🔨 Banned **" + user.tag + "**. Reason: " + reason }); }
        else if (sub === "kick") { await member.kick(reason + " | Moderator: " + interaction.user.tag); await logStaffAction(interaction.guild, interaction.user, "Kick", user.tag + " (" + user.id + ")", reason); await interaction.reply({ ...ephemeral, content: "👢 Kicked **" + user.tag + "**. Reason: " + reason }); }
        else if (sub === "timeout") {
          const ms = parseModerationDuration(interaction.options.getString("duration", true));
          await member.timeout(ms, reason + " | Moderator: " + interaction.user.tag);
          await logStaffAction(interaction.guild, interaction.user, "Timeout", user.tag + " (" + user.id + ")", reason, "Duration: " + interaction.options.getString("duration", true));
          await interaction.reply({ ...ephemeral, content: "⏳ Timed out **" + user.tag + "** for " + interaction.options.getString("duration", true) + ". Reason: " + reason });
        } else {
          const key = interaction.guildId + ":" + user.id;
          if (!warningRecords[key]) warningRecords[key] = [];
          warningRecords[key].push({ moderatorId: interaction.user.id, reason, timestamp: Date.now() });
          await saveWarnings();
          await user.send("You have received a warning in **" + interaction.guild.name + "**. Reason: " + reason).catch(() => {});
          await logStaffAction(interaction.guild, interaction.user, "Warn", user.tag + " (" + user.id + ")", reason, "Warning count: " + warningRecords[key].length);
          await interaction.reply({ ...ephemeral, content: "⚠️ Warned **" + user.tag + "**. Reason: " + reason });
        }
        return;
      }
      if (sub === "unban") {
        const userId = interaction.options.getString("user_id", true);
        await interaction.guild.members.unban(userId, reason);
        const unbannedUser = await client.users.fetch(userId).catch(() => null);
        await logStaffAction(interaction.guild, interaction.user, "Unban", (unbannedUser?.tag || "User ID " + userId) + " (" + userId + ")", reason);
        await interaction.reply({ ...ephemeral, content: "Unbanned user ID " + userId + "." }); return;
      }
      if (sub === "purge") {
        if (!interaction.channel || !interaction.channel.bulkDelete) throw new Error("Use purge in a normal text channel.");
        const amount = interaction.options.getInteger("amount", true);
        const deleted = await interaction.channel.bulkDelete(amount, true);
        await logStaffAction(interaction.guild, interaction.user, "Purge", interaction.channel.name + " (" + interaction.channel.id + ")", "Bulk message deletion", "Requested: " + amount + " • Deleted: " + deleted.size);
        await interaction.reply({ ...ephemeral, content: "🧹 Deleted " + deleted.size + " recent messages. Messages older than 14 days cannot be bulk-deleted." }); return;
      }
    }

    if (interaction.commandName === "partner" && interaction.options.getSubcommand() === "panel") {
      if (!hasPermission(interaction, Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to post the partnership panel." }); return; }
      const channel = interaction.options.getChannel("channel", true);
      const config = getSettings(interaction.guildId); config.partnerPanelChannelId = channel.id; await saveGuildSettings();
      await ensurePanel(interaction.guild, "partner", channel.id);
      await interaction.reply({ ...ephemeral, content: "Partnership application panel posted in <#" + channel.id + ">." });
      return;
    }

    if (interaction.commandName === "partner" && interaction.options.getSubcommand() === "submit") {
      const serverConfig = getSettings(interaction.guildId);
      if (!serverConfig.reviewChannelId) throw new Error("Partnership submissions are not configured yet. Set the review channel in this server’s /settings panel or website dashboard.");
      const serverName = interaction.options.getString("server_name", true);
      const invite = interaction.options.getString("invite", true);
      const description = interaction.options.getString("description", true);
      const contact = interaction.options.getString("contact") || "Not provided";
      if (!isAllowedInvite(invite)) throw new Error("Please provide a valid HTTPS Discord invite (discord.gg or discord.com/invite).");
      const reviewChannel = await interaction.guild.channels.fetch(serverConfig.reviewChannelId).catch(() => null);
      if (!reviewChannel || !reviewChannel.isTextBased() || !reviewChannel.send) throw new Error("The configured partnership review channel is unavailable.");
      const submissionId = interaction.id;
      const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("🤝 Partnership Application")
        .addFields(
          { name: "Server", value: serverName },
          { name: "Invite", value: invite },
          { name: "Description", value: description },
          { name: "Contact / extra details", value: contact },
          { name: "Applicant", value: interaction.user.tag + " (" + interaction.user.id + ")" }
        ).setFooter({ text: "Application ID: " + submissionId }).setTimestamp();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("partner:approve:" + submissionId).setLabel("Approve").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId("partner:decline:" + submissionId).setLabel("Decline").setStyle(ButtonStyle.Danger)
      );
      const reviewMessage = await reviewChannel.send({ embeds: [embed], components: [row] });
      partnershipSubmissions[submissionId] = { userId: interaction.user.id, serverName, invite, description, contact, status: "pending", channelId: reviewChannel.id, messageId: reviewMessage.id };
      await savePartnerships();
      await interaction.reply({ ...ephemeral, content: "✅ Your partnership application has been submitted to the " + interaction.guild.name + " staff team for review." });
      return;
    }

    if (interaction.commandName === "partner") {
      if (!hasPermission(interaction, Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to post partnership announcements." }); return; }
      const channel = interaction.options.getChannel("channel", true);
      const name = interaction.options.getString("server_name", true);
      const invite = interaction.options.getString("invite", true);
      const description = interaction.options.getString("description", true);
      if (!isAllowedInvite(invite)) throw new Error("Please provide a valid HTTPS Discord invite (discord.gg or discord.com/invite).");
      const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("🤝 New Partnership: " + name)
        .setDescription(description + "\n\n**Join our partner:** " + invite)
        .addFields({ name: "🌐 Community", value: "[" + name.replace(/[\[\]]/g, "") + "](" + invite + ")" })
        .setFooter({ text: serverName(interaction.guild) + " • Partnerships" }).setTimestamp();
      await channel.send({ embeds: [embed] });
      await interaction.reply({ ...ephemeral, content: "Partnership announcement posted in <#" + channel.id + ">." });
      return;
    }

    if (interaction.commandName === "poll") {
      if (!hasPermission(interaction, Permissions.ManageMessages)) { await interaction.reply({ ...ephemeral, content: "You need Manage Messages to create polls." }); return; }
      const question = interaction.options.getString("question", true);
      const choices = interaction.options.getString("choices", true).split(",").map(s => s.trim()).filter(Boolean);
      if (choices.length < 2 || choices.length > 10) throw new Error("Enter between 2 and 10 comma-separated choices.");
      if (new Set(choices.map(c => c.toLowerCase())).size !== choices.length) throw new Error("Each poll choice must be different.");
      const channel = interaction.options.getChannel("channel") || interaction.channel;
      const emojis = ["1️⃣","2️⃣","3️⃣","4️⃣","5️⃣","6️⃣","7️⃣","8️⃣","9️⃣","🔟"];
      const description = choices.map((choice, i) => emojis[i] + " " + choice).join("\n");
      const message = await channel.send({ embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("📊 " + question).setDescription(description).setFooter({ text: serverName(interaction.guild) + " Poll • Vote using the reactions below" }).setTimestamp()] });
      for (let i = 0; i < choices.length; i++) await message.react(emojis[i]);
      await interaction.reply({ ...ephemeral, content: "Poll posted in <#" + channel.id + ">." });
      return;
    }

    if (interaction.commandName === "announce") {
      if (!hasPermission(interaction, Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to post announcements." }); return; }
      const channel = interaction.options.getChannel("channel", true);
      const title = interaction.options.getString("title", true);
      const message = interaction.options.getString("message", true);
      await channel.send({ embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("📢 " + title).setDescription(message).setFooter({ text: serverName(interaction.guild) + " • Official Announcement" }).setTimestamp()] });
      await interaction.reply({ ...ephemeral, content: "Announcement posted in <#" + channel.id + ">." });
      return;
    }

    if (interaction.commandName === "fun") {
      const sub = interaction.options.getSubcommand();
      if (sub === "coinflip") await interaction.reply("🪙 The coin landed on **" + (Math.random() < 0.5 ? "Heads" : "Tails") + "**!");
      else if (sub === "roll") {
        const sides = interaction.options.getInteger("sides") || 6;
        await interaction.reply("🎲 You rolled **" + (Math.floor(Math.random() * sides) + 1) + "** (1–" + sides + ").");
      } else if (sub === "eightball") {
        const answers = ["It is certain.","Without a doubt.","Most likely.","Yes!","The signs point to yes.","Ask again later.","Cannot predict that right now.","Probably not.","Don't count on it.","No."];
        await interaction.reply("🎱 **" + answers[Math.floor(Math.random() * answers.length)] + "**");
      } else if (sub === "rps") {
        const choice = interaction.options.getString("choice", true);
        const botChoice = ["rock", "paper", "scissors"][Math.floor(Math.random() * 3)];
        const win = (choice === "rock" && botChoice === "scissors") || (choice === "paper" && botChoice === "rock") || (choice === "scissors" && botChoice === "paper");
        await interaction.reply("✊ You chose **" + choice + "**. I chose **" + botChoice + "**. " + (choice === botChoice ? "It's a draw!" : win ? "You win!" : "I win!"));
      } else if (sub === "choose") {
        const a = interaction.options.getString("first", true), b = interaction.options.getString("second", true);
        await interaction.reply("🤔 I choose: **" + (Math.random() < 0.5 ? a : b) + "**");
      } else if (sub === "rate") {
        const thing = interaction.options.getString("thing", true);
        await interaction.reply("⭐ I rate **" + thing + "**: **" + Math.floor(Math.random() * 101) + "/100** (completely random!)");
      } else if (sub === "ship") {
        const a = interaction.options.getUser("user1", true), b = interaction.options.getUser("user2", true);
        await interaction.reply("💞 **" + a.username + " + " + b.username + "** compatibility: **" + Math.floor(Math.random() * 101) + "%**!");
      } else if (sub === "joke") {
        const jokes = ["Why did the creeper cross the road? To get to the other ssssside.", "Why was the computer cold? It left its Windows open.", "What do you call a Minecraft player who loves gardening? A grow-er!"];
        await interaction.reply("😂 " + jokes[Math.floor(Math.random() * jokes.length)]);
      }
      return;
    }

    if (interaction.commandName === "ownerrole") {
      if (!canUseOwnerRoleApplication(interaction.user.id)) { await interaction.reply({ ...ephemeral, content: "This role command is restricted to the bot owner and their authorised alt account." }); return; }
      if (!interaction.guild) { await interaction.reply({ ...ephemeral, content: "Use this command inside a server." }); return; }
      const sub = interaction.options.getSubcommand();
      const user = interaction.options.getUser("member", true);
      const role = interaction.options.getRole("role", true);
      if (role.managed || role.id === interaction.guild.id) { await interaction.reply({ ...ephemeral, content: "That role cannot be assigned manually." }); return; }
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) { await interaction.reply({ ...ephemeral, content: "That member is not in this server." }); return; }
      const botMember = interaction.guild.members.me;
      if (!botMember?.permissions.has(Permissions.ManageRoles) || !botMember.roles.highest.position || botMember.roles.highest.comparePositionTo(role) <= 0) { await interaction.reply({ ...ephemeral, content: "Rux needs Manage Roles, and its highest role must be above the selected role." }); return; }
      if (sub === "add") {
        await member.roles.add(role, "Owner-only /ownerrole command used by " + interaction.user.id);
        await interaction.reply({ ...ephemeral, content: "Added " + role + " to **" + user.tag + "**." });
      } else {
        await member.roles.remove(role, "Owner-only /ownerrole command used by " + interaction.user.id);
        await interaction.reply({ ...ephemeral, content: "Removed " + role + " from **" + user.tag + "**." });
      }
      return;
    }

    if (interaction.commandName === "serverinvites") {
      if (!canUseOwnerRoleApplication(interaction.user.id)) { await interaction.reply({ ...ephemeral, content: "Only the bot owner and their authorised alt account can retrieve server invite links." }); return; }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const results = [];
      for (const guild of client.guilds.cache.values()) {
        try {
          const me = guild.members.me || await guild.members.fetchMe();
          const channel = guild.channels.cache.find(ch =>
            (ch.type === ChannelType.GuildText || ch.type === ChannelType.GuildAnnouncement) &&
            ch.permissionsFor(me)?.has(Permissions.CreateInstantInvite)
          );
          if (!channel) { results.push("**" + guild.name + "** — Rux has no channel where it can create invites."); continue; }
          const invite = await channel.createInvite({ maxAge: 0, maxUses: 0, unique: false, reason: "Owner requested the server invite list." });
          results.push("**" + guild.name + "** — https://discord.gg/" + invite.code);
        } catch (error) {
          results.push("**" + guild.name + "** — Could not create an invite: " + String(error.message || "permission error").slice(0, 140));
        }
      }
      const chunks = []; let current = "";
      for (const line of results.length ? results : ["Rux is not currently in any servers."]) {
        const next = (current ? current + "\n" : "") + line;
        if (next.length > 1850) { chunks.push(current); current = line; } else current = next;
      }
      if (current) chunks.push(current);
      await interaction.editReply({ content: "**Rux server invite links**\n" + chunks[0] });
      for (let i = 1; i < chunks.length; i++) await interaction.followUp({ content: chunks[i], flags: MessageFlags.Ephemeral });
      return;
    }

    if (interaction.commandName === "serverinfo") {
      if (!interaction.guild) throw new Error("Use this command inside a server.");
      const guild = interaction.guild;
      const owner = await guild.fetchOwner();
      const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("ℹ️ " + guild.name);
      const guildIcon = guild.iconURL({ size: 256 });
      if (guildIcon) embed.setThumbnail(guildIcon);
      embed.addFields(
          { name: "Owner", value: owner.user.tag, inline: true },
          { name: "Members", value: String(guild.memberCount), inline: true },
          { name: "Created", value: "<t:" + Math.floor(guild.createdTimestamp / 1000) + ":D>", inline: true },
          { name: "Server ID", value: guild.id }
        ).setFooter({ text: serverName(interaction.guild) + " • Bot" });
      await interaction.reply({ embeds: [embed], ...ephemeral }); return;
    }

    if (interaction.commandName === "userinfo") {
      const user = interaction.options.getUser("user") || interaction.user;
      const member = interaction.guild ? await interaction.guild.members.fetch(user.id).catch(() => null) : null;
      const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("👤 " + user.tag)
        .setThumbnail(user.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: "User ID", value: user.id },
          { name: "Account created", value: "<t:" + Math.floor(user.createdTimestamp / 1000) + ":F>" },
          { name: "Joined server", value: member ? "<t:" + Math.floor(member.joinedTimestamp / 1000) + ":F>" : "Not in this server" }
        ).setFooter({ text: serverName(interaction.guild) + " • Bot" });
      await interaction.reply({ embeds: [embed], ...ephemeral }); return;
    }

    if (interaction.commandName === "botprofile") {
      if (!OWNER_ID || interaction.user.id !== OWNER_ID) {
        await interaction.reply({ ...ephemeral, content: "Only the bot owner can change the bot profile." }); return;
      }
      const sub = interaction.options.getSubcommand();
      if (sub === "view") {
        const embed = new EmbedBuilder().setColor(0xff8c00).setTitle(serverName(interaction.guild) + " • Bot profile")
          .setDescription(botProfile.description || "No description set.")
          .addFields(
            { name: "Status", value: botProfile.status || "online", inline: true },
            { name: "Activity", value: (botProfile.activityType || "Playing") + " " + (botProfile.activity || "nothing"), inline: true }
          );
        await interaction.reply({ embeds: [embed], ...ephemeral }); return;
      }
      botProfile = {
        status: interaction.options.getString("status", true),
        activityType: interaction.options.getString("activity_type", true),
        activity: interaction.options.getString("activity", true),
        description: interaction.options.getString("description", true)
      };
      await saveBotProfile();
      applyBotPresence();
      await interaction.reply({ ...ephemeral, content: "The bot status and activity have been updated. Use /botprofile view to check them." }); return;
    }

    if (interaction.commandName === "help") {
      const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("🧡 " + serverName(interaction.guild) + " Bot Commands")
        .setDescription(
          "**Settings & tickets**\n/settings — Interactive bot settings panel\n/ticket panel — Post support ticket panel\n\n**Embeds & announcements**\n/embed — Create a custom embed (staff role required)\n/postembed — JSON embeds and Components V2\n/announce — Publish an announcement\n/partner announce — Publish a partnership\n\n" +
          "**Community & XP**\n/importxp — Import the Arcane leaderboard (one-time, Manage Server)\n/rank — View XP and level\n/leaderboard — Top 10 XP members\n/giveaway create — Start a button-entry giveaway\n/giveaway end — End a giveaway\n/giveaway reroll — Pick another winner\n/poll — Create a reaction poll\n/welcome • /goodbye • /autorole • /reactionrole\n/suggest • /suggestions • /starboard • /eventlogs\n/invites • /levelreward • /remind\n/antiraid • /customcmd • /autoresponder\n/tempvoice • /serverstats • /modmail • /afk • /sticky\n\n" +
          "**Fun & info**\n/fun coinflip • /fun roll • /fun eightball • /fun rps • /fun choose • /fun rate • /fun ship • /fun joke\n/serverinfo • /userinfo\n\nModeration and /embed require the designated staff role. Other management commands may require Manage Server or Manage Messages."
        ).setFooter({ text: serverName(interaction.guild) + " • Community Bot" });
      await interaction.reply({ embeds: [embed], ...ephemeral }); return;
    }
  } catch (error) {
    console.error("Command failed (" + interaction.commandName + "):", error);
    const message = "Couldn't complete that command: " + (error.message || "Unknown error.");
    if (interaction.deferred || interaction.replied) await interaction.editReply(message).catch(() => {});
    else await interaction.reply({ content: message, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

const spamBuckets = new Map();
const xpCooldowns = new Map();
client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot || !message.member) return;
  const config = getSettings(message.guild.id);
  const isStaff = message.member.permissions.has(Permissions.ManageMessages) || message.member.permissions.has(Permissions.ManageGuild);
  const content = message.content || "";

  // AutoMod runs first so removed/filtered messages do not earn XP.
  if (config.autoModEnabled && !isStaff) {
    const normalized = " " + content.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
    const blockedWords = [...DEFAULT_BAD_WORDS, ...(config.customBadWords || [])];
    const hasBadWord = config.filterBadWords && blockedWords.some(word => normalized.includes(" " + word.toLowerCase().trim() + " "));
    const invitePattern = /(?:https?:\/\/)?(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)[\w-]+/i;
    const linkPattern = /https?:\/\/|www\./i;
    const mentionCount = (content.match(/<@!?\d+>|<@&\d+>|@everyone|@here/gi) || []).length;
    let reason = "";
    if (hasBadWord) reason = "inappropriate language";
    else if (config.filterInvites && invitePattern.test(content)) reason = "Discord invite links";
    else if (config.filterLinks && linkPattern.test(content)) reason = "links";
    else if (config.filterMentions && (mentionCount >= 5 || /@everyone|@here/i.test(content))) reason = "excessive mentions";
    if (reason) {
      await message.delete().catch(() => {});
      await message.channel.send({ content: "⚠️ " + message.author + ", your message was removed by AutoMod (" + reason + ")." }).then(m => setTimeout(() => m.delete().catch(() => {}), 6000)).catch(() => {});
      return;
    }
    if (config.filterSpam) {
      const now = Date.now(); const key = message.guild.id + ":" + message.author.id;
      const bucket = (spamBuckets.get(key) || []).filter(t => now - t < 7000); bucket.push(now); spamBuckets.set(key, bucket);
      if (bucket.length >= AUTOMOD_SPAM_LIMIT) {
        const messages = await message.channel.messages.fetch({ limit: 10 }).catch(() => null);
        if (messages) { const own = messages.filter(m => m.author.id === message.author.id); if (own.size >= AUTOMOD_SPAM_LIMIT) await message.channel.bulkDelete(own, true).catch(() => {}); }
        await message.member.timeout(5 * 60 * 1000, "AutoMod: message spam").catch(() => {});
        await message.channel.send({ content: "🚨 " + message.author + " was timed out for 5 minutes for spamming.", allowedMentions: { users: [message.author.id] } }).catch(() => {});
        spamBuckets.delete(key);
        return;
      }
    }
  }

  // Award XP after moderation checks. One reward per member every 60 seconds.
  const cooldownKey = message.guild.id + ":" + message.author.id;
  const now = Date.now();
  const lastAward = xpCooldowns.get(cooldownKey) || 0;
  if (now - lastAward < XP_COOLDOWN_MS) return;
  xpCooldowns.set(cooldownKey, now);
  const record = getXpRecord(message.guild.id, message.author.id);
  const gained = Math.floor(Math.random() * (XP_MAX_PER_MESSAGE - XP_MIN_PER_MESSAGE + 1)) + XP_MIN_PER_MESSAGE;
  record.xp += gained;
  record.progressXp = (record.progressXp || 0) + gained;
  record.messageCount = (record.messageCount || 0) + 1;
  record.lastMessageAt = now;
  let levelsGained = 0;
  while (record.progressXp >= xpNeededForNextLevel(record.level)) {
    record.progressXp -= xpNeededForNextLevel(record.level);
    record.level++;
    levelsGained++;
  }
  await saveXpRecords().catch(error => console.error("Could not save XP records:", error));
  if (levelsGained) await client.applyLevelRewards?.(message.guild, message.author.id, record.level);
  if (levelsGained && config.levelUpAnnouncements !== false) {
    const destination = config.levelUpChannelId
      ? await message.guild.channels.fetch(config.levelUpChannelId).catch(() => null)
      : message.channel;
    if (destination?.isTextBased() && typeof destination.send === "function") {
      const userId = message.author.id;
      const needed = xpNeededForNextLevel(record.level);
      const progress = Math.min(record.progressXp || 0, needed);
      const filled = Math.round((progress / needed) * 12);
      const progressBar = "🟧".repeat(filled) + "⬛".repeat(12 - filled);
      const avatar = message.author.displayAvatarURL({ extension: "png", size: 512 });
      const levelEmbed = new EmbedBuilder()
        .setColor(0xff8c00)
        .setAuthor({ name: message.author.tag, iconURL: avatar })
        .setTitle("🏆 Level Up!")
        .setDescription("Congratulations <@" + userId + "> — you have reached **Level " + record.level.toLocaleString("en-GB") + "**!")
        .setThumbnail(avatar)
        .addFields(
          { name: "Total XP", value: Number(record.xp).toLocaleString("en-GB"), inline: true },
          { name: "Messages", value: Number(record.messageCount || 0).toLocaleString("en-GB"), inline: true },
          { name: "Progress to next level", value: progressBar + "\n" + progress.toLocaleString("en-GB") + " / " + needed.toLocaleString("en-GB") + " XP", inline: false }
        )
        .setFooter({ text: serverName(message.guild) + " • Keep chatting to climb the ranks!" })
        .setTimestamp();
      await destination.send({
        content: "<@" + userId + ">",
        embeds: [levelEmbed],
        allowedMentions: { parse: [], users: [userId] }
      }).catch(error => console.error("[Leveling] Could not send level-up announcement:", error));
    } else {
      console.warn("[Leveling] Level-up channel is missing or is not a text channel for guild " + message.guild.id);
    }
  }
});
client.on("guildMemberRemove", async member => {
  const leaving = Object.values(ticketRecords).filter(t => t.guildId === member.guild.id && t.userId === member.id && !t.closed);
  for (const record of leaving) {
    const channel = await member.guild.channels.fetch(record.channelId).catch(() => null);
    if (channel?.isTextBased()) record.transcript = await collectTicketTranscript(channel).catch(error => { console.error("Could not archive departing member ticket:", error); return []; });
    record.closed = true; record.closedAt = Date.now(); record.closeReason = "Ticket owner left the server";
    if (channel) await channel.delete("Ticket automatically closed because the ticket owner left the server").catch(() => {});
  }
  if (leaving.length) await saveGuildSettings().catch(error => console.error("Could not save auto-closed tickets:", error));
});

client.on("error", error => console.error("Discord client error:", error));

(async () => {
  try {
    await loadGiveaways();
    await loadDmInbox();
    await registerCommands();
    await client.login(DISCORD_TOKEN);
    client.dashboardGetSettings = getSettings;
client.dashboardDmConversations = () => dmInbox.conversations;
client.dashboardAwardXp = awardXpForActivity;
client.dashboardRecordDmMessage = recordDmMessage;
client.dashboardLogStaffAction = logStaffAction;
client.dashboardAddWarning = async (guildId, userId, moderatorId, reason) => { const key = guildId + ":" + userId; if (!warningRecords[key]) warningRecords[key] = []; warningRecords[key].push({ moderatorId, reason, timestamp: Date.now() }); await saveWarnings(); return warningRecords[key].length; };
client.dashboardSaveSettings = saveGuildSettings;
client.dashboardEnsurePanel = ensurePanel;
client.dashboardTickets = () => ticketRecords;
client.dashboardPartnerships = () => partnershipSubmissions;
client.dashboardSavePartnerships = savePartnerships;
client.dashboardGiveaways = () => giveaways;
client.dashboardSaveGiveaways = saveGiveaways;
client.dashboardScheduleGiveaway = scheduleGiveaway;
client.dashboardGiveawayEmbed = giveawayEmbed;
client.dashboardGiveawayButtons = giveawayButtons;
client.dashboardFinishGiveaway = finishGiveaway;
client.dashboardCreateGiveaway = data => { const id = "pending-" + Date.now() + "-" + Math.random().toString(36).slice(2,8); const g = { ...data, messageId: id, entries: [], ended: false, winners: [] }; giveaways[id] = g; return g; };
startDashboard(client, validatePayload);
  } catch (error) {
    console.error("Bot startup failed:", error);
    process.exit(1);
  }
})();
