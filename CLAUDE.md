# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Wolf Bot is a TypeScript-based Slack bot that uses the OpenAI Agents SDK to provide AI-powered assistance with the personality of Winston "The Wolf" Wolfe from Pulp Fiction. The bot processes messages sequentially, maintains conversation history in SQLite, and integrates with Volumental's MCP (Model Context Protocol) tools.

## Development Commands

```bash
# Install dependencies
npm install

# Development with hot reload
npm run dev

# Production mode
npm start

# Build TypeScript
npm run build

# Type checking (no dedicated script, run directly)
npx tsc --noEmit
```

## Architecture

The codebase follows a modular architecture with clear separation of concerns:

- **Entry Point**: `src/index.ts` - Handles process lifecycle and graceful shutdown
- **Core Bot Logic**: `src/bot/wolfBot.ts` - Message queue management, user authorization (restricted to user U873V4P89), and orchestration
- **AI Integration**: `src/ai/wolfAgent.ts` - OpenAI Agents SDK integration with Wolf personality and tool management
- **Slack Integration**: `src/slack/slackClient.ts` - Socket Mode connection and event handling
- **Database Layer**: `src/slackDBSqlite.ts` + `src/db/database.ts` - SQLite persistence for conversation history
- **Tools System**: `src/tools/` - Modular tool system with:
  - `generalTools.ts` - Basic utilities
  - `slackTools.ts` - Slack-specific operations (requires SlackDB)
  - `mcpTools.ts` - Volumental MCP integration
- **Configuration**: `src/config.ts` - Environment variable management with validation

## Key Implementation Details

1. **Message Processing**: The bot uses a queue system (`messageQueue` in WolfBot) to process messages sequentially, ensuring human-like behavior where only one message is processed at a time.

2. **User Authorization**: Currently hardcoded to only respond to Kamil Macinski (user ID: U873V4P89). This check occurs in both DM and mention handlers.

3. **Database Schema**: SQLite database stores messages, channels, and users with proper foreign key relationships. Located at `./db/wolf.db` by default.

4. **Tool Registration**: Tools are dynamically registered based on available services (SlackDB presence, MCP configuration). The agent logs which tools are registered at startup.

5. **Slack Permissions Required**:
   - Socket Mode enabled
   - Bot Token Scopes: `app_mentions:read`, `channels:history`, `channels:read`, `chat:write`, `im:history`, `im:read`, `im:write`, `reactions:write`, `users:read`

## Environment Variables

Required:
- `SLACK_BOT_TOKEN` - Slack bot OAuth token (xoxb-)
- `SLACK_APP_TOKEN` - Slack app-level token (xapp-)

Optional:
- `OPENAI_API_KEY` - OpenAI API key (falls back to basic responses without it)
- `OPENAI_MODEL` - Model to use (default: gpt-5)
- `OPENAI_MAX_TOKENS` - Max response tokens (default: 1000)
- `OPENAI_TEMPERATURE` - Response creativity (default: 0.7)
- `CONTEXT_LIMIT` - Messages to fetch for context (default: 4)
- `LOG_LEVEL` - Logging verbosity (default: info)
- `MCP_API_TOKEN` - Volumental MCP API token for instore monitoring tools

## Module System

The project uses ES modules (`"type": "module"` in package.json) with NodeNext module resolution. All imports must include the `.js` extension even when importing TypeScript files.

## Database Migrations

Database schema is automatically initialized on first run via `src/db/migrations.ts`. The schema includes tables for channels, users, and messages with proper indexing for performance.