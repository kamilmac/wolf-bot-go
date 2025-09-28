import { hostedMcpTool } from '@openai/agents';
import { Config } from '../types.js';

export function createMCPTools(config: Config) {
  if (!config.mcp) {
    console.log('[MCPTools] No MCP configuration found, skipping MCP tools');
    return [];
  }

  console.log('[MCPTools] Creating MCP tools for instore-monitoring');

  const instoreMonitoringTool = hostedMcpTool({
    serverLabel: 'instore-monitoring',
    serverUrl: config.mcp.serverUrl,
    headers: {
      'X-MCP-API-Key': config.mcp.apiToken,
    },
  });

  console.log('[MCPTools] Created hostedMcpTool for instore-monitoring');

  return [instoreMonitoringTool];
}