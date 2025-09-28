# Wolf Bot - TypeScript Implementation

A TypeScript implementation of Wolf Bot using the OpenAI Agents SDK, providing AI-powered assistance in Slack.

## Features

> **Note**: Database files are now stored in the `db/` directory instead of `slack_data/`

- **OpenAI Agents SDK Integration**: Uses the new OpenAI Agents SDK for simplified AI interactions
- **Slack Socket Mode**: Real-time message handling via Slack's Socket Mode
- **Human-like Processing**: Processes one message at a time, just like a human participant would
- **Context Awareness**: Fetches last ~15 messages for conversation context
- **Wolf Personality**: Maintains the Winston Wolfe-inspired personality from Pulp Fiction
- **Graceful Degradation**: Falls back gracefully when AI services are unavailable

## Key Improvements from Go Version

The TypeScript implementation using OpenAI Agents SDK provides several advantages:

1. **Simplified Agent Management**: The OpenAI Agents SDK handles agent lifecycle and state management automatically
2. **Built-in Tool Support**: Easy tool integration with type-safe Zod schemas
3. **No MCP Complexity**: The Agents SDK replaces the need for custom MCP (Model Context Protocol) handling
4. **Type Safety**: Full TypeScript support with strict typing throughout
5. **Simplified Error Handling**: The SDK provides better error handling and recovery mechanisms
6. **Modern Async/Await**: Clean async patterns throughout the codebase

## Setup

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Configure Environment**:
   ```bash
   cp .env.example .env
   # Edit .env with your Slack and OpenAI credentials
   ```

3. **Run the Bot**:
   ```bash
   # Development mode with hot reload
   npm run dev

   # Production mode (also with hot reload)
   npm start

   # Build TypeScript
   npm run build

   # Run without hot reload
   tsx src/index.ts
   ```

## Architecture

```
wolf-bot-ts/
├── src/
│   ├── index.ts           # Entry point
│   ├── config.ts          # Configuration management
│   ├── types.ts           # TypeScript interfaces
│   ├── ai/
│   │   └── wolfAgent.ts   # OpenAI Agents SDK integration
│   ├── bot/
│   │   └── wolfBot.ts     # Main bot orchestration
│   └── slack/
│       └── slackClient.ts # Slack API wrapper
```

## Environment Variables

- `SLACK_BOT_TOKEN`: Bot User OAuth Token (xoxb-)
- `SLACK_APP_TOKEN`: App-Level Token (xapp-)
- `OPENAI_API_KEY`: OpenAI API key (optional, but required for AI features)
- `OPENAI_MODEL`: Model to use (default: gpt-5)
- `OPENAI_MAX_TOKENS`: Max response tokens (default: 1000)
- `OPENAI_TEMPERATURE`: Response creativity (default: 0.7)
- `CONTEXT_LIMIT`: Messages to fetch for context (default: 15)

## Slack App Configuration

Ensure your Slack app has:
- Socket Mode enabled
- Bot Token Scopes:
  - `app_mentions:read`
  - `channels:history`
  - `channels:read`
  - `chat:write`
  - `im:history`
  - `im:read`
  - `im:write`
  - `reactions:write`
  - `users:read`

## How It Works

1. The bot connects to Slack via Socket Mode
2. Listens for direct messages and @mentions
3. Processes messages sequentially - one at a time
4. Uses the OpenAI Agents SDK to generate contextual responses
5. Maintains Wolf's personality throughout interactions

## Development Notes

- The OpenAI Agents SDK automatically handles:
  - Agent state management
  - Tool execution
  - Response generation
  - Error recovery

- The bot behaves like a human participant in Slack:
  - Processes messages one at a time in a queue
  - While responding to one message, others wait their turn
  - Uses the last ~15 messages as conversation context
  - Reacts with :thinking_face: while processing
- The Wolf personality is maintained through system prompts in the Agent configuration