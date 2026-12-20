# SmartEC IoT Portal

ממשק ווב מודרני (Next.js + Supabase + Vercel) בעברית (RTL) ומותאם למובייל (PWA) שמתלבש **בצורה לא-פולשנית** מעל מערכת ThingsBoard הקיימת — **ללא שום שינוי** בחיישנים, ב-MQTT, ב-Rule Chain או בתהליך Make.

## מצב הדגמה vs מצב חי

- **מצב הדגמה (`NEXT_PUBLIC_DEMO_MODE=true` או בלי מפתחות Supabase):**
  עובד מיד עם נתוני הדגמה ריאליסטיים של 5 מוני חשמל חכמים, גרפים, התראות וניהול.
- **מצב חי (`NEXT_PUBLIC_DEMO_MODE=false` + מפתחות ב-`.env.local` / Vercel):**
  - התחברות משתמשים ב-Supabase Auth.
  - משיכת מונים וטלמטריה היסטורית **בקריאה בלבד** מתוך ThingsBoard REST API.
  - שיוך מונים ללקוחות אוטומטית לפי מייל (מה-Customer ש-Make יצר או מ-Server Attribute `email`).

## הפעלה מקומית

```bash
npm install
npm run dev
```

פתח בדפדפן: `http://localhost:3000`

## בדיקות ו-Build

```bash
npm run typecheck
npm test
npm run build
```

## חיבור ל-Supabase ו-ThingsBoard (מעבר מ-Demo ל-Live)

1. העתק את `.env.example` לקובץ `.env.local`.
2. צור פרויקט ב-Supabase והרץ את הקובץ `supabase/migrations/0001_init.sql` ב-SQL Editor.
3. ב-ThingsBoard צור משתמש API ייעודי (או הפק **API Key** דרך `Account -> Security -> API keys`).
4. מלא ב-`.env.local` (או בהגדרות Vercel) את המשתנים:
   - `NEXT_PUBLIC_DEMO_MODE=false`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `TB_BASE_URL=https://smart-power-meter.duckdns.org`
   - `TB_API_KEY=...` (או `TB_USERNAME` + `TB_PASSWORD`)
5. לאחר התחברות ראשונה לאפליקציה, הפוך את המשתמש שלך לאדמין ב-Supabase SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'YOUR_EMAIL';
   ```
6. היכנס למסך **ניהול ו-API** (`/admin`) ולחץ על **"סנכרן מ-ThingsBoard"**.

## אבחון ודיבוג

- `GET /api/health` מחזיר סטטוס חי של מצב האפליקציה, חיבור Supabase וחיבור ThingsBoard (בלי לחשוף סודות).
- כל הקריאות ל-ThingsBoard מרוכזות בקובץ אחד: `src/lib/tb/client.ts`.
- כל לוגיקת החישוב (הפרשי קוט״ש, איפוס מונה `100,000`, עלות בש״ח) נמצאת בקובץ טהור: `src/lib/telemetry/consumption.ts`.
