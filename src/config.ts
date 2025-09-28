import dotenv from 'dotenv';
import { Config } from './types.js';

dotenv.config();

export function loadConfig(): Config {
  const requiredEnvVars = ['SLACK_BOT_TOKEN', 'SLACK_APP_TOKEN'];

  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      throw new Error(`Missing required environment variable: ${envVar}`);
    }
  }

  const config: Config = {
    slack: {
      botToken: process.env.SLACK_BOT_TOKEN!,
      appToken: process.env.SLACK_APP_TOKEN!,
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      model: process.env.OPENAI_MODEL || 'gpt-5',
      maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS || '1000'),
      temperature: parseFloat(process.env.OPENAI_TEMPERATURE || '0.7'),
    },
    bot: {
      contextLimit: parseInt(process.env.CONTEXT_LIMIT || '4'),
      logLevel: process.env.LOG_LEVEL || 'info',
    },
  };

  // Add MCP configuration if API token is available
  if (process.env.MCP_API_TOKEN) {
    config.mcp = {
      apiToken: process.env.MCP_API_TOKEN,
      serverUrl: 'https://instore.volumental.com/llm/mcp/',
    };
  }

  return config;
}
