# EduGov Tanzania • The Shots Academy School Management System

**EduGov Tanzania** is a comprehensive, institutional-grade School Information and Management System (SMS/SIS) tailored specifically to the statutory, academic, and financial structures of the **Tanzanian Education System (MoEST & NECTA)**.

Designed for Primary, Secondary (O-Level Form 1–4), and High School (A-Level Form 5–6) institutions. The app starts with empty records and stores local development data in SQLite. Live authentication, hosted multi-user access, GePG, and government reporting connections must be configured separately before production use.

---

## 🌟 Key Functional Modules & Features

### 1. 🔐 Sign-In & School Onboarding
- Local workspace access is available only through the loopback development server. Live sign-in requires a server authentication provider and real user accounts; no demo credentials are shipped.
- The school profile form records local setup details only; it does not submit an accreditation request or issue official identifiers.

### 2. 📋 Student Information System (SIS) & Student Dossiers
- **Searchable Student Directory**: Filterable by Class/Form (Form 1–Form 6), Stream, Boarding Category (Boarder / Day Scholar), and Fee Clearance status.
- **Comprehensive Student Dossier**:
  - **NECTA Academic History**: Subject marks breakdown, calculated NECTA points, competency radar charts, and GPA progression.
  - **Bio & Guardian Profiles**: Parent/Guardian phone numbers, home locations, boarding house assignments, and medical considerations.
  - **Attendance & Conduct Logs**: Historical session registers, conduct grades, and extracurricular roles.
  - **Financial Ledger & GePG Invoicing**: Assigned fee structures, paid amounts, balance tallies, and transaction histories.
- **Student Admissions**: Form for recording student and guardian details. Official identifiers require authorized services.

### 3. 📊 Academic Performance & NECTA Examination Engine
- **NECTA Grading Scale**: Strict implementation of Tanzanian national grading rules:
  - **Division I** (7–17 Points)
  - **Division II** (18–21 Points)
  - **Division III** (22–25 Points)
  - **Division IV** (26–33 Points)
  - **Division 0 / Fail** (34–35 Points)
- **Continuous Assessment (CA) & Terminal Marks**:
  - Continuous Assessment (`/30`) + Final Examination (`/70`) calculation.
  - Real-time grade assignment (A, B, C, D, F) and performance remarks.
  - Draft saving and published result updates. SMS delivery requires a configured provider.
- **Terminal Report Preview**:
  - Print-ready local report preview; it is not an official NECTA certificate.
  - Includes School Crest, NECTA Centre Number, class rank, subject grades, and Headmaster signature block.

### 4. 📅 Attendance Tracking & SMS Notification Gateway
- **Session Roll-Call**: Quick attendance marking (Present, Absent, Excused, Dispensary) by class and stream.
- **SMS Parent Gateway** (requires server and provider configuration):
  - Fee payment reminders and overdue alerts.
  - Unannounced absence alerts.
  - Terminal NECTA exam results notifications.

### 5. 💰 Finance, Fees & GePG Invoicing
- **Ministry-Compliant Fee Structure**:
  - Separation of Boarding vs. Day Scholar fee catalogs (Tuition, Feeding, Uniforms, Caution Money, Lab Fees).
  - Termly installment breakdown (Term 1: 50%, Term 2: 30%, Term 3: 20%).
- **Local invoice records**:
  - Live GePG control number allocation and payment confirmation are not configured.
  - Support for multi-channel reconciliation (M-Pesa, Airtel Money, Tigo Pesa, CRDB SimBanking, NMB Bank).
  - Electronic payment receipts with QR verification stamps.

### 6. 🏛️ Ministry of Education (MoEST) Reporting
- **Local report exports** (not government submissions):
  - NECTA CSEE Form 4 Candidate Registration Roll export.
  - Annual Basic Education Statistics (BEMIS/EMIS Census) export.
  - Treasury GePG quarterly remittance ledger reconciliation.
  - Teachers Service Commission (TSC) staffing ratio audits.

### 7. 👩‍🏫 Faculty & Staff Management
- **Teacher Directory**: Searchable directory recording full names, TSC certification numbers, pedagogical qualifications (Master of Education, Bachelor with Education, Diploma), and assigned subject specializations.

### 8. 🌍 Bilingual Interface (English & Kiswahili)
- Seamless one-click switching between **English** and **Kiswahili** across all navigation labels, forms, tables, and status badges.

---

## 📦 Installed Packages & Technology Stack

| Package | Version | Purpose |
| :--- | :--- | :--- |
| **`react`** | `^19.0.1` | Core declarative UI component library. |
| **`react-dom`** | `^19.0.1` | React DOM renderer. |
| **`vite`** | `^6.2.3` | Next-generation frontend build tool and dev server. |
| **`@vitejs/plugin-react`**| `^5.0.4` | Vite plugin for React Fast Refresh and JSX transformation. |
| **`typescript`** | `~5.8.2` | Strong static typing across state, models, and components. |
| **`tailwindcss`** | `^4.1.14` | Modern utility-first CSS framework (v4 engine). |
| **`@tailwindcss/vite`** | `^4.1.14` | Direct Vite integration plugin for Tailwind CSS v4. |
| **`lucide-react`** | `^0.546.0` | High-quality, consistent icon library for dashboards and tools. |
| **`recharts`** | `^3.10.1` | Composable SVG charting library for performance charts, radar competencies, and finance graphs. |
| **`motion`** | `^12.23.24` | Modern animation engine (framer-motion successor) for UI transitions and modals. |
| **`canvas-confetti`** | `^1.9.4` | Micro-delight particle effects on successful exam submissions and fee receipts. |
| **`express`** | `^4.21.2` | Server runtime framework for API route handling and static serving. |
| **`@google/genai`** | `^2.4.0` | Official Google GenAI SDK for Gemini AI server integrations. |
| **`dotenv`** | `^17.2.3` | Zero-dependency environment variable loader. |
| **`esbuild`** | `^0.25.0` | Fast bundler for compiling server-side scripts. |
| **`tsx`** | `^4.21.0` | TypeScript execute runner for backend development. |

---

## 🗂️ Project Directory Structure

```
├── index.html                   # HTML entry point with Google Fonts (Plus Jakarta Sans & Outfit)
├── metadata.json                # AI Studio application metadata & capability flags
├── package.json                 # Dependency definitions and build scripts
├── tsconfig.json                # TypeScript compiler configuration
├── vite.config.ts               # Vite configuration with Tailwind v4 plugin
├── src/
│   ├── main.tsx                 # React application root entry point
│   ├── App.tsx                  # Top-level screen router and global notification toast container
│   ├── index.css                # Tailwind CSS v4 stylesheet
│   ├── types/
│   │   └── index.ts             # Strict TypeScript definitions (Student, NECTA, Fee, Staff, ScreenId)
│   ├── context/
│   │   └── AppContext.tsx       # Global application state (Auth, Language, Data, Navigation, Notifications)
│   ├── data/
│   │   └── initialData.ts       # Empty initial records for a clean installation
│   └── components/
│       ├── layout/
│       │   ├── Navbar.tsx       # Header with school badge, active role switch, language toggle, and alerts
│       │   └── Sidebar.tsx      # Sidebar navigation grouped into Academics, Students, Finance, & Ministry
│       ├── modals/
│       │   ├── ReceiptModal.tsx # Printable electronic payment receipt with GePG reference
│       │   ├── ReportCardModal.tsx # Formal NECTA terminal student report card
│       │   └── SendSmsModal.tsx # Bulk and single-parent SMS messaging gateway
│       └── screens/
│           ├── LoginScreen.tsx               # Role-based portal login with NIDA validation
│           ├── SchoolRegistrationScreen.tsx  # MoEST & NECTA accreditation wizard
│           ├── DashboardScreen.tsx           # Main executive KPI dashboard & quick actions
│           ├── StudentDirectoryScreen.tsx    # Filterable student roster with export tools
│           ├── StudentProfileScreen.tsx      # Detailed 4-tab student academic & bio dossier
│           ├── RegisterStudentScreen.tsx     # Student admission intake with GePG assignment
│           ├── AcademicPerformanceScreen.tsx # NECTA Division distribution and subject analytics
│           ├── ExamMarksEntryScreen.tsx      # CA (30%) + Exam (70%) marksheet spreadsheet
│           ├── AttendanceTrackingScreen.tsx  # Daily roll-call register with absentee markers
│           ├── FinanceOverviewScreen.tsx     # Revenue inflow, payment channels & recent ledger
│           ├── FeeStructureScreen.tsx        # Boarding/Day Scholar fee catalog and installments
│           ├── InvoicingScreen.tsx           # GePG invoice generator and payment logging
│           ├── MinistryReportingScreen.tsx   # MoEST BEMIS sync and NECTA exam candidate rolls
│           └── StaffManagementScreen.tsx     # Certified faculty list with TSC numbers
```

---

## 🚀 Getting Started & Local Development

### 1. Prerequisites
- **Node.js**: v22.13.0 or higher (uses the built-in `node:sqlite` module)
- **Package Manager**: `npm` or `bun`

### 2. Installation
Clone the repository and install all dependencies:
```bash
npm install
```

### 3. Running the Development Server
Start the local Vite development server:
```bash
npm run dev
```
The application will be accessible at: `http://localhost:3000`

### Database & Live Data
The app starts with no school, student, staff, fee, attendance, mark, invoice, or payment records. `npm run dev` starts Vite and a loopback-only Express API; SQLite data is stored in `data/sims-local.sqlite` (ignored by Git). This local database is not shared with hosted users. SQLite migrations live in `database/migrations`; Supabase migrations live in `database/supabase` and must be applied in filename order. `GET /api/owner/backup` exports a versioned backup and `POST /api/owner/restore` requires `{ "confirm": "RESTORE", "backup": ... }` before replacing local data. See `database/supabase/README.md` for the tested local restore workflow, Supabase owner bootstrap, staff provisioning, and JSON-to-JSONB mapping. Live migration and authentication require a Supabase project and credentials. SMS, live payments, password-reset delivery, and government submissions also require configured providers and endpoints.

### 4. Running Code Verification & Build
Check for TypeScript errors:
```bash
npm run lint
```

Run the local backup/restore and tenancy validation tests:
```bash
npm run test:storage
```

Create a production build:
```bash
npm run build
```

---

## 🎨 UI/UX Design System

- **Color Palette**: Sophisticated Tanzanian institutional palette using Emerald Greens (`#065f46`, `#047857`), Deep Slate Neutrals (`#0f172a`, `#1e293b`), and Gold/Amber accents (`#d97706`).
- **Typography**: Paired display and body typography using **Outfit** for headings and **Plus Jakarta Sans** for high-density academic and financial tables.
- **Accessibility & Responsiveness**: Fully compliant with WCAG AA contrast standards, responsive on mobile phones, tablets, and wide administrative desktop monitors.



Granular assistant permissions by module
Real PDF payment receipts
Email/SMS password-reset delivery
Live ClickPesa checkout and webhook confirmation
Automatic database backups
Subscription access blocking after expiry
Payment reminders 7 and 1 day before expiry
Owner support-ticket system
School activity analytics
Multi-school staff accounts and role assignment
