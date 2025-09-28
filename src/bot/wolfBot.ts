import { Config, MessageRequest, ConversationContext } from '../types.js';
import { SlackClient, IncomingMessage } from '../slack/slackClient.js';
import { WolfAgent } from '../ai/wolfAgent.js';
import { SlackDB, MessageRecord } from '../slackDBSqlite.js';

export class WolfBot {
  private config: Config;
  private slackClient: SlackClient;
  private wolfAgent: WolfAgent;
  private slackDB: SlackDB;
  private slackApp: any; // Slack App instance for lifecycle management
  private isProcessing: boolean = false;
  private messageQueue: MessageRequest[] = [];

  constructor(config: Config) {
    this.config = config;
    this.slackClient = new SlackClient(config.slack.botToken, config.slack.appToken);
    this.slackDB = new SlackDB();
    this.wolfAgent = new WolfAgent(config, this.slackDB);  // Pass slackDB to enable Slack tools!
    this.slackApp = this.slackClient.getApp();

    // Subscribe to regular messages (DMs and channel messages)
    this.slackClient.subscribeToMessages(async (message: IncomingMessage) => {
      // Save ALL messages to DB (including mentions)
      await this.saveMessageToDB(message);

      // Only respond to DMs from real users (not from wolf-bot itself)
      if (message.isDirectMessage && message.user !== 'wolf-bot') {
        // Only allow Kamil Macinski (U873V4P89) to communicate with Wolf
        if (message.user !== 'U873V4P89') {
          console.log(`Ignoring DM from unauthorized user: ${message.user}`);
          return;
        }

        // Fetch username for better logging and context
        const username = await this.getUserName(message.user);

        const request: MessageRequest = {
          text: message.text,
          channel: message.channel,
          user: message.user,
          username: username,
          timestamp: message.timestamp,
          threadTs: message.threadTs,
          isDirectMessage: message.isDirectMessage,
        };
        await this.queueMessage(request);
      }
    });

    // Subscribe to @mentions
    this.slackClient.subscribeToMentions(async (message: IncomingMessage) => {
      // Only allow Kamil Macinski (U873V4P89) to communicate with Wolf
      if (message.user !== 'U873V4P89') {
        console.log(`Ignoring mention from unauthorized user: ${message.user}`);
        return;
      }

      // Fetch username for better logging and context
      const username = await this.getUserName(message.user);

      const request: MessageRequest = {
        text: message.text,
        channel: message.channel,
        user: message.user,
        username: username,
        timestamp: message.timestamp,
        threadTs: message.threadTs,
        isDirectMessage: false,
      };
      await this.queueMessage(request);
    });
  }

  private async queueMessage(request: MessageRequest): Promise<void> {
    this.messageQueue.push(request);

    if (!this.isProcessing) {
      await this.processQueue();
    }
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing || this.messageQueue.length === 0) {
      return;
    }

    this.isProcessing = true;

    while (this.messageQueue.length > 0) {
      const request = this.messageQueue.shift()!;
      await this.processMessage(request);
    }

    this.isProcessing = false;
  }

  private async processMessage(request: MessageRequest): Promise<void> {
    const userDisplay = request.username || request.user;
    console.log(`Processing message from ${userDisplay} (${request.user}) in channel ${request.channel}`);

    // Add reaction to show we're thinking
    await this.slackClient.addReaction(request.channel, request.timestamp, 'wolf');

    // Get conversation context from DB using channel ID
    const dbMessages = await this.slackDB.fetchHistory(request.channel, this.config.bot.contextLimit);
    console.log(`Fetched ${dbMessages.length} messages from DB for context`);

    const context = {
      messages: dbMessages.map(msg => ({
        text: msg.text,
        user: msg.userName || msg.userId,  // Use name if available, otherwise ID
        timestamp: msg.timestamp,
      })),
    };

    // Generate AI response
    const response = await this.wolfAgent.generateResponse(
      request.text,
      request.channel,
      context
    );

    // Send response (still use channel ID for Slack API)
    await this.slackClient.postMessage(request.channel, response, request.threadTs);

    // Always explicitly save Wolf's response to ensure it's captured
    await this.saveWolfResponse(request.channel, response, request.threadTs);
  }

  private async saveMessageToDB(message: IncomingMessage): Promise<void> {
    try {
      console.log(`[WolfBot] Saving message to DB:`, {
        channel: message.channel,
        user: message.user,
        text: message.text?.substring(0, 50)
      });

      // Try to get channel and user names (best effort)
      const channelName = await this.getChannelName(message.channel);
      const userName = message.user === 'wolf-bot' ? 'Wolf' : await this.getUserName(message.user);

      const record: MessageRecord = {
        timestamp: message.timestamp,
        userId: message.user,
        userName: userName,
        text: message.text,
        threadTs: message.threadTs,
      };

      await this.slackDB.saveMessage(message.channel, record, channelName, userName);
      console.log(`[WolfBot] Message saved successfully`);
    } catch (error) {
      console.error('Failed to save message to DB:', error);
    }
  }

  private async saveWolfResponse(channel: string, text: string, threadTs?: string): Promise<void> {
    try {
      console.log(`[WolfBot] Saving Wolf's response to DB:`, {
        channel: channel,
        text: text?.substring(0, 50)
      });

      // Get channel name for DB
      const channelName = await this.getChannelName(channel);

      // Create a timestamp for Wolf's message (format matches Slack's)
      const timestamp = (Date.now() / 1000).toFixed(6);

      const record: MessageRecord = {
        timestamp: timestamp,
        userId: 'wolf-bot',
        userName: 'Wolf',
        text: text,
        threadTs: threadTs,
      };

      await this.slackDB.saveMessage(channel, record, channelName, 'Wolf');
      console.log(`[WolfBot] Wolf's response saved successfully`);
    } catch (error) {
      console.error('Failed to save Wolf response to DB:', error);
    }
  }


  async start(): Promise<void> {
    // Initialize SlackDB
    await this.slackDB.init();

    await this.slackApp.start();
    console.log('⚡️ Wolf bot is running!');

    // Show DB stats
    const channels = await this.slackDB.getChannels();
    console.log(`📁 SlackDB: Tracking ${channels.length} channels`);
  }

  async stop(): Promise<void> {
    await this.slackApp.stop();
    console.log('Wolf bot stopped');
  }

  private async getChannelName(channelId: string): Promise<string | undefined> {
    // Check database first
    const dbChannelName = await this.slackDB.getChannelName(channelId);
    if (dbChannelName) {
      return dbChannelName;
    }

    // Fetch from Slack API and save to DB
    try {
      const result = await this.slackApp.client.conversations.info({
        channel: channelId,
      });
      const channelName = result.channel?.name;
      if (channelName) {
        await this.slackDB.updateChannelMapping(channelId, channelName);
      }
      return channelName;
    } catch {
      return undefined;
    }
  }

  private async getUserName(userId: string): Promise<string | undefined> {
    // Check database first
    const dbUserName = await this.slackDB.getUserName(userId);
    if (dbUserName) {
      return dbUserName;
    }

    // Fetch from Slack API and save to DB
    try {
      const result = await this.slackApp.client.users.info({
        user: userId,
      });
      const userName = result.user?.name;
      if (userName) {
        await this.slackDB.updateUserMapping(userId, userName);
      }
      return userName;
    } catch {
      return undefined;
    }
  }
}
