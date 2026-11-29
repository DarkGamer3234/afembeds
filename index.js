require("dotenv").config();

const fs = require("node:fs/promises");
const path = require("node:path");
const {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder,
  PermissionFlagsBits: Permissions, MessageFlags, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType
} = require("discord.js");

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN) throw new Error("Missing DISCORD_TOKEN environment variable.");
if (!CLIENT_ID) throw new Error("Missing CLIENT_ID environment variable.");

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const DATA_FILE = path.join(__dirname, "giveaways.json");
const activeTimers = new Map();
let giveaways = {};

const commands = [
  new SlashCommandBuilder()
    .setName("postembed").setDescription("Post an embed or Components V2 message from a JSON file.")
    .setDefaultMemberPermissions(Permissions.ManageMessages)
    .addChannelOption(o => o.setName("channel").setDescription("Where to post").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
    .addAttachmentOption(o => o.setName("json").setDescription("JSON message or embed file").setRequired(true)),

  new SlashCommandBuilder().setName("giveaway").setDescription("Create and manage giveaways.")
    .setDefaultMemberPermissions(Permissions.ManageGuild)
    .addSubcommand(s => s.setName("create").setDescription("Start a giveaway.")
      .addStringOption(o => o.setName("prize").setDescription("What can people win?").setMaxLength(200).setRequired(true))
      .addStringOption(o => o.setName("duration").setDescription("Examples: 10m, 2h, 1d (maximum 30d)").setRequired(true))
      .addIntegerOption(o => o.setName("winners").setDescription("Number of winners").setMinValue(1).setMaxValue(20).setRequired(true))
      .addChannelOption(o => o.setName("channel").setDescription("Giveaway channel").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)))
    .addSubcommand(s => s.setName("end").setDescription("End a giveaway early.")
      .addStringOption(o => o.setName("message_id").setDescription("Giveaway message ID").setRequired(true)))
    .addSubcommand(s => s.setName("reroll").setDescription("Pick a new winner from an ended giveaway.")
      .addStringOption(o => o.setName("message_id").setDescription("Giveaway message ID").setRequired(true))),

  new SlashCommandBuilder().setName("partner").setDescription("Post an Altarfall partnership announcement.")
    .setDefaultMemberPermissions(Permissions.ManageGuild)
    .addSubcommand(s => s.setName("announce").setDescription("Announce a new partner server.")
      .addChannelOption(o => o.setName("channel").setDescription("Where to post the partnership").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
      .addStringOption(o => o.setName("server_name").setDescription("Partner server name").setMaxLength(100).setRequired(true))
      .addStringOption(o => o.setName("invite").setDescription("Discord invite link").setMaxLength(200).setRequired(true))
      .addStringOption(o => o.setName("description").setDescription("Short description of the partner server").setMaxLength(1000).setRequired(true))),

  new SlashCommandBuilder().setName("poll").setDescription("Create a reaction poll.")
    .setDefaultMemberPermissions(Permissions.ManageMessages)
    .addStringOption(o => o.setName("question").setDescription("What are you asking?").setMaxLength(250).setRequired(true))
    .addStringOption(o => o.setName("choices").setDescription("Separate 2–10 choices with commas").setMaxLength(900).setRequired(true))
    .addChannelOption(o => o.setName("channel").setDescription("Where to post (defaults to this channel)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  new SlashCommandBuilder().setName("announce").setDescription("Post a clean Altarfall announcement.")
    .setDefaultMemberPermissions(Permissions.ManageGuild)
    .addChannelOption(o => o.setName("channel").setDescription("Where to post").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
    .addStringOption(o => o.setName("title").setDescription("Announcement title").setMaxLength(256).setRequired(true))
    .addStringOption(o => o.setName("message").setDescription("Announcement text").setMaxLength(4000).setRequired(true)),

  new SlashCommandBuilder().setName("fun").setDescription("Small fun commands.")
    .addSubcommand(s => s.setName("coinflip").setDescription("Flip a coin."))
    .addSubcommand(s => s.setName("roll").setDescription("Roll a number.")
      .addIntegerOption(o => o.setName("sides").setDescription("Number of sides (2–1000)").setMinValue(2).setMaxValue(1000)))
    .addSubcommand(s => s.setName("eightball").setDescription("Ask the magic 8-ball a question.")
      .addStringOption(o => o.setName("question").setDescription("Your question").setMaxLength(300).setRequired(true))),

  new SlashCommandBuilder().setName("serverinfo").setDescription("Show information about this server."),
  new SlashCommandBuilder().setName("userinfo").setDescription("Show information about a server member.")
    .addUserOption(o => o.setName("user").setDescription("Member to look up")),
  new SlashCommandBuilder().setName("help").setDescription("Show all Altarfall bot commands.")
];

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);
  const route = GUILD_ID ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID) : Routes.applicationCommands(CLIENT_ID);
  await rest.put(route, { body: commands.map(c => c.toJSON()) });
  console.log("Registered " + commands.length + " slash commands.");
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
      "\n\n🏆 **Winners:** " + g.winnerCount + "\n👥 **Entries:** " + g.entries.length +
      "\n⏰ **" + (g.ended ? "Ended" : "Ends") + ":** <t:" + Math.floor((g.ended ? g.endedAt : g.endsAt) / 1000) + ":R>" +
      (g.winners && g.winners.length ? "\n\n🎊 **Winner(s):** " + g.winners.map(id => "<@" + id + ">").join(", ") : ""))
    .setFooter({ text: "Altarfall Giveaways • Message ID: " + g.messageId });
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
  const pool = [...new Set(g.entries)];
  const winners = [];
  while (pool.length && winners.length < g.winnerCount) winners.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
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

client.once("clientReady", async () => {
  console.log("Logged in as " + client.user.tag);
  for (const g of Object.values(giveaways)) if (!g.ended) scheduleGiveaway(g);
});

client.on("interactionCreate", async interaction => {
  if (interaction.isButton() && interaction.customId.startsWith("giveaway:")) {
    const [prefix, action, messageId] = interaction.customId.split(":");
    const g = giveaways[messageId];
    if (!g || g.ended) {
      await interaction.reply({ content: "This giveaway has ended or is unavailable.", flags: MessageFlags.Ephemeral }); return;
    }
    const entered = g.entries.includes(interaction.user.id);
    if (action === "join") {
      if (entered) { await interaction.reply({ content: "You're already entered!", flags: MessageFlags.Ephemeral }); return; }
      g.entries.push(interaction.user.id);
    } else if (action === "leave") {
      if (!entered) { await interaction.reply({ content: "You haven't entered this giveaway.", flags: MessageFlags.Ephemeral }); return; }
      g.entries = g.entries.filter(id => id !== interaction.user.id);
    } else return;
    await saveGiveaways();
    await interaction.update({ embeds: [giveawayEmbed(g)], components: [giveawayButtons(messageId, false)] });
    return;
  }

  if (!interaction.isChatInputCommand()) return;
  const ephemeral = { flags: MessageFlags.Ephemeral };
  try {
    if (interaction.commandName === "postembed") {
      if (!hasPermission(interaction, Permissions.ManageMessages)) { await interaction.reply({ ...ephemeral, content: "You need Manage Messages to use this command." }); return; }
      await interaction.deferReply(ephemeral);
      const channel = interaction.options.getChannel("channel");
      const attachment = interaction.options.getAttachment("json");
      if (!channel || !channel.isTextBased() || typeof channel.send !== "function") throw new Error("Choose a text channel the bot can post in.");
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

    if (interaction.commandName === "giveaway") {
      if (!hasPermission(interaction, Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to manage giveaways." }); return; }
      const sub = interaction.options.getSubcommand();
      if (sub === "create") {
        const prize = interaction.options.getString("prize", true);
        const duration = parseDuration(interaction.options.getString("duration", true));
        const winnerCount = interaction.options.getInteger("winners", true);
        const channel = interaction.options.getChannel("channel", true);
        const endsAt = Date.now() + duration;
        const draft = { prize, winnerCount, channelId: channel.id, guildId: interaction.guildId, hostId: interaction.user.id, endsAt, entries: [], ended: false, winners: [] };
        const message = await channel.send({ embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("🎉 " + prize).setDescription("**Press the button below to enter!**\n\n🏆 **Winners:** " + winnerCount + "\n👥 **Entries:** 0\n⏰ **Ends:** <t:" + Math.floor(endsAt / 1000) + ":R>").setFooter({ text: "Altarfall Giveaways" })], components: [giveawayButtons("pending", false)] });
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
        .setFooter({ text: "Altarfall • Partnerships" }).setTimestamp();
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
      const message = await channel.send({ embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("📊 " + question).setDescription(description).setFooter({ text: "Altarfall Poll • Vote using the reactions below" }).setTimestamp()] });
      for (let i = 0; i < choices.length; i++) await message.react(emojis[i]);
      await interaction.reply({ ...ephemeral, content: "Poll posted in <#" + channel.id + ">." });
      return;
    }

    if (interaction.commandName === "announce") {
      if (!hasPermission(interaction, Permissions.ManageGuild)) { await interaction.reply({ ...ephemeral, content: "You need Manage Server to post announcements." }); return; }
      const channel = interaction.options.getChannel("channel", true);
      const title = interaction.options.getString("title", true);
      const message = interaction.options.getString("message", true);
      await channel.send({ embeds: [new EmbedBuilder().setColor(0xff8c00).setTitle("📢 " + title).setDescription(message).setFooter({ text: "Altarfall • Official Announcement" }).setTimestamp()] });
      await interaction.reply({ ...ephemeral, content: "Announcement posted in <#" + channel.id + ">." });
      return;
    }

    if (interaction.commandName === "fun") {
      const sub = interaction.options.getSubcommand();
      if (sub === "coinflip") await interaction.reply("🪙 The coin landed on **" + (Math.random() < 0.5 ? "Heads" : "Tails") + "**!");
      else if (sub === "roll") {
        const sides = interaction.options.getInteger("sides") || 6;
        await interaction.reply("🎲 You rolled **" + (Math.floor(Math.random() * sides) + 1) + "** (1–" + sides + ").");
      } else {
        const answers = ["It is certain.","Without a doubt.","Most likely.","Yes!","The signs point to yes.","Ask again later.","Cannot predict that right now.","Probably not.","Don't count on it.","No."];
        await interaction.reply("🎱 **" + answers[Math.floor(Math.random() * answers.length)] + "**");
      }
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
        ).setFooter({ text: "Altarfall Bot" });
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
        ).setFooter({ text: "Altarfall Bot" });
      await interaction.reply({ embeds: [embed], ...ephemeral }); return;
    }

    if (interaction.commandName === "help") {
      const embed = new EmbedBuilder().setColor(0xff8c00).setTitle("🧡 Altarfall Bot Commands")
        .setDescription(
          "**Embeds & announcements**\n/postembed — JSON embeds and Components V2\n/announce — Publish an announcement\n/partner announce — Publish a partnership\n\n" +
          "**Community**\n/giveaway create — Start a button-entry giveaway\n/giveaway end — End a giveaway\n/giveaway reroll — Pick another winner\n/poll — Create a reaction poll\n\n" +
          "**Fun & info**\n/fun coinflip • /fun roll • /fun eightball\n/serverinfo • /userinfo\n\nManagement commands require Manage Server or Manage Messages."
        ).setFooter({ text: "Altarfall • Powered by Altarfall Embeds" });
      await interaction.reply({ embeds: [embed], ...ephemeral }); return;
    }
  } catch (error) {
    console.error("Command failed (" + interaction.commandName + "):", error);
    const message = "Couldn't complete that command: " + (error.message || "Unknown error.");
    if (interaction.deferred || interaction.replied) await interaction.editReply(message).catch(() => {});
    else await interaction.reply({ content: message, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

client.on("error", error => console.error("Discord client error:", error));

(async () => {
  try {
    await loadGiveaways();
    await registerCommands();
    await client.login(DISCORD_TOKEN);
  } catch (error) {
    console.error("Bot startup failed:", error);
    process.exit(1);
  }
})();
