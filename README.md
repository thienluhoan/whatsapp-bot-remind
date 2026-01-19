# WhatsApp Reminder Bot

A lightweight WhatsApp bot that automatically sends reminders for employee birthdays and work anniversaries using the Baileys library.

## Features

- 🎂 **Birthday Reminders**: Automatic notifications for upcoming birthdays
- 🎉 **Work Anniversary Reminders**: Track and celebrate employee milestones
- ⏰ **Smart Scheduling**: Sends reminders 3 days, 2 days, and 1 day before each event
- 🔒 **Anti-Spam Protection**: Each event is notified only once per day
- 🐳 **Docker Support**: Easy deployment with Docker Compose
- 💬 **Interactive Commands**: Check events, run tests, and get help via chat

## Quick Start

### Prerequisites

- Node.js 16+ (or Docker)
- WhatsApp account

### Installation

1. Clone the repository:
```bash
git clone <your-repo-url>
cd Whatsapp-chatbot
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file:
```bash
ADMIN_WHATSAPP_NUMBER=84xxxxxxxxx
```

4. Add employee data to `join_reminder_data.json`:
```json
{
  "John Doe": {
    "email": "john@example.com",
    "gender": "Male",
    "region": "Ha Noi",
    "join_date": "2020-01-15",
    "birthday": "15-03"
  }
}
```

5. Run the bot:
```bash
npm start
```

6. Scan the QR code with your WhatsApp to authenticate

## Docker Deployment

```bash
# Build and run with Docker Compose
docker-compose up -d

# View logs
docker-compose logs -f
```

## Bot Commands

Send these commands to the bot via WhatsApp:

- `check` - View upcoming events in the next 3 days
- `test` - Send a test notification immediately
- `help` - Display help information

## How It Works

- **Daily Check**: The bot runs automatically at **7:00 AM** every day (Asia/Ho_Chi_Minh timezone)
- **Reminder Schedule**: 
  - 3 days before the event
  - 2 days before the event
  - 1 day before the event
- **Data Format**:
  - Birthday: `DD-MM` format (e.g., "15-03")
  - Join Date: `YYYY-MM-DD` format (e.g., "2020-01-15")

## Technologies

- [@whiskeysockets/baileys](https://github.com/WhiskeySockets/Baileys) - WhatsApp Web API
- [node-cron](https://github.com/node-cron/node-cron) - Task scheduling
- [Docker](https://www.docker.com/) - Containerization

## License

MIT
