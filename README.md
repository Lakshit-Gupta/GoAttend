# Z Attendance Automation

An automated attendance marking system for educational institutions, built with Next.js and deployed on Vercel. The system automatically marks attendance by scanning QR codes and supports scheduled notifications via Email, Telegram, and AWS SNS.

## 🚀 Features

### Core Functionality
- **QR Code Attendance**: Scan QR codes to mark attendance for multiple users simultaneously
- **Real-time Status Tracking**: Live polling and status updates during batch attendance marking
- **Camera Selection**: Choose between front and rear cameras with localStorage persistence
- **Background Processing**: Uses Vercel's `waitUntil()` to process attendance asynchronously, ensuring QR code validity
- **Batch Processing**: Mark attendance for multiple students in one scan
- **Status Dashboard**: Real-time updates showing pending, success, failed, and already-marked statuses

### Notifications
- **Email Notifications**: Automated email alerts for upcoming classes via Nodemailer
- **Telegram Notifications**: Push notifications to Telegram with one-click bot setup
- **AWS SNS Integration**: SMS notifications via AWS SNS
- **Scheduled Cron Jobs**: Automatic notification system running every 3 seconds (production only)
- **Timetable Integration**: Fetches student timetables from CAMU API

### User Management
- **Clerk Authentication**: Secure user authentication and session management
- **CAMU Integration**: Validates and stores user credentials from CAMU system
- **Admin Dashboard**: Admin warmup functionality for Lambda cold start mitigation
- **User Profiles**: Store and manage student data, credentials, and preferences
- **Region Verification**: Ensures users are in allowed geographic regions

### Admin Features
- **Admin Warmup Button**: Preemptively warm up serverless functions
- **User Management**: Grant/revoke admin privileges
- **Database Management**: Prisma Studio access for database operations

## 🛠️ Tech Stack

### Frontend
- **Next.js 15.4.8** (App Router)
- **React 19.1.2**
- **TypeScript**
- **Tailwind CSS 4**
- **Radix UI** (Dialog, Label, Slot, Switch)
- **Lucide React** (Icons)
- **Barcode Detector API** for QR scanning

### Backend
- **Next.js API Routes**
- **Clerk** for authentication
- **Prisma ORM** with PostgreSQL
- **Axios** for HTTP requests
- **Node-cron** for scheduled tasks

### Infrastructure
- **Vercel** (Hosting & Serverless Functions)
- **PostgreSQL** (Neon/Supabase)
- **AWS SNS** (SMS notifications)
- **Prisma** with custom output path

### Dev Tools
- **ESLint**
- **Prisma Studio**
- **TypeScript**
- **Better SQLite3** (for data export/import scripts)

## 📦 Installation

### Prerequisites
- Node.js 20+ 
- PostgreSQL database
- Clerk account
- AWS account (for SNS)
- Telegram Bot Token (optional)

### Setup

1. **Clone the repository**
```bash
git clone <repository-url>
cd app
```

2. **Install dependencies**
```bash
npm install
```

3. **Environment Variables**

Create a `.env` file in the root directory:

```env
# Database
DATABASE_URL="postgresql://user:password@host:port/database?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://user:password@host:port/database?sslmode=require"

# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."
NEXT_PUBLIC_CLERK_SIGN_IN_URL="/sign-in"
NEXT_PUBLIC_CLERK_SIGN_UP_URL="/sign-up"

# CAMU API
CAMU_API_URL="https://your-institution.camu.in"
CAMU_LOGIN_URL="https://your-institution.camu.in/api/Login/ValidateLogin"
CAMU_STUDENT_PROG_URL="https://your-institution.camu.in/api/studentprog/getStudProg"
CAMU_TIMETABLE_URL="https://your-institution.camu.in/api/Timetable/get"
CAMU_ATTENDANCE_URL="https://your-institution.camu.in/api/Attendances/getAllByStu"
CAMU_MARK_ATTENDANCE_URL="https://your-institution.camu.in/api/Attendances/Save"

# AWS SNS (for SMS notifications)
AWS_REGION="ap-south-1"
AWS_SNS_ACCESS_KEY_ID="your-access-key"
AWS_SNS_SECRET_ACCESS_KEY="your-secret-key"
AWS_SNS_TOPIC_ARN="arn:aws:sns:ap-south-1:123456789:notifications"

# Telegram Bot
TELEGRAM_BOT_TOKEN="123456789:ABC..."
TELEGRAM_BOT_USERNAME="@z_attend_bot"

# Email Notifications (Nodemailer)
EMAIL_HOST="smtp.gmail.com"
EMAIL_PORT="587"
EMAIL_USER="your-email@gmail.com"
EMAIL_PASSWORD="your-app-password"
EMAIL_FROM="Attendance System <your-email@gmail.com>"

# Region Verification (optional)
ALLOWED_REGION="YourCity"

# Backend API (for distributed deployments)
NEXT_PUBLIC_API_URL="http://localhost:3000"
```

4. **Database Setup**
```bash
# Generate Prisma Client
npx prisma generate

# Push schema to database
npx prisma db push

# Open Prisma Studio (optional)
npx prisma studio
```

5. **Run Development Server**
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to see the application.

## 📁 Project Structure

```
app/
├── prisma/
│   └── schema.prisma              # Database schema
├── public/                        # Static assets
├── scripts/                       # Utility scripts
│   ├── check-admins.ts           # List admin users
│   ├── set-admin.ts              # Grant admin privileges
│   ├── export-data.ts            # Export DB to JSON
│   ├── import-data.ts            # Import JSON to DB
│   └── test-timetable-api.ts     # Test CAMU API
├── src/
│   ├── app/
│   │   ├── (auth)/               # Auth routes
│   │   │   ├── sign-in/
│   │   │   └── sign-up/
│   │   ├── api/                  # API routes
│   │   │   ├── attendance-status/[batchId]/  # Status polling
│   │   │   ├── camu-credentials/             # Validate CAMU login
│   │   │   ├── mark-attendance/              # Mark attendance
│   │   │   ├── region-check/                 # Verify location
│   │   │   ├── toggle-attendance-automation/ # Enable/disable automation
│   │   │   ├── toggle-notification/          # Enable/disable notifications
│   │   │   ├── user/telegram/                # Telegram settings
│   │   │   ├── warmup/                       # Lambda warmup
│   │   │   └── webhooks/wa-sync/             # WhatsApp webhook
│   │   ├── layout.tsx
│   │   ├── page.tsx              # Home page
│   │   └── globals.css
│   ├── components/
│   │   ├── AdminWarmupButton.tsx
│   │   ├── QrScanButton.tsx      # QR scanner with camera selection
│   │   ├── SignOutButton.tsx
│   │   ├── TelegramSettings.tsx  # Telegram notification setup
│   │   ├── UserDetail.tsx        # Display user info
│   │   ├── UserForm.tsx          # CAMU credentials + automation toggle
│   │   └── ui/                   # Shadcn UI components
│   ├── cron/
│   │   ├── notificationCron.ts   # Scheduled notification dispatcher
│   │   └── refreshCookies.ts     # Cookie refresh cron
│   ├── lib/
│   │   ├── handleSendNotifications.ts  # Notification logic
│   │   ├── markAttendanceForUser.ts    # Attendance marking logic
│   │   ├── prisma.ts                   # Prisma client
│   │   ├── qrCache.ts                  # QR code caching
│   │   ├── sns.ts                      # AWS SNS client
│   │   └── utils.ts                    # Utility functions
│   └── middleware.ts             # Clerk middleware
├── docs/
│   └── TIMETABLE_API_FIX.md      # Timetable API documentation
├── changes.md                     # Change log
├── package.json
├── tsconfig.json
├── vercel.json                    # Vercel configuration
└── README.md
```

## 🗄️ Database Schema

### User
- Clerk authentication integration
- CAMU credentials (encrypted)
- Student data and cookies
- Admin privileges
- Automation settings
- Telegram chat ID and preferences

### AttendanceLog
- Batch attendance tracking
- Real-time status updates (pending, success, failed, already_marked)
- User association and error logging

### Notification
- Scheduled notification queue
- Message content and delivery type
- Send status tracking

## 🔄 Scripts

```bash
# Development
npm run dev              # Start dev server
npm run dev:turbo        # Start with Turbo mode
npm run build            # Build for production
npm run start            # Start production server
npm run lint             # Run ESLint

# Database
npx prisma studio        # Open Prisma Studio
npx prisma generate      # Generate Prisma Client
npx prisma db push       # Push schema to DB

# Utility Scripts
npx tsx scripts/check-admins.ts           # List all admins
npx tsx scripts/set-admin.ts <email>      # Make user admin
npx tsx scripts/export-data.ts            # Export DB to JSON
npx tsx scripts/import-data.ts            # Import JSON to DB
npx tsx scripts/test-timetable-api.ts     # Test CAMU timetable API
```

## 🚀 Deployment

### Vercel Deployment

1. **Connect to Vercel**
```bash
vercel
```

2. **Set Environment Variables**
   - Add all environment variables in Vercel dashboard
   - Ensure `DATABASE_URL` and `DATABASE_URL_UNPOOLED` are set

3. **Configure vercel.json**
```json
{
  "regions": ["sin1"],
  "functions": {
    "src/app/api/**/*.ts": {
      "maxDuration": 60
    }
  }
}
```

4. **Deploy**
```bash
vercel --prod
```

### Post-Deployment
- Run database migrations
- Test API endpoints
- Verify cron jobs are running
- Set up Telegram bot webhook (if using)

## 🔐 Security Notes

- Clerk handles all authentication
- CAMU credentials are stored securely
- Admin routes are protected
- Region checking prevents unauthorized access
- Cookies are refreshed periodically
- Environment variables must be kept secure

## 📱 Telegram Bot Setup

1. Create bot with [@BotFather](https://t.me/BotFather)
2. Set `TELEGRAM_BOT_TOKEN` in environment variables
3. Users click the link in [TelegramSettings.tsx](https://t.me/z_attend_bot)
4. Bot responds with Chat ID
5. Users paste Chat ID in settings and enable notifications

## 📊 Monitoring

- Vercel Analytics for performance
- Console logs for debugging
- Prisma Studio for database inspection
- Status API for real-time attendance tracking

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

Private project - All rights reserved

## 📞 Support

For issues or questions, please open an issue in the repository or contact the maintainer.

---

Built with ❤️ using Next.js, Prisma, and Clerk
