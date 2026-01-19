const makeWASocket = require('@whiskeysockets/baileys').default;
const { DisconnectReason, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const ADMIN_NUMBER = process.env.ADMIN_WHATSAPP_NUMBER;
const DATA_FILE = path.join(__dirname, 'join_reminder_data.json');

let sock;
let isReady = false;

// Tracking các thông báo đã gửi (reset mỗi ngày)
let sentNotifications = {
    date: new Date().toDateString(),
    events: new Set() // Lưu dạng "3-Nguyen Van A-birthday" hoặc "1-Tran Thi B-anniversary"
};

// Kiểm tra và reset tracking nếu sang ngày mới
function checkAndResetTracking() {
    const today = new Date().toDateString();
    if (sentNotifications.date !== today) {
        console.log('🔄 Sang ngày mới, reset tracking thông báo');
        sentNotifications = {
            date: today,
            events: new Set()
        };
    }
}

// Load dữ liệu nhân viên
function loadEmployeeData() {
    try {
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('❌ Lỗi đọc file dữ liệu:', error.message);
        return {};
    }
}

// Format số điện thoại WhatsApp
function formatPhoneNumber(number) {
    if (!number) return null;
    // Loại bỏ ký tự không phải số
    let cleaned = number.replace(/\D/g, '');
    // Thêm @s.whatsapp.net
    return cleaned + '@s.whatsapp.net';
}

// Gửi tin nhắn
async function sendMessage(to, message) {
    try {
        if (!isReady) {
            console.log('⏳ Bot chưa sẵn sàng, đợi kết nối...');
            return false;
        }
        
        const jid = formatPhoneNumber(to);
        if (!jid) {
            console.error('❌ Số điện thoại không hợp lệ:', to);
            return false;
        }

        await sock.sendMessage(jid, { text: message });
        console.log(`✅ Đã gửi tin nhắn đến ${to}`);
        return true;
    } catch (error) {
        console.error(`❌ Lỗi gửi tin nhắn đến ${to}:`, error.message);
        return false;
    }
}

// Kiểm tra sinh nhật và kỷ niệm cho số ngày cụ thể
function checkUpcomingEvents(daysAhead = 1) {
    const employees = loadEmployeeData();
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + daysAhead);
    
    const targetDay = String(targetDate.getDate()).padStart(2, '0');
    const targetMonth = String(targetDate.getMonth() + 1).padStart(2, '0');
    const targetDateStr = `${targetDay}-${targetMonth}`;
    
    const birthdays = [];
    const anniversaries = [];

    for (const [name, info] of Object.entries(employees)) {
        // Kiểm tra sinh nhật
        if (info.birthday) {
            const birthday = info.birthday.replace(/\//g, '-');
            if (birthday === targetDateStr) {
                birthdays.push({
                    name,
                    daysAhead,
                    message: info.birthday_message || null
                });
            }
        }

        // Kiểm tra kỷ niệm ngày vào công ty
        if (info.join_date) {
            const joinDate = new Date(info.join_date);
            const joinDay = String(joinDate.getDate()).padStart(2, '0');
            const joinMonth = String(joinDate.getMonth() + 1).padStart(2, '0');
            
            if (`${joinDay}-${joinMonth}` === targetDateStr) {
                const years = targetDate.getFullYear() - joinDate.getFullYear();
                anniversaries.push({
                    name,
                    years,
                    daysAhead,
                    message: info.join_date_message || null
                });
            }
        }
    }

    return { birthdays, anniversaries, daysAhead, targetDate };
}

// Gửi thông báo sinh nhật và kỷ niệm (kiểm tra 3 ngày, 2 ngày, 1 ngày)
async function sendReminders() {
    if (!isReady || !ADMIN_NUMBER) {
        console.log('⏳ Bot chưa sẵn sàng hoặc chưa cấu hình số admin');
        return;
    }

    // Kiểm tra và reset tracking nếu sang ngày mới
    checkAndResetTracking();

    console.log('🔍 Đang kiểm tra sự kiện trong 3 ngày tới...');
    
    // Kiểm tra cho 3 ngày, 2 ngày, và 1 ngày
    for (const days of [3, 2, 1]) {
        const { birthdays, anniversaries, targetDate } = checkUpcomingEvents(days);

        if (birthdays.length === 0 && anniversaries.length === 0) {
            console.log(`✅ Không có sự kiện nào sau ${days} ngày`);
            continue;
        }

        // Tạo tracking key cho mốc này
        const trackingKey = `${days}-${targetDate.toDateString()}`;
        
        // Kiểm tra xem đã gửi thông báo cho mốc này chưa
        if (sentNotifications.events.has(trackingKey)) {
            console.log(`⏭️ Đã gửi thông báo cho sự kiện sau ${days} ngày hôm nay, bỏ qua`);
            continue;
        }

        // Format ngày
        const dateStr = `${String(targetDate.getDate()).padStart(2, '0')}/${String(targetDate.getMonth() + 1).padStart(2, '0')}/${targetDate.getFullYear()}`;
        
        // Tạo tiêu đề dựa vào số ngày
        let timeText;
        if (days === 3) {
            timeText = 'sau 3 ngày';
        } else if (days === 2) {
            timeText = 'sau 2 ngày (ngày kia)';
        } else {
            timeText = 'ngày mai';
        }

        let message = `🔔 *THÔNG BÁO NHẮC LỊCH*\n\n`;
        message += `📅 Ngày ${dateStr} (${timeText}) có:\n\n`;

        if (birthdays.length > 0) {
            message += '🎂 *SINH NHẬT:*\n';
            birthdays.forEach(b => {
                message += `\n• *${b.name}*\n`;
                if (b.message) {
                    message += `  ${b.message}\n`;
                }
            });
            message += '\n';
        }

        if (anniversaries.length > 0) {
            message += '🎉 *KỶ NIỆM NGÀY VÀO CÔNG TY:*\n';
            anniversaries.forEach(a => {
                message += `\n• *${a.name}* - ${a.years} năm\n`;
                if (a.message) {
                    message += `  ${a.message}\n`;
                }
            });
            message += '\n';
        }

        message += '━'.repeat(30) + '\n';
        message += `_Nhắc trước ${days} ngày - Bot Nhắc Lịch_`;

        await sendMessage(ADMIN_NUMBER, message);
        
        // Đánh dấu đã gửi thông báo cho mốc này
        sentNotifications.events.add(trackingKey);
        console.log(`✅ Đã gửi thông báo cho sự kiện sau ${days} ngày`);
        
        // Delay 2 giây giữa các tin nhắn để tránh spam
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
}

// Khởi tạo WhatsApp connection
async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    sock = makeWASocket({
        auth: state,
        logger: require('pino')({ level: 'silent' }),
        browser: ['WhatsApp Reminder Bot', 'Chrome', '1.0.0'],
        syncFullHistory: false,
        defaultQueryTimeoutMs: undefined,
        keepAliveIntervalMs: 30000,
        markOnlineOnConnect: true
    });

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            console.log('\n📱 Quét mã QR bằng WhatsApp của bạn:');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            
            console.log('❌ Kết nối đóng.');
            console.log('   Lý do:', lastDisconnect?.error?.message || 'Không rõ');
            console.log('   Status code:', statusCode);
            console.log('   Kết nối lại:', shouldReconnect);
            
            if (shouldReconnect) {
                setTimeout(() => connectToWhatsApp(), 5000);
            } else {
                console.log('⚠️ Đã đăng xuất. Vui lòng chạy lại bot để quét QR mới.');
            }
            isReady = false;
        } else if (connection === 'open') {
            console.log('✅ Kết nối WhatsApp thành công!');
            console.log(`📞 Số admin: ${ADMIN_NUMBER}`);
            isReady = true;
            
            // Kiểm tra sự kiện ngay khi khởi động
            setTimeout(async () => {
                console.log('🔍 Kiểm tra sự kiện trong 3 ngày tới...');
                
                // Kiểm tra xem có sự kiện nào trong 3 ngày không
                let hasAnyEvent = false;
                for (const days of [1, 2, 3]) {
                    const { birthdays, anniversaries } = checkUpcomingEvents(days);
                    if (birthdays.length > 0 || anniversaries.length > 0) {
                        hasAnyEvent = true;
                        break;
                    }
                }
                
                if (hasAnyEvent) {
                    console.log('📢 Phát hiện sự kiện! Đang gửi thông báo...');
                    await sendReminders();
                } else {
                    console.log('✅ Không có sự kiện nào trong 3 ngày tới');
                    if (ADMIN_NUMBER) {
                        await sendMessage(ADMIN_NUMBER, 
                            '✅ *Bot WhatsApp đã khởi động thành công!*\n\n' +
                            '📅 Tôi sẽ tự động nhắc bạn về sinh nhật và kỷ niệm ngày vào công ty:\n' +
                            '• Kiểm tra mỗi ngày lúc 7:00 sáng\n' +
                            '• Thông báo trước 3 ngày, 2 ngày, và 1 ngày\n' +
                            '• Mỗi sự kiện chỉ thông báo 1 lần/ngày\n\n' +
                            '💬 *Lệnh có sẵn:*\n' +
                            '• `check` - Kiểm tra sự kiện trong 3 ngày tới\n' +
                            '• `test` - Gửi thông báo test\n' +
                            '• `help` - Hướng dẫn sử dụng'
                        );
                    }
                }
            }, 3000);
        }
    });

    sock.ev.on('creds.update', saveCreds);

    // Xử lý tin nhắn đến (chỉ từ admin)
    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;

        const from = msg.key.remoteJid;
        
        // Chỉ xử lý tin nhắn từ admin
        const adminJid = formatPhoneNumber(ADMIN_NUMBER);
        if (from !== adminJid) {
            console.log(`⚠️ Bỏ qua tin nhắn từ ${from} (không phải admin)`);
            return;
        }

        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
        console.log(`📩 Tin nhắn từ admin: ${text}`);

        // Lệnh check - kiểm tra sự kiện trong 3 ngày tới
        if (text.toLowerCase() === 'check') {
            let response = '📅 *Sự kiện trong 3 ngày tới:*\n\n';
            let hasEvents = false;
            
            for (const days of [1, 2, 3]) {
                const { birthdays, anniversaries, targetDate } = checkUpcomingEvents(days);
                
                if (birthdays.length > 0 || anniversaries.length > 0) {
                    hasEvents = true;
                    const dateStr = `${String(targetDate.getDate()).padStart(2, '0')}/${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
                    
                    let timeText = days === 1 ? 'Ngày mai' : days === 2 ? 'Ngày kia' : 'Sau 3 ngày';
                    response += `*${timeText} (${dateStr}):*\n`;
                    
                    if (birthdays.length > 0) {
                        response += '🎂 Sinh nhật: ';
                        response += birthdays.map(b => b.name).join(', ') + '\n';
                    }
                    if (anniversaries.length > 0) {
                        response += '🎉 Kỷ niệm: ';
                        response += anniversaries.map(a => `${a.name} (${a.years} năm)`).join(', ') + '\n';
                    }
                    response += '\n';
                }
            }
            
            if (!hasEvents) {
                response += 'Không có sự kiện nào trong 3 ngày tới.';
            }
            
            await sock.sendMessage(from, { text: response });
        }
        
        // Lệnh test - gửi thông báo test ngay lập tức
        else if (text.toLowerCase() === 'test') {
            console.log('🧪 Đang chạy test gửi thông báo...');
            await sendReminders();
            await sock.sendMessage(from, { text: '✅ Đã gửi thông báo test! Kiểm tra tin nhắn từ bot.' });
        }
        
        // Lệnh help - hướng dẫn sử dụng
        else if (text.toLowerCase() === 'help') {
            const helpText = `📖 *HƯỚNG DẪN SỬ DỤNG BOT*

*Các lệnh có sẵn:*

• \`check\` - Kiểm tra sự kiện trong 3 ngày tới
• \`test\` - Gửi thông báo test ngay lập tức
• \`help\` - Hiển thị hướng dẫn này

*Tính năng tự động:*
✅ Bot sẽ tự động gửi thông báo mỗi ngày lúc 7:00 sáng
✅ Nhắc sinh nhật trước 3 ngày, 2 ngày, và 1 ngày
✅ Nhắc kỷ niệm ngày vào công ty trước 3 ngày, 2 ngày, và 1 ngày
✅ Mỗi sự kiện chỉ được thông báo 1 lần mỗi ngày`;
            
            await sock.sendMessage(from, { text: helpText });
        }
    });
}

// Khởi động bot
async function start() {
    console.log('🚀 Đang khởi động WhatsApp Bot với Baileys...');
    
    if (!ADMIN_NUMBER) {
        console.error('❌ Chưa cấu hình ADMIN_WHATSAPP_NUMBER trong file .env');
        process.exit(1);
    }

    // Kết nối WhatsApp
    await connectToWhatsApp();

    // Lên lịch kiểm tra mỗi ngày lúc 7:00 sáng
    cron.schedule('0 7 * * *', () => {
        console.log('⏰ Chạy kiểm tra tự động lúc 7:00 sáng');
        sendReminders();
    }, {
        timezone: 'Asia/Ho_Chi_Minh'
    });

    console.log('✅ Đã thiết lập lịch kiểm tra tự động lúc 7:00 sáng mỗi ngày');
    
    // Test tự động sau 10 giây khi khởi động (tùy chọn - có thể bỏ comment)
    // setTimeout(() => {
    //     console.log('🧪 Chạy test tự động sau 10 giây...');
    //     sendReminders();
    // }, 10000);
}

// Xử lý tắt ứng dụng
process.on('SIGINT', () => {
    console.log('\n👋 Đang tắt bot...');
    process.exit(0);
});

// Chạy bot
start().catch(err => {
    console.error('❌ Lỗi khởi động:', err);
    process.exit(1);
});
