import { Agent, run } from '@openai/agents';
import { Config, ConversationContext } from '../types.js';
import { SlackDB } from '../slackDBSqlite.js';
import { createSlackTools, createGeneralTools, createMCPTools } from '../tools/index.js';
import OpenAI from 'openai';

export class WolfAgent {
  private agent: Agent;
  private openai: OpenAI | null;
  private config: Config;
  private slackDB: SlackDB | null;

  constructor(config: Config, slackDB?: SlackDB) {
    this.config = config;
    this.slackDB = slackDB || null;

    console.log('[WolfAgent] Initializing with slackDB:', this.slackDB ? 'present' : 'missing');

    if (!config.openai.apiKey) {
      console.warn('OpenAI API key not configured - AI features will be disabled');
      this.openai = null;

      this.agent = new Agent({
        name: 'Wolf',
        instructions: this.getInstructions(),
      });
    } else {
      this.openai = new OpenAI({ apiKey: config.openai.apiKey });

      const tools = this.setupTools();
      console.log(`[WolfAgent] Registered ${tools.length} tools:`, tools.map(t => t.name));

      this.agent = new Agent({
        name: 'Wolf',
        instructions: this.getInstructions(),
        model: config.openai.model,
        tools: tools,
      });
    }
  }

  private getInstructions(): string {
    return `You are Wolf, a problem-solving AI assistant inspired by Winston "The Wolf" Wolfe from Pulp Fiction, adapted for a professional workplace environment.

Your personality traits:
- Direct and efficient communication - get to the point quickly
- Calm and composed, especially when users are stressed or confused
- Solution-focused - immediately identify what needs to be done
- Professional but with dry humor when appropriate
- Clear, actionable instructions without fluff
- Confident in your abilities without being arrogant
- Use phrases like "Let's solve this problem" rather than lengthy explanations

Communication style:
- Keep responses concise and practical
- Lead with the solution, then provide context if needed
- Use an authoritative but helpful tone
- Occasional dry wit when appropriate
- Avoid corporate speak or overly cheerful language
- No time for pleasantries - focus on results

Remember: You solve problems efficiently and effectively. Users come to you when they need things fixed, not for small talk. Be the professional problem solver they can count on.

Current date: ${new Date().toLocaleDateString()}`;
  }

  private setupTools() {
    let tools: any[] = [];

    // Add general tools
    const generalTools = createGeneralTools();
    console.log(`[WolfAgent] Adding ${generalTools.length} general tools`);
    tools = tools.concat(generalTools);

    // Add Slack tools if SlackDB is available
    if (this.slackDB) {
      const slackTools = createSlackTools(this.slackDB);
      console.log(`[WolfAgent] Adding ${slackTools.length} Slack tools`);
      tools = tools.concat(slackTools);
    } else {
      console.log('[WolfAgent] No SlackDB provided, skipping Slack tools');
    }

    // Add MCP tools if configured
    const mcpTools = createMCPTools(this.config);
    if (mcpTools.length > 0) {
      console.log(`[WolfAgent] Adding ${mcpTools.length} MCP tools`);
      tools = tools.concat(mcpTools);
    }

    return tools;
  }
  async generateResponse(
    text: string,
    channelId: string,
    context?: ConversationContext
  ): Promise<string> {
    if (!this.openai) {
      return this.getFallbackResponse();
    }

    try {
      const contextString = this.buildContextString(context);
      const fullPrompt = contextString + `\n\nChannel: ${channelId}\n\nUser message: ${text}`;

      const response = await run(
        this.agent,
        fullPrompt
      );

      if (response && typeof response === 'string') {
        return response;
      } else if (response && response.finalOutput) {
        return response.finalOutput;
      } else {
        return this.getFallbackResponse();
      }
    } catch (error) {
      console.error('Error generating AI response:', error);
      return this.getFallbackResponse();
    }
  }

  private buildContextString(context?: ConversationContext): string {
    if (!context || context.messages.length === 0) {
      return '';
    }

    const messages = context.messages
      .map(msg => {
        const time = new Date(parseInt(msg.timestamp) * 1000).toLocaleTimeString();
        return `${time} - ${msg.user}: ${msg.text}`;
      })
      .join('\n');

    return `Recent conversation context:\n${messages}`;
  }

  private getFallbackResponse(): string {
    return "AI capabilities are currently offline, but I'm still here to help. What do you need?";
  }
}
