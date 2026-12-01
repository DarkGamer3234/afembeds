const fs = require("node:fs/promises");
const path = require("node:path");
const {
  SlashCommandBuilder, EmbedBuilder, ChannelType, PermissionFlagsBits, MessageFlags
} = require("discord.js");

const FILE = path.join(__dirname, "extras-data.json");
let data = { guilds: {} };
async function load() {
  try { data = JSON.parse(await fs.readFile(FILE, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") console.error("Extras data load failed:", e); }
  data.guilds ||= {};
}
async function save() {
  const tmp = FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, FILE);
}
function cfg(guildId) {
  return data.guilds[guildId] ||= { reportChannelId: "", birthdayChannelId: "", birthdays: {}, birthdaySent: "" };
}
const commands = [
  new SlashCommandBuilder().setName("report").setDescription("Privately report a member to the server staff.")
    .addUserOption(o => o.setName("member").setDescription("Member you are reporting").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Explain what happened").setMinLength(5).setMaxLength(1000).setRequired(true)),
  new SlashCommandBuilder().setName("reportchannel").setDescription("Configure where member reports are sent.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName("set").setDescription("Set the private staff report channel.")
      .addChannelOption(o => o.setName("channel").setDescription("Staff-only text channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Disable member reports.")),
  new SlashCommandBuilder().setName("birthday").setDescription("Set or view your server birthday.")
    .addSubcommand(s => s.setName("set").setDescription("Save your birthday (day and month only).")
      .addIntegerOption(o => o.setName("day").setDescription("Day of the month").setMinValue(1).setMaxValue(31).setRequired(true))
      .addIntegerOption(o => o.setName("month").setDescription("Month").setMinValue(1).setMaxValue(12).setRequired(true)))
    .addSubcommand(s => s.setName("remove").setDescription("Remove your saved birthday."))
    .addSubcommand(s => s.setName("list").setDescription("View birthdays saved in this server.")),
  new SlashCommandBuilder().setName("birthdaychannel").setDescription("Configure birthday announcements.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName("set").setDescription("Choose where birthday announcements are posted.")
      .addChannelOption(o => o.setName("channel").setDescription("Announcement channel").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Disable birthday announcements.")),
  new SlashCommandBuilder().setName("roleinfo").setDescription("View details about a server role.")
    .addRoleOption(o => o.setName("role").setDescription("Role to inspect").setRequired(true))
];

function validDate(day, month) {
  const date = new Date(Date.UTC(2024, month - 1, day));
  return date.getUTCDate() === day && date.getUTCMonth() === month - 1;
}
async function checkBirthdays(client) {
  const now = new Date();
  if (now.getUTCHours() !== 9 || now.getUTCMinutes() !== 0) return;
  const today = now.toISOString().slice(0, 10);
  for (const [guildId, c] of Object.entries(data.guilds)) {
    if (!c.birthdayChannelId || c.birthdaySent === today) continue;
    const birthdays = Object.entries(c.birthdays || {}).filter(([, b]) => b.day === now.getUTCDate() && b.month === now.getUTCMonth() + 1);
    if (!birthdays.length) { c.birthdaySent = today; continue; }
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    const channel = guild && await guild.channels.fetch(c.birthdayChannelId).catch(() => null);
    if (channel?.isTextBased()) {
      const mentions = birthdays.map(([userId]) => "<@" + userId + ">").join(", ");
      await channel.send({ content: "🎂 Happy birthday " + mentions + "! Have a brilliant day!", allowedMentions: { users: birthdays.map(([id]) => id) } }).catch(() => {});
    }
    c.birthdaySent = today;
  }
  await save();
}

function installExtraFeatures(client, baseCommands) {
  baseCommands.push(...commands);
  client.once("clientReady", async () => {
    await load();
    setInterval(() => checkBirthdays(client).catch(console.error), 60_000);
  });
  client.on("interactionCreate", async interaction => {
    if (!interaction.isChatInputCommand() || !["report","reportchannel","birthday","birthdaychannel","roleinfo"].includes(interaction.commandName)) return;
    try {
      const name = interaction.commandName;
      const c = cfg(interaction.guildId);
      if (name === "report") {
        const target = interaction.options.getUser("member", true);
        const reason = interaction.options.getString("reason", true);
        if (target.bot || target.id === interaction.user.id) return interaction.reply({ content: "Please report another human member, not yourself or a bot.", flags: MessageFlags.Ephemeral });
        if (!c.reportChannelId) return interaction.reply({ content: "Reports are not configured yet. Please contact a server administrator.", flags: MessageFlags.Ephemeral });
        const channel = await interaction.guild.channels.fetch(c.reportChannelId).catch(() => null);
        if (!channel?.isTextBased()) return interaction.reply({ content: "The report channel is unavailable. Please contact staff.", flags: MessageFlags.Ephemeral });
        const embed = new EmbedBuilder().setColor(0xff9417).setTitle("🚩 Member report")
          .addFields(
            { name: "Reported member", value: target.tag + " (" + target.id + ")" },
            { name: "Reported by", value: interaction.user.tag + " (" + interaction.user.id + ")" },
            { name: "Channel", value: interaction.channel ? interaction.channel.toString() : "Unknown" },
            { name: "Reason", value: reason }
          ).setTimestamp();
        await channel.send({ embeds: [embed] });
        return interaction.reply({ content: "Your report has been sent privately to the staff team. Thank you.", flags: MessageFlags.Ephemeral });
      }
      if (name === "reportchannel") {
        if (interaction.options.getSubcommand() === "disable") {
          c.reportChannelId = ""; await save();
          return interaction.reply({ content: "Member reports have been disabled.", flags: MessageFlags.Ephemeral });
        }
        c.reportChannelId = interaction.options.getChannel("channel", true).id; await save();
        return interaction.reply({ content: "Reports will now be sent to <#" + c.reportChannelId + ">.", flags: MessageFlags.Ephemeral });
      }
      if (name === "birthday") {
        const sub = interaction.options.getSubcommand();
        c.birthdays ||= {};
        if (sub === "remove") {
          delete c.birthdays[interaction.user.id]; await save();
          return interaction.reply({ content: "Your saved birthday has been removed.", flags: MessageFlags.Ephemeral });
        }
        if (sub === "set") {
          const day = interaction.options.getInteger("day", true), month = interaction.options.getInteger("month", true);
          if (!validDate(day, month)) return interaction.reply({ content: "That date doesn't exist. Please choose a valid day and month.", flags: MessageFlags.Ephemeral });
          c.birthdays[interaction.user.id] = { day, month }; await save();
          return interaction.reply({ content: "🎂 Your birthday is saved as **" + String(day).padStart(2,"0") + "/" + String(month).padStart(2,"0") + "**. Only the day and month are stored.", flags: MessageFlags.Ephemeral });
        }
        const rows = Object.entries(c.birthdays).sort((a,b)=>a[1].month-b[1].month || a[1].day-b[1].day).slice(0,25);
        const lines = await Promise.all(rows.map(async ([id,b]) => {
          const user = await client.users.fetch(id).catch(() => null);
          return "🎂 " + (user ? user.username : "Unknown member") + " — " + String(b.day).padStart(2,"0") + "/" + String(b.month).padStart(2,"0");
        }));
        return interaction.reply({ content: lines.length ? "**Server birthdays**\n" + lines.join("\n") : "No birthdays have been added yet.", flags: MessageFlags.Ephemeral });
      }
      if (name === "birthdaychannel") {
        if (interaction.options.getSubcommand() === "disable") {
          c.birthdayChannelId = ""; await save();
          return interaction.reply({ content: "Birthday announcements have been disabled.", flags: MessageFlags.Ephemeral });
        }
        c.birthdayChannelId = interaction.options.getChannel("channel", true).id; await save();
        return interaction.reply({ content: "Birthday announcements will be posted in <#" + c.birthdayChannelId + "> at **09:00 UTC**.", flags: MessageFlags.Ephemeral });
      }
      if (name === "roleinfo") {
        const role = interaction.options.getRole("role", true);
        const embed = new EmbedBuilder().setColor(role.color || 0xff9417).setTitle("Role information: " + role.name)
          .addFields(
            { name: "Role ID", value: role.id, inline: true },
            { name: "Members", value: String(role.members.size), inline: true },
            { name: "Position", value: String(role.position), inline: true },
            { name: "Mentionable", value: role.mentionable ? "Yes" : "No", inline: true },
            { name: "Displayed separately", value: role.hoist ? "Yes" : "No", inline: true },
            { name: "Managed by integration", value: role.managed ? "Yes" : "No", inline: true }
          ).setTimestamp();
        return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      }
    } catch (error) {
      console.error("Extra command failed:", error);
      const msg = "Couldn't complete that command: " + (error.message || "Unknown error.");
      if (interaction.deferred || interaction.replied) await interaction.followUp({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => {});
      else await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  });
}
module.exports = { installExtraFeatures };
