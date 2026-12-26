// The words of a flow that signs a person in to another application, an OAuth2 Client.
import type { Language } from './messages.js';

export interface ClientFlowMessages {
  /** Under the heading of the first step, with the name of the application. */
  continueTo: (client: string) => string;
  /** The way out, which tells the application that the person did not sign in. */
  cancel: string;
}

export const clientFlowMessages: Record<Language, ClientFlowMessages> = {
  en: { continueTo: (client) => `to continue to ${client}`, cancel: 'Cancel' },
  th: { continueTo: (client) => `เพื่อไปต่อที่${client}`, cancel: 'ยกเลิก' },
};
