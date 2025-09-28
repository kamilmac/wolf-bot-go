export interface Config {
  slack: {
    botToken: string;
    appToken: string;
  };
  openai: {
    apiKey: string;
    model: string;
    maxTokens: number;
    temperature: number;
  };
  bot: {
    contextLimit: number;
    logLevel: string;
  };
  mcp?: {
    apiToken: string;
    serverUrl: string;
  };
}

export interface ConversationContext {
  messages: Array<{
    text: string;
    user: string;
    timestamp: string;
  }>;
}

export interface MessageRequest {
  text: string;
  channel: string;
  user: string;
  username?: string;  // User's display name
  timestamp: string;
  threadTs?: string;
  isDirectMessage: boolean;
}