import { sendJson } from './_lib/http.js';
import { addContentItem, deleteContentItem, getAllContent } from './_lib/store.js';

async function sendTelegramReply(chatId, text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;

  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true
    }),
    signal: AbortSignal.timeout(4000)
  }).catch((err) => console.error('Telegram reply failed:', err.message));
}

function parsePipeArgs(rawText) {
  return rawText
    .replace(/^\/\w+\s*/, '')
    .split('|')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return sendJson(res, 200, {
      service: 'SLG Telegram Bot Assistant Webhook',
      configured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.ADMIN_CHAT_ID)
    });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  // Optional webhook secret validation
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (expectedSecret) {
    const incomingSecret = req.headers['x-telegram-bot-api-secret-token'];
    if (incomingSecret !== expectedSecret) {
      return sendJson(res, 403, { error: 'Invalid Telegram secret token' });
    }
  }

  const update = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const message = update?.message;

  if (!message || !message.text) {
    return sendJson(res, 200, { ok: true, ignored: true });
  }

  const chatId = String(message.chat?.id || '');
  const adminChatId = String(process.env.ADMIN_CHAT_ID || '').trim();

  if (!adminChatId || chatId !== adminChatId) {
    await sendTelegramReply(
      chatId,
      '⛔ <b>SLG Security Guard:</b> Unauthorized Chat ID. Admin commands are restricted.'
    );
    return sendJson(res, 200, { ok: true, authorized: false });
  }

  const text = message.text.trim();
  const command = text.split(/\s+/)[0].toLowerCase().split('@')[0];

  try {
    if (command === '/start' || command === '/help') {
      await sendTelegramReply(
        chatId,
        [
          '🏛 <b>SLG Global Markets — Admin Command Assistant</b>',
          '',
          'Use pipe <code>|</code> delimiters to publish live to the website:',
          '',
          '📰 <b>Publish Article:</b>',
          '<code>/article Title | Category | Article content body</code>',
          '',
          '📊 <b>Share Market Strategy:</b>',
          '<code>/strategy Title | Pair | Bias | Execution notes & levels</code>',
          '',
          '🧠 <b>Post Event Quiz:</b>',
          '<code>/quiz Question | Opt1, Opt2, Opt3 | CorrectNumber(1-3) | Explanation</code>',
          '',
          '🎥 <b>Announce Zoom Seminar:</b>',
          '<code>/seminar Title | Date & Time UTC | https://zoom.us/j/... | Brief agenda</code>',
          '',
          '📋 <b>Manage Content:</b>',
          '<code>/list</code> — View recent item IDs',
          '<code>/delete item_id</code> — Remove an entry'
        ].join('\n')
      );
    } else if (command === '/article') {
      const [title, category, body] = parsePipeArgs(text);
      if (!title || !body) {
        await sendTelegramReply(chatId, '⚠️ Format: <code>/article Title | Category | Body</code>');
      } else {
        const { item } = await addContentItem('articles', {
          type: 'article',
          title,
          category: category || 'Macro Briefing',
          body,
          author: 'SLG Desk (via Telegram)'
        });
        await sendTelegramReply(chatId, `✅ Article published live!\nID: <code>${item.id}</code>`);
      }
    } else if (command === '/strategy') {
      const [title, pair, bias, notes] = parsePipeArgs(text);
      if (!title || !notes) {
        await sendTelegramReply(
          chatId,
          '⚠️ Format: <code>/strategy Title | Pair | Bias | Execution Notes</code>'
        );
      } else {
        const { item } = await addContentItem('strategies', {
          type: 'strategy',
          title,
          pair: pair || 'MULTI-ASSET',
          bias: bias || 'SMC Institutional',
          notes
        });
        await sendTelegramReply(chatId, `✅ Strategy live on Terminal!\nID: <code>${item.id}</code>`);
      }
    } else if (command === '/quiz') {
      const [question, optionsRaw, correctRaw, explanation] = parsePipeArgs(text);
      const options = (optionsRaw || '').split(',').map((o) => o.trim()).filter(Boolean);
      const correctIndex = Math.max(0, (parseInt(correctRaw, 10) || 1) - 1);

      if (!question || options.length < 2) {
        await sendTelegramReply(
          chatId,
          '⚠️ Format: <code>/quiz Question | Opt1, Opt2, Opt3 | 2 | Explanation</code>'
        );
      } else {
        const { item } = await addContentItem('quizzes', {
          type: 'quiz',
          question,
          options,
          correctIndex: Math.min(correctIndex, options.length - 1),
          explanation: explanation || 'Verified by SLG Academy.'
        });
        await sendTelegramReply(chatId, `✅ Community Quiz posted!\nID: <code>${item.id}</code>`);
      }
    } else if (command === '/seminar') {
      const [title, schedule, zoomUrl, notes] = parsePipeArgs(text);
      if (!title || !schedule) {
        await sendTelegramReply(
          chatId,
          '⚠️ Format: <code>/seminar Title | Date UTC | Zoom URL | Notes</code>'
        );
      } else {
        const { item } = await addContentItem('seminars', {
          type: 'seminar',
          title,
          schedule,
          zoomUrl: zoomUrl || '',
          notes: notes || 'Live institutional desk briefing.'
        });
        await sendTelegramReply(chatId, `✅ Zoom Seminar announced!\nID: <code>${item.id}</code>`);
      }
    } else if (command === '/list') {
      const { data } = await getAllContent();
      const lines = ['📋 <b>Published SLG Items:</b>'];
      for (const bucket of ['articles', 'strategies', 'quizzes', 'seminars']) {
        lines.push(`\n<b>${bucket.toUpperCase()}:</b>`);
        if (data[bucket].length === 0) lines.push('  <i>None</i>');
        data[bucket].slice(0, 5).forEach((entry) => {
          lines.push(`  • <code>${entry.id}</code> — ${entry.title || entry.question}`);
        });
      }
      await sendTelegramReply(chatId, lines.join('\n'));
    } else if (command === '/delete') {
      const id = text.split(/\s+/)[1];
      if (!id) {
        await sendTelegramReply(chatId, '⚠️ Provide an ID: <code>/delete art-xyz</code>');
      } else {
        const removed = await deleteContentItem(id);
        await sendTelegramReply(
          chatId,
          removed ? `🗑 Removed <code>${id}</code>.` : `❌ ID <code>${id}</code> not found.`
        );
      }
    } else {
      await sendTelegramReply(chatId, '❓ Unknown command. Send /help for available commands.');
    }
  } catch (err) {
    await sendTelegramReply(chatId, `❌ Error: ${err.message}`);
  }

  return sendJson(res, 200, { ok: true });
}
