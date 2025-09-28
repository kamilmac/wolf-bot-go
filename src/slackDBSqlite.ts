import { DatabaseService } from './db/database.js';

export interface MessageRecord {
  timestamp: string;
  userId: string;
  userName?: string;
  text: string;
  threadTs?: string;
}

export class SlackDB {
  private db: DatabaseService;

  constructor(dbPath: string = './db/wolf.db') {
    console.log(`Initializing SQLite database at: ${dbPath}`);
    this.db = new DatabaseService({ dbPath });
  }

  async init(): Promise<void> {
    // Database is initialized in constructor
    console.log('SQLite database initialized');
  }

  async updateChannelMapping(channelId: string, channelName: string): Promise<void> {
    this.db.upsertChannel(channelId, channelName);
  }

  async updateUserMapping(userId: string, userName: string): Promise<void> {
    this.db.upsertUser(userId, userName);
  }

  async getChannelName(channelId: string): Promise<string | undefined> {
    const channel = this.db.getChannel(channelId);
    return channel?.name;
  }

  async getUserName(userId: string): Promise<string | undefined> {
    const user = this.db.getUser(userId);
    return user?.name;
  }

  async getAllChannelMappings(): Promise<{ [channelId: string]: string }> {
    const channels = this.db.getAllChannels();
    const mapping: { [channelId: string]: string } = {};
    for (const channel of channels) {
      if (channel.name) {
        mapping[channel.id] = channel.name;
      }
    }
    return mapping;
  }

  async getAllUserMappings(): Promise<{ [userId: string]: string }> {
    const users = this.db.getRawDb()
      .prepare('SELECT id, name FROM users WHERE name IS NOT NULL')
      .all() as Array<{ id: string; name: string }>;

    const mapping: { [userId: string]: string } = {};
    for (const user of users) {
      mapping[user.id] = user.name;
    }
    return mapping;
  }

  async saveMessage(
    channelId: string,
    message: MessageRecord,
    channelName?: string,
    userName?: string
  ): Promise<void> {
    // Use transaction for atomic operations
    this.db.transaction(() => {
      // Always ensure channel exists (even without name)
      this.db.upsertChannel(channelId, channelName);

      // Always ensure user exists
      if (message.userId === 'wolf-bot') {
        this.db.upsertUser('wolf-bot', 'Wolf', 'Wolf Bot', true);
      } else {
        this.db.upsertUser(message.userId, userName);
      }

      // Save the message
      this.db.saveMessage(
        channelId,
        message.userId,
        message.text,
        message.timestamp,
        message.threadTs
      );
    });
  }

  async fetchHistory(
    channelId: string,
    limit: number = 15,
    beforeTimestamp?: string
  ): Promise<MessageRecord[]> {
    const messages = this.db.getConversationHistory(channelId, limit, beforeTimestamp);

    return messages.map(msg => ({
      timestamp: msg.timestamp,
      userId: msg.user_id,
      userName: msg.user_name,
      text: msg.text,
      threadTs: msg.thread_ts
    }));
  }

  async searchMessages(options: {
    query?: string;
    channelIds?: string[];
    startDate?: Date;
    endDate?: Date;
    limit?: number;
  }): Promise<{ channelId: string; messages: MessageRecord[] }[]> {
    const { query, channelIds, startDate, endDate, limit = 100 } = options;

    if (query) {
      // Use full-text search
      const results = this.db.searchMessages(query, limit);

      // Group by channel
      const grouped: { [channelId: string]: MessageRecord[] } = {};
      for (const msg of results) {
        if (!grouped[msg.channel_id]) {
          grouped[msg.channel_id] = [];
        }
        grouped[msg.channel_id].push({
          timestamp: msg.timestamp,
          userId: msg.user_id,
          userName: msg.user_name,
          text: msg.text,
          threadTs: msg.thread_ts
        });
      }

      return Object.entries(grouped).map(([channelId, messages]) => ({
        channelId,
        messages
      }));
    } else {
      // Search without query term
      const results: { channelId: string; messages: MessageRecord[] }[] = [];
      const channelsToSearch = channelIds || (await this.getChannels());

      for (const channelId of channelsToSearch) {
        const messages = this.db.getMessages({
          channelId,
          limit,
          after: startDate ? String(startDate.getTime() / 1000) : undefined,
          before: endDate ? String(endDate.getTime() / 1000) : undefined
        });

        if (messages.length > 0) {
          results.push({
            channelId,
            messages: messages.map(msg => ({
              timestamp: msg.timestamp,
              userId: msg.user_id,
              text: msg.text,
              threadTs: msg.thread_ts
            }))
          });
        }
      }

      return results;
    }
  }

  async getChannels(): Promise<string[]> {
    const channels = this.db.getAllChannels();
    return channels.map(c => c.id);
  }

  async getUsers(): Promise<string[]> {
    const users = this.db.getRawDb()
      .prepare('SELECT DISTINCT id FROM users ORDER BY name')
      .all() as Array<{ id: string }>;
    return users.map(u => u.id);
  }

  async getChannelStats(channelId: string): Promise<{
    totalMessages: number;
    dateRange: { start: string; end: string } | null;
    totalDays: number;
  }> {
    const stats = this.db.getChannelStats(channelId);

    if (!stats || stats.total_messages === 0) {
      return {
        totalMessages: 0,
        dateRange: null,
        totalDays: 0
      };
    }

    // Calculate days between first and last message
    const firstDate = new Date(parseFloat(stats.first_message) * 1000);
    const lastDate = new Date(parseFloat(stats.last_message) * 1000);
    const daysDiff = Math.ceil((lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    return {
      totalMessages: stats.total_messages,
      dateRange: {
        start: this.getDateFromTimestamp(stats.first_message),
        end: this.getDateFromTimestamp(stats.last_message)
      },
      totalDays: daysDiff
    };
  }

  // New SQLite-specific features
  async getTopUsers(channelId?: string, limit: number = 10): Promise<Array<{ userId: string; userName: string; messageCount: number }>> {
    let query = `
      SELECT
        u.id as userId,
        u.name as userName,
        COUNT(m.id) as messageCount
      FROM messages m
      JOIN users u ON m.user_id = u.id
      WHERE u.is_bot = 0
    `;

    const params: any[] = [];
    if (channelId) {
      query += ' AND m.channel_id = ?';
      params.push(channelId);
    }

    query += `
      GROUP BY u.id
      ORDER BY messageCount DESC
      LIMIT ?
    `;
    params.push(limit);

    const stmt = this.db.getRawDb().prepare(query);
    return stmt.all(...params) as Array<{ userId: string; userName: string; messageCount: number }>;
  }

  async getMessagesByHour(channelId?: string): Promise<Array<{ hour: number; count: number }>> {
    let query = `
      SELECT
        CAST(strftime('%H', datetime(CAST(timestamp AS REAL), 'unixepoch')) AS INTEGER) as hour,
        COUNT(*) as count
      FROM messages
    `;

    const params: any[] = [];
    if (channelId) {
      query += ' WHERE channel_id = ?';
      params.push(channelId);
    }

    query += ' GROUP BY hour ORDER BY hour';

    const stmt = this.db.getRawDb().prepare(query);
    return stmt.all(...params) as Array<{ hour: number; count: number }>;
  }

  async backup(backupPath?: string): Promise<void> {
    const path = backupPath || `./slack_data/backup_${Date.now()}.db`;
    await this.db.backup(path);
  }

  // Permission management (for future use)
  async grantPermission(userId: string, permission: string, channelId?: string, grantedBy?: string): Promise<void> {
    this.db.grantPermission(userId, permission, channelId, grantedBy);
  }

  async hasPermission(userId: string, permission: string, channelId?: string): Promise<boolean> {
    return this.db.hasPermission(userId, permission, channelId);
  }

  // Settings management (for future use)
  async setSetting(key: string, value: any): Promise<void> {
    this.db.setSetting(key, value);
  }

  async getSetting(key: string): Promise<any> {
    return this.db.getSetting(key);
  }

  private getDateFromTimestamp(timestamp: string): string {
    const date = new Date(parseFloat(timestamp) * 1000);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  close(): void {
    this.db.close();
  }
}