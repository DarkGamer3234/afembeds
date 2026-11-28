require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
} = require("discord.js");

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;

if (!DISCORD_TOKEN) {
  console.error("Missing DISCORD_TOKEN environment variable.");
  process.exit(1);
}
if (!CLIENT_ID) {
  console.error("Missing CLIENT_ID environment variable (your Discord Application ID).");
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const command = new SlashCommandBuilder()
  .setName("postembed")
  .setDescription("Post an embed using an attached JSON file.")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .addChannelOption(option =>
    option
      .setName("channel")
      .setDescription("Where the embed should be posted")
      .setRequired(true)
  )
  .addAttachmentOption(option =>
    option
      .setName("json")
      .setDescription("A .json file containing an embed or message payload")
      .setRequired(true)
  );

async function registerCommand() {
  const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);
  const route = GUILD_ID
    ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
    : Routes.applicationCommands(CLIENT_ID);

  await rest.put(route, { body: [command.toJSON()] });
  console.log("Registered /postembed command.");
}

function validatePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("The JSON root must be an object.");
  }

  // Discord Components V2 messages use the IsComponentsV2 flag (32768)
  // and a components array instead of the traditional embeds array.
  if (Array.isArray(payload.components)) {
    if (payload.components.length < 1 || payload.components.length > 40) {
      throw new Error("A Components V2 message must contain between 1 and 40 components.");
    }

    if (payload.embeds || payload.content) {
      throw new Error("Components V2 messages cannot contain traditional embeds or message content. Put the text inside type 10 components.");
    }

    const flags = Number(payload.flags || 0);
    if (!Number.isInteger(flags) || flags < 0) {
      throw new Error("The message flags value must be a non-negative integer.");
    }

    return {
      ...payload,
      flags: flags | 32768
    };
  }

  // Accept a full traditional embed payload or one standalone embed object.
  const normalized = Array.isArray(payload.embeds)
    ? payload
    : { embeds: [payload] };

  if (
    !Array.isArray(normalized.embeds) ||
    normalized.embeds.length < 1 ||
    normalized.embeds.length > 10
  ) {
    throw new Error("Provide between 1 and 10 embeds, or a Components V2 components array.");
  }

  for (const embed of normalized.embeds) {
    if (!embed || typeof embed !== "object" || Array.isArray(embed)) {
      throw new Error("Each embed must be a JSON object.");
    }
  }

  return normalized;
}

client.once("ready", () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "postembed") {
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  try {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
      await interaction.editReply("You need the **Manage Messages** permission to use this command.");
      return;
    }

    const channel = interaction.options.getChannel("channel");
    const attachment = interaction.options.getAttachment("json");

    if (!channel || !channel.isTextBased() || typeof channel.send !== "function") {
      await interaction.editReply("Please select a text channel the bot can post in.");
      return;
    }

    if (!attachment.name.toLowerCase().endsWith(".json")) {
      await interaction.editReply("The attachment must be a .json file.");
      return;
    }

    if (attachment.size > 100000) {
      await interaction.editReply("The JSON file is too large. Maximum size is 100 KB.");
      return;
    }

    const response = await fetch(attachment.url);
    if (!response.ok) {
      throw new Error("I couldn't download that attachment.");
    }

    const raw = await response.text();
    let parsed;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("That file isn't valid JSON. Check its commas, quotes and brackets.");
    }

    const payload = validatePayload(parsed);
    await channel.send(payload);
    await interaction.editReply(`Embed posted successfully in <#${channel.id}>.`);
  } catch (error) {
    console.error("postembed failed:", error);
    await interaction.editReply(`Couldn't post the embed: ${error.message}`);
  }
});

(async () => {
  try {
    await registerCommand();
    await client.login(DISCORD_TOKEN);
  } catch (error) {
    console.error("Bot startup failed:", error);
    process.exit(1);
  }
})();
