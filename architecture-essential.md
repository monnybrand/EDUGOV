# EduGov Tanzania • Architecture Essential Guide

**Quick Reference & Core Architectural Directives**  
*System:* EduGov Tanzania (The Shots Academy School Information System)

---

## 1. System at a Glance

| Aspect | Architectural Choice | Justification / Rules |
| :--- | :--- | :--- |
| **Framework** | **React 19 + TypeScript + Vite 6** | Ultra-fast compile time, strict type safety, SPA client responsiveness. |
| **Styling** | **Tailwind CSS v4** | Modern CSS engine loaded via `@import "tailwindcss";`, zero runtime overhead. |
| **State Pattern** | **Centralized React Context (`AppContext.tsx`)** | Single source of truth for auth, navigation, multi-screen data, and notifications. |
| **Routing** | **State-Driven Screen Router (`App.tsx`)** | Zero URL dependency inside sandboxed iframes; instant view switching via `ScreenId`. |
| **Icons & Visuals** | **`lucide-react`** | Standardized iconography across all dashboards, tables, and status pills. |
| **Data Viz** | **`recharts`** | Responsive radar competency charts, bar graphs, and area inflow charts. |
| **Animation** | **`motion` (import from `motion/react`)** | Micro-interactions, modal overlays, and toast enters. |

---

## 2. Core Architectural Principles & Invariants

### 1. Tanzanian Statutory Compliance First
- **NECTA Grading Invariant**: Every student's terminal grade and Division must adhere strictly to NECTA point aggregates using the **best 7 passed subjects** ($A=1, B=2, C=3, D=4, F=5$).
- **Continuous Assessment (CA)**: CA is always out of **30**, Final Exam is always out of **70**.
- **GePG Invariant**: Invoices must generate or carry a **12-digit GePG control number** starting with `99` (e.g. `991200488219`).

### 2. Zero-Slop Administrative UX
- High-density data tables with clear typography (**Plus Jakarta Sans** for tabular numbers, **Outfit** for headings).
- No unnecessary nested card containers or arbitrary glowing drop shadows.
- Instant responsive filters for Class (Form 1–6), Stream (A, B, C), and Fee Status (*Cleared*, *Partial*, *Unpaid*).
- Print-ready modal sheets for **Official Terminal Report Cards** and **GePG Payment Receipts**.

### 3. Bilingualism by Design
- All user-facing strings are wrapped with the lightweight localization helper:
  ```tsx
  const { t } = useApp();
  // Example usage:
  <h1>{t("Academic Performance", "Ufaulu wa Kitaaluma")}</h1>
  ```

---

## 3. Screen & Navigation Map

```
App.tsx (Root Screen Router)
├── [Public / Full-Bleed Screens]
│   ├── 'login'                  --> LoginScreen.tsx (Role-based authentication & NIDA validation)
│   └── 'school_registration'    --> SchoolRegistrationScreen.tsx (MoEST / NECTA onboarding wizard)
│
└── [Authenticated Institutional Shell]
    ├── Navbar.tsx               --> Global Header (School branding, active role switch, language toggle)
    ├── Sidebar.tsx              --> Left Navigation Rail
    └── Main Content Screens:
        ├── 'dashboard'          --> DashboardScreen.tsx (Executive overview & quick stats)
        ├── 'student_directory'  --> StudentDirectoryScreen.tsx (Filterable student roster)
        ├── 'student_profile'    --> StudentProfileScreen.tsx (Amina Juma 4-tab dossier)
        ├── 'register_student'   --> RegisterStudentScreen.tsx (Student admission & GePG creation)
        ├── 'academic_performance'-> AcademicPerformanceScreen.tsx (NECTA Division distributions)
        ├── 'exam_marks_entry'   --> ExamMarksEntryScreen.tsx (CA 30% + Exam 70% spreadsheet)
        ├── 'attendance_tracking'--> AttendanceTrackingScreen.tsx (Daily roll-call & attendance log)
        ├── 'finance_overview'   --> FinanceOverviewScreen.tsx (Revenue, channels & ledger)
        ├── 'fee_structure'      --> FeeStructureScreen.tsx (Boarding/Day Scholar fee catalog)
        ├── 'invoicing'          --> InvoicingScreen.tsx (GePG invoice creation & settlement)
        ├── 'ministry_reporting' --> MinistryReportingScreen.tsx (MoEST BEMIS & NECTA CSEE sync)
        └── 'staff_management'   --> StaffManagementScreen.tsx (TSC registered faculty directory)
```

---

## 4. Key Data Flow Paths

### A. Exam Marks Entry to Report Card Generation
1. Teacher opens `ExamMarksEntryScreen.tsx` for a specific Class & Subject.
2. Changes to CA (`/30`) or Exam (`/70`) automatically trigger `updateExamMarks()` in `AppContext.tsx`.
3. `AppContext` recalculates total score, letter grade (A–F), NECTA points, and total student Division.
4. When clicking **"Print Official Report Card"**, `activeReportCardStudent` is passed to `ReportCardModal.tsx` which renders the formal printable document with School Crest and stamps.

### B. Student Invoicing to GePG Payment Receipt
1. Bursar initiates new bill in `InvoicingScreen.tsx`.
2. System allocates a 12-digit GePG control number (`9912xxxxxxxx`).
3. When marked as paid or recorded via mobile money / bank, a `PaymentTransaction` is logged.
4. Clicking the transaction reference immediately mounts `ReceiptModal.tsx` with QR validation code and printable layout.

---

## 5. Development Quick Commands

```bash
# Install dependencies
npm install

# Start local development server (binds to http://localhost:3000)
npm run dev

# Run TypeScript static type checker & linter
npm run lint

# Build production bundle to /dist
npm run build
```
