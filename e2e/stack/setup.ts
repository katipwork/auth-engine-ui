// Starts everything the browser tests need, and returns what stops it again.
import { settle, startAuthEngine } from './docker.js';
import { setupFlows } from './flows.js';

export default async function setup() {
  const stops: (() => Promise<unknown>)[] = [];
  const stop = async () => {
    await settle(stops.splice(0));
  };

  try {
    const engine = await startAuthEngine();
    stops.push(engine.stop);
    process.env['E2E_AUTH_ENGINE_URL'] = engine.url;
    process.env['E2E_MESSAGES_URL'] = engine.messagesUrl;
    await setupFlows(engine, (stopping) => stops.push(stopping));
    return stop;
  } catch (error) {
    await stop().catch(console.error);
    throw error;
  }
}
