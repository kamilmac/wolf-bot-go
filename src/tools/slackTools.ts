import { tool } from '@openai/agents';
import { z } from 'zod';
import { SlackDB } from '../slackDBSqlite.js';

export function createSlackTools(slackDB: SlackDB) {
  const searchSlackTool = tool({
    name: 'search_slack_history',
    description: 'Search Slack message history. Can search by channel name, date range (e.g., "last week", "past 7 days"), and keywords. Use this when users ask about past conversations or want to find specific messages.',
    parameters: z.object({
      query: z.string().nullable().default(null).describe('Search term or phrase to look for in messages'),
      channelIds: z.array(z.string()).nullable().default(null).describe('Channel IDs to search in (e.g., ["C1234567890"]). Leave empty to search all.'),
      daysBack: z.number().default(7).describe('Number of days back to search (e.g., 7 for last week)'),
    }),
    execute: async (input) => {
      try {
        console.log('[SlackTool] search_slack_history called with:', {
          query: input.query,
          channelIds: input.channelIds,
          daysBack: input.daysBack
        });

        // Calculate date range
        const endDate = new Date();
        const startDate = new Date();
        if (input.daysBack) {
          startDate.setDate(startDate.getDate() - input.daysBack);
        }

        console.log(`[SlackTool] Searching from ${startDate.toISOString()} to ${endDate.toISOString()}`);

        // Perform search
        const results = await slackDB.searchMessages({
          query: input.query || undefined,
          channelIds: input.channelIds || undefined,
          startDate: startDate,
          endDate: endDate,
          limit: 50,
        });

        const totalMessages = results.reduce((acc, r) => acc + r.messages.length, 0);
        console.log(`[SlackTool] Found ${totalMessages} messages across ${results.length} channels`);

        if (results.length === 0) {
          return 'No messages found matching your search criteria.';
        }

        // Format results
        let response = `Found ${totalMessages} messages:\n\n`;

        // Get name mappings for better display
        const channelMappings = await slackDB.getAllChannelMappings();
        const userMappings = await slackDB.getAllUserMappings();

        for (const channelResult of results) {
          const channelName = channelMappings[channelResult.channelId];
          const channelDisplay = channelName ? `#${channelName}` : channelResult.channelId;
          response += `**Channel: ${channelDisplay}**\n`;
          for (const msg of channelResult.messages.slice(0, 10)) { // Limit to 10 per channel
            const date = new Date(parseFloat(msg.timestamp) * 1000);
            const userName = userMappings[msg.userId] || msg.userId;
            response += `• [${date.toLocaleString()}] ${userName}: ${msg.text}\n`;
          }
          response += '\n';
        }

        return response;
      } catch (error) {
        console.error('[SlackTool] search_slack_history error:', error);
        return 'Failed to search Slack history.';
      }
    },
  });

  const getChannelStatsTool = tool({
    name: 'get_channel_stats',
    description: 'Get statistics about a Slack channel (message count, date range, etc.)',
    parameters: z.object({
      channelId: z.string().describe('Channel ID to get stats for'),
    }),
    execute: async (input) => {
      try {
        console.log(`[SlackTool] get_channel_stats called for channel: ${input.channelId}`);

        const stats = await slackDB.getChannelStats(input.channelId);

        console.log(`[SlackTool] Stats for ${input.channelId}:`, {
          totalMessages: stats.totalMessages,
          totalDays: stats.totalDays,
          dateRange: stats.dateRange
        });

        const channelName = await slackDB.getChannelName(input.channelId);
        const channelDisplay = channelName ? `#${channelName}` : input.channelId;

        if (stats.totalMessages === 0) {
          return `No data available for channel ${channelDisplay}`;
        }

        return `Channel ${channelDisplay} Statistics:
• Total messages: ${stats.totalMessages}
• Days tracked: ${stats.totalDays}
• Date range: ${stats.dateRange?.start} to ${stats.dateRange?.end}
• Average messages per day: ${Math.round(stats.totalMessages / stats.totalDays)}`;
      } catch (error) {
        console.error(`[SlackTool] get_channel_stats error for channel ${input.channelId}:`, error);
        return `Failed to get stats for channel ${input.channelId}`;
      }
    },
  });

  const listChannelsTool = tool({
    name: 'list_available_channels',
    description: 'List all channels that have message history stored',
    parameters: z.object({}),
    execute: async () => {
      try {
        console.log('[SlackTool] list_available_channels called');

        const channels = await slackDB.getChannels();

        console.log(`[SlackTool] Found ${channels.length} channels with history`);

        if (channels.length === 0) {
          return 'No channels with stored history found.';
        }

        // Get channel name mappings for better display
        const channelMappings = await slackDB.getAllChannelMappings();
        const channelList = channels.map(channelId => {
          const channelName = channelMappings[channelId];
          return channelName ? `• #${channelName} (${channelId})` : `• ${channelId}`;
        });

        return `Available channels with history:\n${channelList.join('\n')}`;
      } catch (error) {
        console.error('[SlackTool] list_available_channels error:', error);
        return 'Failed to list available channels.';
      }
    },
  });

  const listUsersTool = tool({
    name: 'list_available_users',
    description: 'List all users that have message history stored',
    parameters: z.object({}),
    execute: async () => {
      try {
        console.log('[SlackTool] list_available_users called');

        const users = await slackDB.getUsers();

        console.log(`[SlackTool] Found ${users.length} users with history`);

        if (users.length === 0) {
          return 'No users with stored history found.';
        }

        // Get user name mappings for better display
        const userMappings = await slackDB.getAllUserMappings();
        const userList = users.map(userId => {
          const userName = userMappings[userId];
          if (userId === 'wolf-bot') {
            return `• Wolf (bot)`;
          }
          return userName ? `• ${userName} (${userId})` : `• ${userId}`;
        });

        return `Available users with history:\n${userList.join('\n')}`;
      } catch (error) {
        console.error('[SlackTool] list_available_users error:', error);
        return 'Failed to list available users.';
      }
    },
  });

  const findChannelsTool = tool({
    name: 'find_channels',
    description: 'Find channels matching a pattern (prefix, suffix, or contains) and optionally get recent messages from each',
    parameters: z.object({
      pattern: z.string().describe('Pattern to match channel names (e.g., "customers-" for prefix)'),
      matchType: z.enum(['prefix', 'suffix', 'contains']).default('contains').describe('How to match the pattern'),
      getRecentMessages: z.boolean().default(false).describe('Whether to fetch recent messages from matched channels'),
      messageCount: z.number().default(4).describe('Number of recent messages to fetch per channel (if getRecentMessages is true)'),
    }),
    execute: async (input) => {
      try {
        console.log('[SlackTool] find_channels called with:', input);

        // Get all channels with their names
        const channels = await slackDB.getChannels();
        const channelMappings = await slackDB.getAllChannelMappings();
        const userMappings = await slackDB.getAllUserMappings();

        // Filter channels based on pattern
        const matchedChannels: Array<{ id: string; name: string }> = [];

        for (const channelId of channels) {
          const channelName = channelMappings[channelId] || channelId;

          let matches = false;
          switch (input.matchType) {
            case 'prefix':
              matches = channelName.startsWith(input.pattern);
              break;
            case 'suffix':
              matches = channelName.endsWith(input.pattern);
              break;
            case 'contains':
              matches = channelName.includes(input.pattern);
              break;
          }

          if (matches) {
            matchedChannels.push({ id: channelId, name: channelName });
          }
        }

        console.log(`[SlackTool] Found ${matchedChannels.length} channels matching pattern "${input.pattern}"`);

        if (matchedChannels.length === 0) {
          return `No channels found matching pattern "${input.pattern}" (${input.matchType})`;
        }

        let response = `Found ${matchedChannels.length} channels matching "${input.pattern}":\n\n`;

        // If requested, get recent messages from each channel
        if (input.getRecentMessages) {
          for (const channel of matchedChannels) {
            response += `**#${channel.name}**\n`;

            try {
              const messages = await slackDB.fetchHistory(channel.id, input.messageCount);

              if (messages.length === 0) {
                response += `  No recent messages\n`;
              } else {
                // Show messages in chronological order (oldest first)
                const sortedMessages = messages.reverse();
                for (const msg of sortedMessages) {
                  const date = new Date(parseFloat(msg.timestamp) * 1000);
                  const userName = msg.userName || userMappings[msg.userId] || msg.userId;
                  const timeStr = date.toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  });
                  response += `  • [${timeStr}] ${userName}: ${msg.text}\n`;
                }
              }
            } catch (error) {
              console.error(`[SlackTool] Error fetching messages for channel ${channel.id}:`, error);
              response += `  Error fetching messages\n`;
            }

            response += '\n';
          }
        } else {
          // Just list the channel names
          for (const channel of matchedChannels) {
            response += `• #${channel.name} (${channel.id})\n`;
          }
        }

        return response;
      } catch (error) {
        console.error('[SlackTool] find_channels error:', error);
        return 'Failed to find channels.';
      }
    },
  });

  return [searchSlackTool, getChannelStatsTool, listChannelsTool, listUsersTool, findChannelsTool];
}
