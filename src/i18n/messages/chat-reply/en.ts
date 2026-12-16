import type { ChatReplyMessages } from "./de";

export const enChatReply: ChatReplyMessages = {
  button: "Suggest a reply (AI)",
  title: "Reply suggestions in your style",
  loading: "Writing suggestions …",
  use: "Use",
  again: "New suggestions",
  disclaimer: "AI suggestion – check and adjust. Nothing is sent until you press send yourself.",
  noConsentHint: "This client has not yet agreed to AI support in the chat. They give consent themselves in their app under Settings.",
  toSettings: "Go to chat settings",
  settings: {
    title: "AI reply suggestions in chat",
    text: "In a chat with a client, the AI suggests three replies written in your tone. You pick, edit and send them yourself.",
    notes: "The AI learns your style from your snippets, your style notes and your previous messages to clients who have consented. Only text is transferred; names and contact details are replaced by placeholders first. Photos, videos, files and voice messages are not transferred. Every client has to consent themselves. One suggestion counts once against your plan's AI quota.",
    accept: "I have read the notes. Chat texts of consenting clients are transferred pseudonymised to the AI service Anthropic (Claude, possibly processed in the USA); I review suggestions myself before sending.",
    trial: "This AI feature is locked during the trial (cost protection). It becomes available once you subscribe to a plan that includes it.",
    styleLabel: "Your style notes",
    styleHint: "For example form of address, length, emojis or favourite phrases. Only applies to your own suggestions.",
    stylePlaceholder: "Casual and short, emojis only now and then. I often end with “You've got this!”",
  },
  consent: {
    title: "AI support in chat",
    text: "Your coach uses AI suggestions for chat replies. For this, the latest text messages between you are transferred to the AI service without names or contact details. Your coach reads every reply before sending it.",
    accept: "I consent to the latest text messages between me and my coach being transferred pseudonymised to the AI service Anthropic (Claude) so that my coach is shown reply suggestions. I can withdraw at any time under “Consents”.",
    granted: "You have consented. You can withdraw at any time below under “Consents”.",
  },
  errors: {
    unavailable: "AI reply suggestions are not available for your organisation.",
    orgDisabled: "AI reply suggestions are not activated yet. Owners or admins activate them in the chat settings.",
    noConsent: "This client has not yet agreed to AI support in the chat.",
    noClientMessage: "There is no message from the client to reply to yet.",
    prohibited: "The conversation touches on medical topics, medication or substances. There are no AI suggestions for this, please reply yourself.",
    quota: "Your plan's AI quota for this month has been used up.",
    refused: "No suggestions could be created for this conversation.",
    provider: "The AI service is not reachable right now. Please try again in a moment.",
  },
};
