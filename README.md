# WorkTime – Personal Work Hours Tracker

A clean web application for tracking biometric office punches (both live 1-click punches and manual biometric timing entry), lunch exclusions, and your **96-hour / 11-working-day** target across devices via **Supabase**.

## Features

- **Live Punch + Manual Biometric Entry**: Record `Morning In`, `Lunch Out`, `Lunch In`, and `Day Out` live with one click, or switch to **Manual Entry** on the Dashboard to type exact biometric timings for any date.
- **Smart Daily Calculator**: Dynamically rebalances required daily working hours (`Remaining Hours / Remaining Working Days`) and estimates your expected `Day Out` time.
- **Holiday Rules**: Automatically treats Sundays, 2nd Saturdays, and 4th Saturdays as non-working days (customizable in Settings).
- **Cloud Sync (Supabase)**: Access your data anytime from any browser using your deployed web link. Attendance records and settings are protected by Row Level Security (RLS), with `localStorage` as an instant local cache.

## Quick Setup (Cloud Sync + Deployment)

### 1. Set up Supabase
1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy your **Project URL** and **Anon Public Key** from **Project Settings → API**.

### 2. Run Locally
```powershell
copy .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
npm.cmd install
npm.cmd run dev
```

### 3. Deploy to Vercel (or Netlify)
1. Push this repository to GitHub/GitLab.
2. Import the repo in Vercel and add the environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy and open the web link from any device—sign in with the same email to access all your stored attendance data.
