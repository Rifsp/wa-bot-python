const { TelegramBot } = require('node-telegram-bot-api');

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;

if (!TELEGRAM_TOKEN) {
    console.warn('TELEGRAM_TOKEN tidak diatur. Telegram bot tidak akan aktif.');
}

const phoneByMessageId = new Map();
let adminChatId = null;
let waClient = null;
let bot = null;

function init(client) {
    if (!TELEGRAM_TOKEN) {
        console.warn('Telegram: token tidak ada');
        return;
    }
    waClient = client;

    try {
        bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
        console.log('Telegram bot aktif');
    } catch (err) {
        console.error('Telegram: gagal inisialisasi:', err.message);
        return;
    }

    bot.onText(/\/start/, (msg) => {
        adminChatId = msg.chat.id;
        bot.sendMessage(adminChatId,
            'Bot Telegram siap.\n\n' +
            'Perintah:\n' +
            '/send 628xxx \n' +
            '(lalu ketik pesan di baris berikutnya)\n\n' +
            'Atau reply pesan notifikasi untuk balas via WhatsApp.'
        );
    });

    bot.onText(/^\/send (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const args = match[1].trim();
        const spaceIdx = args.indexOf(' ');
        if (spaceIdx === -1) {
            return bot.sendMessage(chatId, 'Format: /send 628xxx pesan');
        }
        const number = args.slice(0, spaceIdx).replace(/[+\s-]/g, '');
        const text = args.slice(spaceIdx + 1).trim();
        if (!number || !text) {
            return bot.sendMessage(chatId, 'Format: /send 628xxx pesan');
        }
        try {
            const chatId_wa = number.includes('@c.us') ? number : `${number}@c.us`;
            await waClient.sendMessage(chatId_wa, text);
            bot.sendMessage(chatId, '✓ Pesan terkirim');
        } catch (err) {
            bot.sendMessage(chatId, '✗ Gagal: ' + err.message);
        }
    });

    bot.on('message', async (msg) => {
        if (!msg.text || msg.text.startsWith('/')) return;
        if (msg.chat.id !== adminChatId) return;

        const replied = msg.reply_to_message;
        if (!replied) {
            return bot.sendMessage(msg.chat.id, 'Reply pesan notifikasi untuk membalas, atau gunakan /send');
        }

        const phone = phoneByMessageId.get(replied.message_id);
        if (!phone) {
            return bot.sendMessage(msg.chat.id, 'Tidak ada nomor tujuan di pesan yang di-reply');
        }

        try {
            const chatId_wa = phone.includes('@c.us') ? phone : `${phone}@c.us`;
            await waClient.sendMessage(chatId_wa, msg.text);
            bot.sendMessage(msg.chat.id, `✓ Balasan terkirim ke ${phone}`);
        } catch (err) {
            bot.sendMessage(msg.chat.id, '✗ Gagal: ' + err.message);
        }
    });

    bot.on('polling_error', (err) => {
        console.error('Telegram polling error:', err.message);
    });

}

async function notifyAdmin(number, message) {
    if (!bot) throw new Error('Telegram bot tidak aktif. Periksa TELEGRAM_TOKEN.');
    if (!adminChatId) throw new Error('Admin belum kirim /start ke bot Telegram');
    try {
        const sent = await bot.sendMessage(adminChatId,
            `📩 Dari ${number}:\n${message}`
        );
        phoneByMessageId.set(sent.message_id, number);
    } catch (err) {
        console.error('Gagal kirim notifikasi Telegram:', err.message);
    }
}

module.exports = { init, notifyAdmin };
