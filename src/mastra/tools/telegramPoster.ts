import { createTool } from "@mastra/core/tools";
import type { IMastraLogger } from "@mastra/core/logger";
import { z } from "zod";

const sendToTelegram = async ({
  chatId,
  title,
  content,
  summary,
  sourceUrl,
  logger,
}: {
  chatId: string;
  title: string;
  content: string;
  summary: string;
  sourceUrl: string;
  logger?: IMastraLogger;
}) => {
  logger?.info("🔧 [TelegramPoster] Starting to send message to Telegram", { 
    chatId,
    title,
    sourceUrl 
  });

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    throw new Error("TELEGRAM_BOT_TOKEN environment variable is not set");
  }

  try {
    // Escape markdown special characters to avoid parse errors
    const escapeMarkdown = (text: string) => {
      return text.replace(/([*_\[\]()~`>#+=|{}.!-])/g, '\\$1');
    };
    
    // Format the message nicely for Telegram with escaped markdown
    const escapedTitle = escapeMarkdown(title);
    const escapedSummary = escapeMarkdown(summary);
    const escapedContent = escapeMarkdown(content.length > 3000 ? content.substring(0, 3000) + "..." : content);
    const escapedUrl = escapeMarkdown(sourceUrl);
    
    const messageText = `📰 *${escapedTitle}*

📝 *خلاصه:*
${escapedSummary}

📖 *محتوا:*
${escapedContent}

🔗 *منبع:* [اینجا کلیک کنید](${escapedUrl})

───────────────────
#محتوای_ترجمه_شده #فارسی`;

    const telegramApiUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
    
    const payload = {
      chat_id: chatId,
      text: messageText,
      parse_mode: "MarkdownV2",
      disable_web_page_preview: false,
    };

    logger?.info("📝 [TelegramPoster] Sending request to Telegram API", { 
      chatId,
      messageLength: messageText.length 
    });

    const response = await fetch(telegramApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.text();
      logger?.error("❌ [TelegramPoster] Telegram API error:", { 
        status: response.status,
        statusText: response.statusText,
        errorData 
      });
      throw new Error(`Telegram API error: ${response.status} ${response.statusText} - ${errorData}`);
    }

    const result = await response.json();
    
    // Check if Telegram API returned success
    if (!result.ok) {
      logger?.error("❌ [TelegramPoster] Telegram API returned error:", { 
        error: result.description,
        errorCode: result.error_code 
      });
      throw new Error(`Telegram API error: ${result.error_code} - ${result.description}`);
    }
    
    logger?.info("✅ [TelegramPoster] Message sent successfully to Telegram", { 
      messageId: result.result?.message_id,
      chatId: result.result?.chat?.id 
    });

    return {
      success: true,
      messageId: result.result?.message_id,
      chatId: result.result?.chat?.id,
      sentAt: new Date().toISOString(),
    };

  } catch (error) {
    logger?.error("❌ [TelegramPoster] Failed to send message:", { 
      error: error instanceof Error ? error.message : String(error) 
    });
    throw new Error(`Failed to send message to Telegram: ${error instanceof Error ? error.message : String(error)}`);
  }
};

export const telegramPosterTool = createTool({
  id: "telegram-poster-tool",
  description: "Posts translated Persian content to a Telegram channel or chat",
  inputSchema: z.object({
    chatId: z.string().describe("Telegram channel ID or chat ID (e.g., @channelname or -1001234567890)"),
    title: z.string().describe("The translated title of the content"),
    content: z.string().describe("The translated content to post"),
    summary: z.string().describe("A brief summary of the content"),
    sourceUrl: z.string().describe("The original source URL"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    messageId: z.number().optional(),
    chatId: z.union([z.string(), z.number()]).optional(),
    sentAt: z.string(),
  }),
  execute: async ({ context: { chatId, title, content, summary, sourceUrl }, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🔧 [TelegramPoster] Tool execution started", { chatId, title });
    
    const result = await sendToTelegram({ 
      chatId, 
      title, 
      content, 
      summary, 
      sourceUrl, 
      logger 
    });
    
    logger?.info("✅ [TelegramPoster] Tool execution completed successfully", { 
      messageId: result.messageId 
    });
    
    return result;
  },
});