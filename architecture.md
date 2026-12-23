# EduGov Tanzania • System Architecture & Technical Specifications

**System Name:** EduGov Tanzania (The Shots Academy SIS)  
**Architecture Style:** Modular Single-Page Application (SPA) with Server-Side Extensibility  
**Frontend Runtime:** React 19.x, TypeScript 5.8+, Vite 6.x, Tailwind CSS v4  
**Backend & Engine:** Node.js, Express, @google/genai SDK (Gemini AI ready)  

---

## 1. High-Level Architecture Overview

EduGov Tanzania follows a modular, reactive, unidirectional data-flow architecture designed for high administrative density, sub-millisecond calculation response times, and statutory Tanzanian educational compliance.

```
+-----------------------------------------------------------------------------------+
|                                  BROWSER CLIENT                                   |
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  |                             PRESENTATION LAYER                              |  |
|  |  [ Navbar ] [ Sidebar ] [ Screen Router (App.tsx) ] [ Global Notification ]  |  |
|  |                                                                             |  |
|  |  +-----------------------------------------------------------------------+  |  |
|  |  |                             VIEWS & MODALS                            |  |  |
|  |  |  * DashboardScreen            * StudentProfileScreen (Amina Dossier) |  |  |
|  |  |  * StudentDirectoryScreen     * AcademicPerformanceScreen             |  |  |
|  |  |  * ExamMarksEntryScreen       * AttendanceTrackingScreen              |  |  |
|  |  |  * FinanceOverviewScreen      * FeeStructureScreen                    |  |  |
|  |  |  * InvoicingScreen            * MinistryReportingScreen               |  |  |
|  |  |  * StaffManagementScreen     * ReportCardModal / ReceiptModal / SMS  |  |  |
|  |  +-----------------------------------------------------------------------+  |  |
|  +-----------------------------------------------------------------------------+  |
|                                         |                                         |
|                                         v                                         |
|  +-----------------------------------------------------------------------------+  |
|  |                           APPLICATION STATE CORE                            |  |
|  |                             (AppContext.tsx)                                |  |
|  |  * Auth & Role State             * Students & Dossiers Collection          |  |
|  |  * Active School Record          * Fee Catalogs & Invoices Ledger          |  |
|  |  * Language Engine (EN/SW)       * Transactions & GePG Number Engine       |  |
|  |  * Exam Marksheet Drafts         * Notification Toast Dispatcher           |  |
|  +-----------------------------------------------------------------------------+  |
|                                         |                                         |
|                                         v                                         |
|  +-----------------------------------------------------------------------------+  |
|  |                         DOMAIN CALCULATION ENGINES                          |  |
|  |  * NECTA O-Level Division & Points Algorithmic Calculator (Best 7 Rules)   |  |
|  |  * Continuous Assessment (30%) + Terminal (70%) Score Aggregator          |  |
|  |  * GePG 12-Digit Control Number Checksum Generator                         |  |
|  |  * Term Installment Allocation Matrix (50% / 30% / 20%)                    |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
                                          |
                                          v (HTTP / REST APIs)
+-----------------------------------------------------------------------------------+
|                                BACKEND SERVICES                                   |
|                               (Node.js / Express)                                 |
|                                                                                   |
|  +-----------------------+  +-----------------------+  +-----------------------+  |
|  |     MoEST / BEMIS     |  |     NECTA National    |  |     Treasury GePG     |  |
|  |     EMIS Sync API     |  |     CSEE Exam Sync    |  |     Payment Gateway   |  |
|  +-----------------------+  +-----------------------+  +-----------------------+  |
|  +-----------------------+  +-----------------------+                             |
|  |     Gemini GenAI      |  |     SMS Dispatch      |                             |
|  |     Server Gateway    |  |     Telephony Provider|                             |
|  +-----------------------+  +-----------------------+                             |
+-----------------------------------------------------------------------------------+
```

---

## 2. Directory Hierarchy & Code Organization

```
/
├── index.html                   # Entry HTML document with font imports (Plus Jakarta Sans & Outfit)
├── metadata.json                # Project capabilities & permissions manifest
├── package.json                 # Dependencies, scripts, and engine specifications
├── tsconfig.json                # Strict TypeScript configuration
├── vite.config.ts               # Vite bundler configuration with Tailwind CSS v4
├── README.md                    # Operational developer overview
├── PRD.md                       # Comprehensive Product Requirements Document
├── architecture.md              # Technical specifications & system architecture (this file)
├── architecture-essential.md    # Developer reference & quick-start guide
└── src/
    ├── main.tsx                 # Root application mount
    ├── App.tsx                  # Top-level screen router and layout orchestrator
    ├── index.css                # Global stylesheet with Tailwind v4 `@import "tailwindcss";`
    ├── types/
    │   └── index.ts             # Domain models, enums, and data contracts
    ├── context/
    │   └── AppContext.tsx       # Centralized state provider & business logic hooks
    ├── data/
    │   └── initialData.ts       # Empty defaults for a clean installation
    └── components/
        ├── layout/
        │   ├── Navbar.tsx       # Institutional topbar with role switcher & language toggle
        │   └── Sidebar.tsx      # Grouped multi-module navigation bar
        ├── modals/
        │   ├── ReceiptModal.tsx # GePG-certified payment receipt dialog
        │   ├── ReportCardModal.tsx # Printable official NECTA terminal report card
        │   └── SendSmsModal.tsx # Bulk parent SMS gateway modal
        └── screens/
            ├── LoginScreen.tsx               # NIDA portal authentication
            ├── SchoolRegistrationScreen.tsx  # MoEST accreditation & onboarding
            ├── DashboardScreen.tsx           # Executive metrics & real-time KPIs
            ├── StudentDirectoryScreen.tsx    # Filterable SIS student roster
            ├── StudentProfileScreen.tsx      # Comprehensive 4-tab student dossier
            ├── RegisterStudentScreen.tsx     # Student admission with GePG generator
            ├── AcademicPerformanceScreen.tsx # NECTA Division distribution analytics
            ├── ExamMarksEntryScreen.tsx      # CA (30%) + Exam (70%) marksheet grid
            ├── AttendanceTrackingScreen.tsx  # Daily session roll-call register
            ├── FinanceOverviewScreen.tsx     # Revenue inflow & payment channels
            ├── FeeStructureScreen.tsx        # Boarding / Day Scholar fee catalogs
            ├── InvoicingScreen.tsx           # GePG invoice generator & ledger
            ├── MinistryReportingScreen.tsx   # MoEST BEMIS & NECTA CSEE sync
            └── StaffManagementScreen.tsx     # TSC registered faculty directory
```

---

## 3. Domain Data Models & Schema Design

All domain schemas are strongly typed in `/src/types/index.ts`.

### 3.1 School & Accreditation Entity
```typescript
export interface SchoolInfo {
  id: string;
  name: string;
  registrationNumber?: string;
  regNumber?: string;              // e.g. "S.3821" (MoEST Secondary Registration)
  nectaCentreNo: string;           // e.g. "S.3821" (NECTA Centre Identifier)
  region: string;                  // e.g. "Dar es Salaam"
  district: string;                // e.g. "Kinondoni"
  ward: string;
  level: string;                   // "Combined O & A Level", "Secondary (O-Level)", etc.
  ownership: string;               // "Private", "Government", "Faith-Based"
  mediumOfInstruction: string;     // "English", "Swahili", "Bilingual"
  headOfSchool: string;
  headPhone: string;
  headEmail: string;
  establishedYear: number;
  totalStudents: number;
  totalTeachers: number;
  postalAddress: string;
  motto: string;
  accreditedBy: string;            // e.g. "Ministry of Education, Science and Technology (MoEST)"
  status: string;                  // "Active", "Pending Approval", "Audited"
}
```

### 3.2 Student & Academic Record Entity
```typescript
export interface Student {
  id: string;
  admissionNumber: string;         // e.g. "TSA-2022-0482"
  nectaCandidateNo: string;        // e.g. "S.3821/0014"
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName: string;
  gender: 'Female' | 'Male';
  dateOfBirth: string;
  classLevel: string;              // "Form 1", "Form 2", "Form 3", "Form 4", etc.
  stream: string;                  // "A", "B", "Science", "Arts"
  boardingStatus: 'Boarder' | 'Day Scholar';
  dormitory?: string;              // e.g. "Kilimanjaro House (Wing B, Cubicle 4)"
  enrollmentDate: string;
  parentName: string;
  parentRelationship: string;
  parentPhone: string;
  parentEmail?: string;
  homeAddress: string;
  avatar: string;
  feeStatus: 'Cleared' | 'Partial' | 'Unpaid';
  academicSummary: {
    gpa: number;
    nectaPoints: number;           // e.g. 14 Points (Best 7 subjects)
    division: 'Division I' | 'Division II' | 'Division III' | 'Division IV' | 'Division 0';
    classRank: number;
    totalInClass: number;
    conduct: 'A' | 'B' | 'C' | 'D' | 'F';
    attendanceRate: number;        // Percentage (e.g. 96.8)
  };
  subjects: {
    code: string;
    name: string;
    caMarks: number;               // Continuous Assessment (out of 30)
    examMarks: number;             // Final Exam Paper (out of 70)
    totalMarks: number;            // Combined (out of 100)
    grade: 'A' | 'B' | 'C' | 'D' | 'F';
    points: number;                // 1 (A), 2 (B), 3 (C), 4 (D), 5 (F)
    remarks: string;
    teacher: string;
  }[];
}
```

### 3.3 Financial & GePG Invoicing Entity
```typescript
export interface Invoice {
  id: string;
  invoiceNumber: string;           // e.g. "INV-2025-0842"
  studentId: string;
  studentName: string;
  admissionNumber: string;
  classLevel: string;
  academicYear: string;
  term: string;                    // "Term 1", "Term 2", "Term 3"
  dateIssued?: string;
  issuedDate?: string;
  dueDate: string;
  items: {
    feeItemId?: string;
    name?: string;
    description?: string;
    amountTzs: number;
  }[];
  amountTzs: number;
  totalAmountTzs?: number;
  paidAmountTzs: number;
  balanceTzs: number;
  gepgControlNumber: string;       // 12-digit e.g. "991200488219"
  status: 'Paid' | 'Partially Paid' | 'Partial' | 'Unpaid' | 'Overdue';
}
```

---

## 4. Core Algorithmic Engines

### 4.1 NECTA CSEE Division Computation Algorithm
The system executes the standard Tanzanian National Examination Council (NECTA) O-Level calculation rule:

$$\text{Total Points} = \sum_{i=1}^{7} \text{Points}(\text{Subject}_i) \quad \text{where } \text{Subjects are sorted ascending by point values (best 7)}$$

$$\text{Grading Scale: } A=1, B=2, C=3, D=4, F=5$$

$$\text{Division Matrix: }
\begin{cases} 
\text{Division I} & 7 \le \text{Points} \le 17 \text{ (with core subjects passing)} \\
\text{Division II} & 18 \le \text{Points} \le 21 \\
\text{Division III} & 22 \le \text{Points} \le 25 \\
\text{Division IV} & 26 \le \text{Points} \le 33 \\
\text{Division 0} & 34 \le \text{Points} \le 35 
\end{cases}$$

### 4.2 Continuous Assessment (CA) Aggregation
$$\text{Total Mark} = \text{CA (/30)} + \text{Terminal Exam (/70)}$$
- Automatically bounds input ranges: $\text{CA} \in [0, 30]$, $\text{Exam} \in [0, 70]$.
- Triggers dynamic letter grade evaluation and pedagogical remark generation.

### 4.3 GePG 12-Digit Control Number Generator
The billing module synthesizes compliant 12-digit billing references using the national prefix `99` + Ministry code `12` + 8 random pseudo-unique sequence digits with checksum formatting:
$$\text{GePG Code} = 9912 \times 10^8 + \lfloor\text{random}() \times 90000000\rfloor + 10000000$$

---

## 5. State Management Architecture (`AppContext.tsx`)

The application state is centralized in `AppContext.tsx` leveraging React's `useContext` and `useState` with immutable state transitions:

```typescript
interface AppContextType {
  // Navigation & View
  activeScreen: ScreenId;
  setActiveScreen: (screen: ScreenId) => void;
  selectedStudentId: string;
  setSelectedStudentId: (id: string) => void;
  
  // Authentication & Role
  currentUser: UserProfile;
  setCurrentUser: (user: UserProfile) => void;
  
  // Localization
  language: 'en' | 'sw';
  setLanguage: (lang: 'en' | 'sw') => void;
  t: (en: string, sw: string) => string;
  
  // Collections
  school: SchoolInfo;
  students: Student[];
  staff: StaffMember[];
  feeStructure: FeeStructure;
  invoices: Invoice[];
  transactions: PaymentTransaction[];
  
  // Interactive Modals
  activeReceipt: PaymentTransaction | null;
  setActiveReceipt: (tx: PaymentTransaction | null) => void;
  activeReportCardStudent: Student | null;
  setActiveReportCardStudent: (student: Student | null) => void;
  
  // Notifications
  notifications: NotificationItem[];
  addNotification: (notification: Omit<NotificationItem, 'id'>) => void;
  dismissNotification: (id: string) => void;
  
  // Actions
  addStudent: (student: Student) => void;
  updateExamMarks: (studentId: string, subjectCode: string, ca: number, exam: number) => void;
  createInvoice: (invoice: Invoice) => void;
  recordPayment: (payment: PaymentTransaction) => void;
}
```

---

## 6. Security, Compliance & Localization Specifications

### 6.1 Role-Based Access Control (RBAC)
- All navigation endpoints in `Sidebar.tsx` and sensitive actions (Marks Editing, GePG Invoicing, Ministry Submissions) evaluate `currentUser.role`.
- Direct visual cues and disabled states prevent unauthorized role actions.

### 6.2 Data Privacy & NIDA Identity Handling
- Sensitive guardian phone numbers and National Identification Authority (NIDA) identifiers are formatted and secured.
- Administrative sessions maintain audit metadata (`collectedBy`, `markedBy`).

### 6.3 Bilingual Translation Pipeline
- The `t(en, sw)` translation helper provides instant bilingual rendering without requiring asynchronous dictionary fetches or external bundle downloads.
- Covers 100% of labels, table headers, validation errors, and confirmation modals.
