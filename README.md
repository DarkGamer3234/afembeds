# Altarfall Embeds

A Discord.js bot for Altarfall with JSON embeds, Discord Components V2, giveaways, partnership applications, polls, moderation, basic AutoMod and fun commands.

## Requirements

- Node.js 20.18.0 or newer
- A Discord application and bot token
- Invite scopes: `bot` and `applications.commands`
- Enable **Message Content Intent** in Discord Developer Portal → Bot → Privileged Gateway Intents for AutoMod

## FadeHost environment variables

Required:
- `DISCORD_TOKEN` — bot token
- `CLIENT_ID` — Discord Application ID

Recommended:
- `GUILD_ID` — Altarfall server ID; registers commands to this server immediately
- `OWNER_ID` — your Discord user ID; required for owner-only `/hostedon`
- `PARTNERSHIP_REVIEW_CHANNEL_ID` — private staff channel ID where partnership applications should be sent

AutoMod:
- `AUTOMOD_ENABLED=true` — turns on AutoMod (default off)
- `AUTOMOD_BLOCK_INVITES=true` — deletes Discord invite links from non-staff (default off)
- `AUTOMOD_SPAM_LIMIT=5` — number of messages in 7 seconds that triggers a 5-minute timeout (default 5; allowed 3–10)

## Commands

### Embeds and announcements
- `/postembed` — upload JSON and post traditional embeds or Components V2 messages
- `/announce` — formatted announcement

### Partnerships
- `/partner submit` — members submit server name, invite, description and optional contact
- Applications are sent to `PARTNERSHIP_REVIEW_CHANNEL_ID` with Approve / Decline buttons for staff with Manage Server
- Applicants receive a DM with the decision (if their DMs are open)
- `/partner announce` — staff posts an approved partnership

### Giveaways and community
- `/giveaway create`, `/giveaway end`, `/giveaway reroll`
- `/poll` — reaction poll with 2–10 choices

### Moderation
- `/mod ban`, `/mod kick`, `/mod timeout`, `/mod unban`, `/mod purge`, `/mod warn`
- Each action checks the matching Discord permission. Bot role must be above the member being moderated.
- AutoMod currently handles invite filtering and rapid-message spam; it is intentionally opt-in through environment variables.

### Fun and information
- `/fun coinflip`, `/fun roll`, `/fun eightball`
- `/serverinfo`, `/userinfo`, `/help`
- `/hostedon` — bot owner only; displays FadeHost as the hosting provider

## Bot permissions

Give the bot View Channels, Send Messages, Embed Links, Read Message History, Add Reactions, Moderate Members, Ban Members, Kick Members, Manage Messages and Use Application Commands as needed for the features you enable.

For AutoMod, enable Message Content Intent in the Developer Portal and set the AutoMod environment variables in FadeHost.

## Start

```bash
npm install
npm start
```

Giveaways and partnership applications are saved in JSON files in the app directory. Make sure FadeHost keeps the app directory persistent across restarts. Never share your bot token or commit your `.env` file.
