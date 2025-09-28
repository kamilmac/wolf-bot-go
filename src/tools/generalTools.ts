import { tool } from '@openai/agents';
import { z } from 'zod';

export function createGeneralTools() {
  const getDateTool = tool({
    name: 'get_current_date',
    description: 'Get the current date and time',
    parameters: z.object({}),
    execute: async () => {
      const date = new Date().toISOString();
      console.log(`[GeneralTool] get_current_date called, returning: ${date}`);
      return date;
    },
  });

  return [getDateTool];
}