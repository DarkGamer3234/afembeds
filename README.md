# Altarfall Embeds

A Discord.js bot for Altarfall with JSON embeds, Discord Components V2, giveaways, partnership applications, polls, moderation, basic AutoMod and fun commands.

## Requirements

- Node.js 20.18.0 or newer
- A Discord application and bot token
- Invite scopes: `bot` and `applications.commands`
- Enable **Message Content Intent** in Discord Developer Portal → Bot → Privileged Gateway Intents for AutoMod, message edit/delete logs and starboard previews.
- Enable **Server Members Intent** for welcome/goodbye messages and automatic roles.
- Give the bot **Manage Roles** (and place its highest role above assignable roles) for autoroles, reaction roles and level rewards.
- Give the bot **Manage Server** to track invite uses; invite tracking cannot reliably attribute vanity invites or joins when Discord does not expose an invite-use change.
- Enable **Direct Messages Intent** (Gateway Direct Messages) and keep the Channel partial enabled in the bot for modmail.
- Enable **Guild Voice States Intent** so temporary voice channels receive join/leave events.
- Give the bot **Manage Channels**, **Manage Roles**, **Move Members**, **View Channels**, **Send Messages** and **Connect** as needed for anti-raid, temporary voice rooms, counters and modmail.
- Anti-raid only locks the single text channel selected in `/antiraid setup`; choose a dedicated channel and test it with staff before relying on it.

## FadeHost environment variables

Required:
- `DISCORD_TOKEN` — bot token
- `CLIENT_ID` — Discord Application ID

Recommended:
- `GUILD_ID` — Altarfall server ID; registers commands to this server immediately
- `OWNER_ID` — your Discord user ID; required for owner-only `/hostedon`
- Moderation and `/embed` are restricted in code to role ID `1530946917259804682`
- `PARTNERSHIP_REVIEW_CHANNEL_ID` — private staff channel ID where partnership applications should be sent

AutoMod:
- `AUTOMOD_ENABLED=true` — turns on AutoMod (default off)
- `AUTOMOD_BLOCK_INVITES=true` — deletes Discord invite links from non-staff (default off)
- `AUTOMOD_SPAM_LIMIT=5` — number of messages in 7 seconds that triggers a 5-minute timeout (default 5; allowed 3–10)

### Modmail restrictions

Staff with **Manage Messages** can use:
- `/modmailban add user reason` — block a member from opening modmail or replying to an existing conversation.
- `/modmailban remove user` — lift the restriction.
- `/modmailban list` — view members blocked from modmail in that server.

These restrictions apply only to modmail; they do not ban the member from the Discord server. Modmail ban data is stored in `advanced-data.json`.

## Owner web dashboard

The owner dashboard is available at the root URL of your FadeHost web service (for example, `https://your-hostname/`). It provides bot status, server/channel selection, a visual embed sender, and a raw JSON sender for standard embeds and Components V2.

Add these environment variables in FadeHost:

- `DASHBOARD_USERNAME` — dashboard login username
- `DASHBOARD_PASSWORD_HASH` — bcrypt hash of the dashboard password (never put the plain password in the environment)
- `SESSION_SECRET` — random secret of at least 32 characters
- `DASHBOARD_PORT` — optional; defaults to FadeHost's `PORT` or 3000

The environment-based dashboard login is the owner account. Once signed in, use **Dashboard accounts** in the sidebar to create separate staff usernames and passwords with individual permissions for Embed studio, Messages & polls, Moderation, Giveaways, Tickets & partnerships, and Server settings. Staff accounts cannot manage other accounts. Passwords are bcrypt-hashed and stored in the private `dashboard-users.json` data file; keep this file persistent with the bot's other data.

Generate a password hash locally after installing the project dependencies:

```bash
node -e "require('bcryptjs').hash('CHOOSE_A_STRONG_PASSWORD', 12).then(console.log)"
```

Generate a session secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Set the generated values in FadeHost's environment settings, allocate/expose the web port if required by your host, then restart the bot. Use HTTPS and keep the dashboard credentials and session secret private. The dashboard can only send to channels where the bot has permission to view and send messages.

The website dashboard also includes direct messages, announcements, polls, moderation, giveaways, ticket viewing/closing, partnership application review, and panel/settings management. Keep the owner login credentials private.

### Discord-verified website community chat

Visitors can use the website chat without opening the Discord app. They sign in with Discord OAuth; the site checks that they are a member of the Altarfall server, then relays messages to a dedicated Discord channel.

Add these FadeHost environment variables:

- `DISCORD_CLIENT_SECRET` — OAuth2 client secret from the same Discord application as `CLIENT_ID`
- `DISCORD_REDIRECT_URI` — exact callback URL, e.g. `https://YOUR-WEBSITE-DOMAIN/auth/discord/callback`
- `CHAT_GUILD_ID` — Altarfall server ID
- `CHAT_CHANNEL_ID` — dedicated channel where website chat messages should appear

In Discord Developer Portal → OAuth2 → General, add the exact `DISCORD_REDIRECT_URI` to **Redirects**. The website requests the `identify` and `guilds.members.read` scopes so it can verify the account and server membership. Do not share or publish the client secret.

Give the bot View Channel, Send Messages, Embed Links and Read Message History in the chat channel. The chat page refreshes messages every five seconds and limits users to one message every 2.5 seconds.

## Commands

### Embeds and announcements
- `/postembed` — upload JSON and post traditional embeds or Components V2 messages (requires Manage Messages)
- `/embed` — create a custom embed on demand with a title, description, colour and destination channel (requires staff role `1530946917259804682`)
- `/announce` — formatted announcement

### Partnerships
- `/partner submit` — members submit server name, invite, description and optional contact
- Applications are sent to `PARTNERSHIP_REVIEW_CHANNEL_ID` with Approve / Decline buttons for staff with Manage Server
- Applicants receive a DM with the decision (if their DMs are open)
- `/partner announce` — staff posts an approved partnership

### Giveaways and community
- `/giveaway create`, `/giveaway end`, `/giveaway reroll` — giveaways also support an optional required role and bonus-role entries.
- `/poll` — reaction poll with 2–10 choices
- `/welcome setup|disable` and `/goodbye setup|disable` — configurable member messages. Placeholders: `{user}`, `{username}`, `{server}`, `{memberCount}`.
- `/autorole set|disable` — automatically assign a role to new members.
- `/reactionrole create` — post a button that members can use to add/remove a role.
- `/suggestions setup|disable` and `/suggest` — suggestions with persistent upvotes/downvotes.
- `/starboard setup|disable` — publish messages that reach a ⭐ reaction threshold.
- `/eventlogs set|disable` — log member joins/leaves, role changes and message edits/deletions.
- `/invites` — tracked invite counts and a top-inviter list (requires Manage Server permission for the bot).
- `/levelreward set|remove` — automatically award roles at XP levels.
- `/remind` — set a personal DM reminder up to 30 days ahead.
- `/antiraid setup|disable` — detects join spikes and temporarily locks one configured text channel, then restores it automatically.
- `/customcmd set|delete` — create simple `!command` text responses.
- `/autoresponder add|remove` — reply automatically when messages contain configured phrases.
- `/tempvoice setup|disable` — members join a lobby voice channel to create their own temporary voice room; empty rooms are deleted.
- `/serverstats setup|disable` — creates live Members, Humans and Bots voice-channel counters.
- `/modmail setup|disable` — members DM the bot to open private staff tickets; staff reply from the ticket channel. `/modmailclose` closes a ticket.

## Community feature configuration

Most community features can be configured in the website dashboard under **Server settings**, or with their slash commands. Community feature data is stored separately in `community-data.json`, `suggestions-data.json` and `reminders-data.json`; these files are created automatically and should be retained between restarts. The dashboard supports welcome/goodbye channels and messages, autorole, suggestions, starboard, event logs and level-up announcement settings. Use slash commands for reaction-role panel creation, level rewards and personal reminders.

Giveaway role options are optional: set `required_role` to restrict entry, or `bonus_role` plus `bonus_entries` (1–5) to give qualifying members extra weighted chances. Each person can still win only once per giveaway.

## Advanced server features

Run these setup commands in each server where you want the feature enabled. They require **Manage Server** unless otherwise stated. Settings are saved in `advanced-data.json` and persist across restarts. Custom commands use the `!name` prefix; autoresponders match phrases case-insensitively. Modmail needs Direct Messages enabled in the Developer Portal, plus a private category and staff role. Staff can reply in the private ticket channel and use `/modmailclose` or the Close ticket button.

Temporary voice rooms are named `temp-...`, moved into the configured category and deleted when empty. Server stats create three locked voice channels; `/serverstats disable` removes those counters. Anti-raid watches member joins within the configured time window and temporarily blocks @everyone from sending messages in one selected text channel; staff roles with explicit channel overrides may still be able to talk. Review channel permission overwrites before enabling it.

### Moderation
- `/mod ban`, `/mod kick`, `/mod timeout`, `/mod unban`, `/mod purge`, `/mod warn`
- Every `/mod` subcommand requires role `1530946917259804682`. Other members are rejected even if they have Discord moderation permissions.
- The bot still needs the relevant Discord permissions, and its highest role must be above the member being moderated.
- AutoMod currently handles invite filtering and rapid-message spam; it is intentionally opt-in through environment variables.

### Warnings and staff action logs
- `/warns` shows your own warning history. Staff can use `/warns user:@member` to view another member's most recent warnings.
- Warnings created with `/mod warn` are saved in `warnings.json` and remain available after a restart.
- Open `/settings` and choose **Set staff log channel** to select a channel (paste its channel ID), or leave it blank to disable logging.
- Successful `/mod warn`, `ban`, `kick`, `timeout`, `unban` and `purge` actions are logged with the moderator, target, reason and relevant details. The bot needs View Channel and Send Messages in the log channel.

### Fun and information
- `/fun coinflip`, `/fun roll`, `/fun eightball`, `/fun rps`, `/fun choose`, `/fun rate`, `/fun ship`, `/fun joke`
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


### Partnership application tickets
- Run `/partner panel` and choose the channel where applicants should see the panel.
- Applicants press **Apply for Partnership**, complete the form, and the bot creates a private `partner-...` ticket visible to the applicant, the configured staff role (`1530946917259804682`), and the bot.
- Staff need the bot to have **Manage Channels**, **View Channels**, **Send Messages**, and **Read Message History**. The bot role must be able to manage channels.
- The applicant or staff can use **Close ticket**. Closing deletes the ticket after a short delay.
- Set `PARTNERSHIP_REVIEW_CHANNEL_ID` if you also want a copy with Approve/Decline buttons in a separate staff review channel.


## Interactive settings and ticket system

- `/settings` — opens an interactive settings embed (Manage Server required). Toggle automatic partnership panels, support tickets and ticket pings; edit the partnership panel channel, support panel channel, review channel, staff role and ping user IDs.
- The partnership application panel automatically posts in channel `1568297687453925416` when the bot starts. It checks recent messages first to avoid duplicate panels.
- Partnership tickets mention user `1568283817834188803` by default when ticket pings are enabled, as well as the applicant and staff role. The ping user and staff role can be changed in `/settings`.
- `/ticket panel` — choose a channel for the public support panel. Members can open one private support ticket at a time; the ticket includes a close button.
- The ticket panel is automatically restored on bot startup when its channel is configured.
- Settings and open-ticket records are saved in `guild-settings.json`. Keep FadeHost's app directory persistent across restarts.

The bot needs Manage Channels, View Channels, Send Messages, Embed Links and Read Message History. The configured staff role must exist in the server. The person running `/settings` or `/ticket panel` needs Manage Server.



### Ticket categories and automatic cleanup
- In `/settings`, choose **Ticket categories** and paste the category IDs for support tickets and partnership tickets. New channels are created inside those categories.
- If a support-ticket owner leaves the Discord server, the bot automatically closes and deletes their open support ticket.
- The bot needs Manage Channels and the category must be available to it.

### Staff applications
- Configure the staff application roles in `/settings` using **Staff application roles**. Enter role names separated by commas (up to five).
- Set the staff review channel using the existing **Review channel** setting.
- Run `/staffapply channel:#channel` to post the staff application embed. Members choose a role and submit a short application; applications are sent to the review channel.

## Staff direct-message tools

The `/dm` command is restricted to the configured Altarfall staff role and requires an explicit confirmation button before sending:

- `/dm user` — message one selected member.
- `/dm role` — message non-bot members with a selected role.
- `/dm everyone` — message all non-bot members in the server.

Bulk messages are sent sequentially with a delay; members with closed DMs are counted as failed. Use this only for relevant server communications, avoid repeated unsolicited messages, and respect members who do not want DMs. The bot needs the **Server Members Intent** enabled in Discord Developer Portal (Bot → Privileged Gateway Intents) for role/everyone targeting. The code requests `GuildMembers` intent; restart the bot after enabling it.


## Arcane XP import and Altarfall leveling

- The exported Arcane leaderboard is included in `arcane-import.json` (26 Discord user IDs).
- Run `/importxp` once in the target server as a member with **Manage Server**. The import is one-time per server to prevent accidental duplicates. Existing Altarfall XP records are kept rather than overwritten.
- Imported XP totals, levels and message counts are preserved. New Altarfall progress toward the next level starts at zero, because Arcane's historical progress within each level is not included in the export.
- Members earn a random 15–25 XP for an eligible message, with a 60-second per-member cooldown. Messages removed by AutoMod do not earn XP.
- XP is stored in `xp-data.json` and survives restarts as long as FadeHost keeps the app directory persistent.
- `/rank` shows a member's level, total XP, message count and progress toward their next level. `/leaderboard` shows the top 10 members.
- Altarfall's new level progression uses 100 XP for level 1, then increases the next-level requirement by 50 XP per level. This is a new Altarfall progression curve; imported historical levels are retained as-is.


### Bot mention replies
- The bot automatically replies when a member mentions it, using a default Altarfall help message.
- `/mentionreply set response:<text>` changes the reply; `/mentionreply disable` turns mention replies off.
- Mention replies are stored per server. The bot needs the Message Content Intent enabled to process normal message content and mentions.


## Rux bot profile

- The bot's owner can use `/botprofile set` to change Rux's online status (Online, Idle, Do Not Disturb or Invisible), activity type (Playing, Watching, Listening or Competing), activity text and the description displayed by `/botprofile view`.
- Use `/botprofile view` to inspect the saved profile settings.
- The command is restricted to the Discord user ID configured in the `OWNER_ID` environment variable.
- The description here is shown inside the bot's profile command response; Discord's actual bot/application description must be edited in the Discord Developer Portal.
- Settings are saved in `bot-profile.json` and restored when the bot restarts.


### AFK mode and sticky messages

- `/afk set reason:<reason>` marks you as AFK. If someone mentions you, Rux replies with your AFK reason. Your AFK status is automatically cleared when you send a message; use `/afk clear` to clear it manually.
- AFK statuses are held in memory and will reset when the bot restarts.
- Staff with Manage Messages can use `/sticky set channel:#channel message:<text>` to create or replace a sticky message. Rux reposts it after members send new messages in that channel.
- Use `/sticky remove channel:#channel` to remove the sticky message. Sticky configuration is saved in `advanced-data.json`.
- Rux needs View Channel, Send Messages, Read Message History and Manage Messages in sticky channels to reliably remove and repost the previous sticky.


## Reports, birthdays and role information

- `/report member reason` sends a private member report to the configured staff channel. Reports are only visible in that channel; configure it with `/reportchannel set` and disable it with `/reportchannel disable`.
- `/birthday set day month` saves a member's birthday using only the day and month. `/birthday remove` deletes it, and `/birthday list` shows saved birthdays.
- `/birthdaychannel set` selects the announcement channel; `/birthdaychannel disable` turns announcements off. Birthday announcements are sent at 09:00 UTC. The bot stores no birth year.
- `/roleinfo role` shows a role's ID, member count, position and key settings.
- Keep the report channel private to staff. The bot needs View Channel and Send Messages there. Birthday announcements need Send Messages in the selected channel.


## DM inbox
The owner dashboard includes a **DM inbox** for private messages sent directly to Rux. It records incoming DMs from the time this feature is deployed, stores up to 500 messages per user, and lets authorised dashboard users read and reply. Existing Discord DMs are not imported or backfilled. Give staff the separate **DM inbox** dashboard permission only if they should be able to read and reply to private member messages.


## Advent Calendar
Install the 24-day Advent Calendar with `/advent setup channel:#channel`. Members can open one door per day from December 1–24 in Discord or the Discord-verified website member area. Rewards add XP to the existing Altarfall rank system, award collectible snowflakes, and include random surprise XP, 7-day streak bonuses and a full-calendar completion bonus. Use `/advent status`, `/advent leaderboard` and `/advent disable` to manage or view the event. Claims are stored in `advent-data.json`; XP remains in `xp-data.json`.


### Snowflake Shop
- `/snowflakes balance` — view your available, earned and spent snowflakes.
- `/snowflakes shop` — browse XP rewards and server role rewards.
- `/snowflakes buy item:<item-id>` — purchase an item. Built-in XP rewards: `xp250` (100 snowflakes), `xp750` (250), and `xp1750` (500).
- `/snowflakes addrole name:<name> cost:<amount> role:<role>` — add a purchasable Discord role (Manage Server).
- `/snowflakes removerole item:<item-id>` — remove a role reward (Manage Server).
- Role purchases require the bot's highest role to be above the reward role. Snowflake balances are persistent and purchases are deducted only after the reward is delivered.

## Shared Snowflakes API for Frost

Rux is the source of truth for the shared Snowflake wallet used by Frost (the separate Advent bot). To enable Frost's shared balance and shop:

- Keep the Rux dashboard enabled with `DASHBOARD_USERNAME`, `DASHBOARD_PASSWORD_HASH`, and `SESSION_SECRET`.
- Set `RUX_INTERNAL_API_KEY` on the Rux host to a long, random secret.
- Set Frost's `RUX_API_URL` to the public base URL of this dashboard and Frost's `RUX_API_KEY` to the exact same secret.

The authenticated endpoint is `POST /api/internal/snowflakes`. It supports balance checks and idempotent balance adjustments. Requests are restricted to users who are members of the specified guild. Keep the API key private and do not put it in a public website or client-side code.
