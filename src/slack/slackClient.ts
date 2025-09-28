import pkg from '@slack/bolt';
const { App, SocketModeReceiver } = pkg;

export type IncomingMessage = {
  text: string;
  channel: string;
  user: string;
  timestamp: string;
  threadTs?: string;
  isDirectMessage: boolean;
};

export type MessageHandler = (message: IncomingMessage) => Promise<void>;

export class SlackClient {
  private app: any;

  constructor(botToken: string, appToken: string) {
    const receiver = new SocketModeReceiver({
      appToken: appToken,
    });

    this.app = new App({
      token: botToken,
      receiver: receiver,
      socketMode: true,
      appToken: appToken,
    });

    // Log when Socket Mode connects
    receiver.client.on('connected', () => {
      console.log('✅ Socket Mode connected to Slack');
    });

    receiver.client.on('disconnected', () => {
      console.log('❌ Socket Mode disconnected from Slack');
    });
  }

  async postMessage(channel: string, text: string, threadTs?: string): Promise<void> {
    const options: any = {
      channel: channel,
      text: text,
    };

    if (threadTs) {
      options.thread_ts = threadTs;
    }

    await this.app.client.chat.postMessage(options);
  }

  async addReaction(channel: string, timestamp: string, name: string): Promise<void> {
    try {
      await this.app.client.reactions.add({
        channel: channel,
        timestamp: timestamp,
        name: name,
      });
    } catch (error) {
      // Silently fail if reaction already exists or other non-critical error
      console.debug('Failed to add reaction:', error);
    }
  }

  subscribeToMessages(handler: MessageHandler): void {
    this.app.message(async ({ message }: any) => {
      const msg = message as any;
      console.log(`[SlackClient] Received message:`, {
        text: msg.text?.substring(0, 50),
        channel: msg.channel,
        user: msg.user,
        bot_id: msg.bot_id,
        channel_type: msg.channel_type
      });

      await handler({
        text: msg.text || '',
        channel: msg.channel,
        user: msg.bot_id ? 'wolf-bot' : (msg.user || 'unknown'),
        timestamp: msg.ts,
        threadTs: msg.thread_ts,
        isDirectMessage: msg.channel_type === 'im',
      });
    });
  }

  subscribeToMentions(handler: MessageHandler): void {
    this.app.event('app_mention', async ({ event }: any) => {
      await handler({
        text: event.text,
        channel: event.channel,
        user: event.user,
        timestamp: event.ts,
        threadTs: event.thread_ts,
        isDirectMessage: false,
      });
    });
  }

  getApp(): any {
    return this.app;
  }
}
