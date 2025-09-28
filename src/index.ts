import { loadConfig } from './config.js';
import { WolfBot } from './bot/wolfBot.js';

async function main() {
  try {
    console.log('Loading configuration...');
    const config = loadConfig();

    console.log('Starting Wolf bot...');
    const bot = new WolfBot(config);

    await bot.start();

    process.on('SIGINT', async () => {
      console.log('\nReceived SIGINT, shutting down gracefully...');
      await bot.stop();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      console.log('\nReceived SIGTERM, shutting down gracefully...');
      await bot.stop();
      process.exit(0);
    });
  } catch (error) {
    console.error('Failed to start Wolf bot:', error);
    process.exit(1);
  }
}

main();