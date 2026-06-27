require('dotenv').config();

const { Client, LocalAuth } = require('whatsapp-web.js');
const express = require('express');
const QRCode = require('qrcode');
const telegram = require('./telegram');

const app = express();
app.use(express.json());

const client = new Client({
    authStrategy: new LocalAuth({ dataPath: './wa-sessions' }),
    puppeteer: {
        headless: true,
        executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

let lastQrDataUrl = null;

client.on('qr', async (qr) => {
    lastQrDataUrl = await QRCode.toDataURL(qr);
});

client.on('ready', () => {
    lastQrDataUrl = null;
    console.log('WhatsApp siap');
    telegram.init(client);
});

client.on('authenticated', () => {
    console.log('WhatsApp terautentikasi');
});

client.on('auth_failure', (msg) => {
    console.error('Gagal autentikasi:', msg);
});

client.on('disconnected', (reason) => {
    console.log('WhatsApp terputus:', reason);
});

async function isAuthenticated() {
    try {
        const state = await client.getState();
        return state === 'CONNECTED';
    } catch {
        return false;
    }
}

app.get('/', (req, res) => {
    res.json({ status: 'ok', message: 'WhatsApp API siap digunakan' });
});

app.get('/qr', async (req, res) => {
    try {
        if (await isAuthenticated()) {
            return res.json({ status: 'ok', message: 'WhatsApp sudah login' });
        }
        if (!lastQrDataUrl) {
            return res.status(503).json({ status: 'error', message: 'QR code belum tersedia, coba lagi' });
        }
        res.send(`<!DOCTYPE html><html><body style="display:flex;justify-content:center;align-items:center;height:100vh"><img src="${lastQrDataUrl}" alt="QR Code"/></body></html>`);
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/auth-status', async (req, res) => {
    const authed = await isAuthenticated();
    res.json({ authenticated: authed });
});

app.post('/send', async (req, res) => {
    try {
        if (!await isAuthenticated()) {
            return res.status(401).json({ status: 'error', message: 'WhatsApp belum login. Akses /qr untuk scan QR code' });
        }
        const { number, message } = req.body || {};
        if (!number || !message) {
            return res.status(400).json({ status: 'error', message: 'Parameter number dan message wajib diisi' });
        }
        let no = number.replace(/[+\s-]/g, '');
        if (no.startsWith('0')) {
            no = '62' + no.slice(1);
        }
        const chatId = no.includes('@c.us') ? no : `${no}@c.us`;
        await client.sendMessage(chatId, message);
        res.json({ status: 'ok', message: 'Pesan berhasil dikirim' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/notify-admin', async (req, res) => {
    try {
        const { number, message } = req.body || {};
        if (!number || !message) {
            return res.status(400).json({ status: 'error', message: 'Parameter number dan message wajib diisi' });
        }
        await telegram.notifyAdmin(number, message);
        res.json({ status: 'ok', message: 'Notifikasi terkirim ke Telegram' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server berjalan di port ${PORT}`);
    client.initialize();
});
