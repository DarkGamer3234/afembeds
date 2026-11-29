# Altarfall Embeds

A Discord.js bot for Altarfall with JSON embeds, Discord Components V2 messages, giveaways, partnership announcements, polls, server utilities and fun commands.

## Requirements

- Node.js 20.18.0 or newer (FadeHost Node 26 is fine)
- A Discord application and bot token
- Bot invited with the `bot` and `applications.commands` OAuth scopes

## Environment variables

Set these in FadeHost:

- `DISCORD_TOKEN` — bot token from the Discord Developer Portal
- `CLIENT_ID` — Application ID from the same Discord application
- `GUILD_ID` — optional; set to your server ID for near-instant command updates. If omitted, commands are registered globally and may take longer to appear.

## Commands

### Embeds and announcements
- `/postembed` — upload a JSON file and post it to a chosen channel. Supports traditional embeds and Discord Components V2 payloads.
- `/announce` — create a formatted Altarfall announcement.
- `/partner announce` — post a partnership announcement with a Discord invite.

### Community
- `/giveaway create` — start a giveaway with a prize, duration, winner count and channel. Members enter or leave using buttons.
- `/giveaway end` — end a giveaway early using its message ID.
- `/giveaway reroll` — select a different entrant as a winner.
- `/poll` — create a reaction poll with 2–10 comma-separated choices.

Giveaways are stored in `giveaways.json` and active timers are restored when the bot restarts. Keep the FadeHost app's working directory persistent so this file is retained.

### Fun and information
- `/fun coinflip`
- `/fun roll` — defaults to a six-sided die; optionally choose 2–1000 sides.
- `/fun eightball`
- `/serverinfo`
- `/userinfo`
- `/help`

## Permissions

The bot needs View Channel, Send Messages, Embed Links, Read Message History, Add Reactions (for polls), and Use Application Commands. Staff commands are restricted in Discord to members with Manage Server or Manage Messages as appropriate.

## Start

```bash
npm install
npm start
```

Do not share your bot token or commit your `.env` file.
