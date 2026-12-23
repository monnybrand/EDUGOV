# Product Requirements Document (PRD)

## Project Name: EduGov Tanzania • The Shots Academy School Information System (SIS)
**Document Version:** 1.0.0  
**Target Market:** United Republic of Tanzania (MoEST, NECTA, GePG, TSC Ecosystem)  
**Classification:** Institutional SaaS / Educational ERP  

---

## 1. Executive Summary & Product Vision

**EduGov Tanzania** is an institutional-grade School Information and Management System (SIS/SMS) engineered specifically for primary, secondary (O-Level Form 1–4), and high school (A-Level Form 5–6) institutions operating within the Tanzanian educational regulatory framework. 

The platform bridges the gap between daily school management operations and national statutory reporting requirements by providing seamless integration with:
1. **NECTA (National Examinations Council of Tanzania)** standardized continuous assessment (CA) and terminal examination grading.
2. **MoEST (Ministry of Education, Science and Technology)** Basic Education Management Information System (BEMIS/EMIS) census data models.
3. **GePG (Government e-Payment Gateway)** 12-digit control number generation, invoicing, and multi-channel treasury reconciliation.
4. **TSC (Teachers Service Commission)** professional registration and faculty compliance audits.

---

## 2. Target Personas & Role-Based Access Control (RBAC)

| Role | Key Objectives & Primary Tasks | Primary Workspaces |
| :--- | :--- | :--- |
| **School Owner / Director** | High-level financial health, capital expenditure, capacity utilization, statutory standing. | Dashboard, Finance Overview, Ministry Reporting |
| **Head of School (Headmaster)** | Overall institutional governance, disciplinary oversight, staff allocations, final report card authorizations. | Executive Dashboard, Staff Directory, Student Dossiers, Official Report Cards |
| **Academic Master** | Curriculum scheduling, Continuous Assessment (CA) entry, NECTA exam moderation, terminal marks aggregation, Division computations. | Academic Performance, Exam Marks Entry, Report Card Generator |
| **Class / Subject Teacher** | Daily roll-call attendance, CA marking (/30), final paper grading (/70), student behavioral remarks. | Attendance Register, Exam Marks Entry, SMS Dispatch |
| **Bursar / School Accountant** | Fee catalog configuration, GePG control number generation, student ledger reconciliation, payment receipts. | Fee Structure, Invoicing, Transactions Ledger, Receipt Modal |
| **MoEST Quality Assurance Inspector** | Compliance audits, student-teacher ratio verification, NECTA centre licensing status. | Ministry Reporting, School Registration Dossier |
| **Parent / Guardian (via Gateway)** | Academic progress monitoring, termly report card downloads, GePG fee payments via Mobile Money / Banks. | Parent SMS Gateway, Terminal Report Cards, GePG Invoices |

---

## 3. Functional Requirements

### Module 1: Institutional Onboarding & Accreditation
- **REQ-1.1**: The system shall support a structured accreditation onboarding workflow for schools.
- **REQ-1.2**: Must validate Tanzanian statutory identifiers including:
  - MoEST Registration Number (e.g., `S.3821`, `P.1042`).
  - NECTA Centre Number (e.g., `S.3821` or `P.0412`).
  - Physical GPS Coordinates (Latitude/Longitude), Region, District, and Ward.
  - Ownership categorization: *Government*, *Private*, or *Faith-Based*.
- **REQ-1.3**: Support digital document upload verification for Fire Safety Certificates, MoEST Compliance Licenses, and Land Title Deeds.

### Module 2: Student Information System (SIS) & Student Dossier
- **REQ-2.1**: High-density searchable student directory supporting filtering by:
  - Class Level (Form 1, Form 2, Form 3, Form 4, Form 5, Form 6, Pre-Form 1).
  - Stream / Section (A, B, C, etc.).
  - Boarding Category (*Boarder* vs. *Day Scholar*).
  - Fee Payment Status (*Cleared*, *Partial*, *Unpaid*).
- **REQ-2.2 (Student Dossier)**: Each student profile (e.g., *Amina Juma*) must feature four dedicated operational tabs:
  1. **NECTA Academic Record**: Historical subject breakdown, NECTA points aggregate, Division classification, competency radar chart, and GPA trajectory.
  2. **Bio & Guardian Information**: Student bio-data, 20-digit National ID (NIDA) if applicable, Parent/Guardian names, phone numbers, home physical addresses, boarding house allocation, and medical restrictions.
  3. **Attendance & Conduct Register**: Historical attendance rates, disciplinary incident logs, conduct ratings (Grade A–F), and co-curricular leadership posts.
  4. **Financial Ledger**: Invoiced fee schedule, payment receipts, outstanding balances, and active GePG control numbers.
- **REQ-2.3**: Direct student admissions form with automatic 12-digit GePG control number creation.

### Module 3: NECTA Examination & Academic Engine
- **REQ-3.1**: Support Tanzanian National Examination Council (NECTA) standard continuous assessment splits:
  - **Continuous Assessment (CA)**: Weighted at 30% (Tests, Quizzes, Project work).
  - **Terminal / Annual Examination**: Weighted at 70%.
  - **Final Aggregate**: Continuous Assessment + Terminal Paper = 100%.
- **REQ-3.2 (NECTA Grading Matrix)**:
  - `A` (75% – 100%): Excellent (Points: 1)
  - `B` (65% – 74%): Very Good (Points: 2)
  - `C` (45% – 64%): Good (Points: 3)
  - `D` (30% – 44%): Satisfactory (Points: 4)
  - `F` (0% – 29%): Fail (Points: 5)
- **REQ-3.3 (NECTA CSEE Division Computation)**:
  - Calculate total points from the **best 7 passed subjects**:
    - **Division I**: 7 – 17 Points (Requires at least C grades in core competencies)
    - **Division II**: 18 – 21 Points
    - **Division III**: 22 – 25 Points
    - **Division IV**: 26 – 33 Points
    - **Division 0 / Fail**: 34 – 35 Points
- **REQ-3.4**: Batch spreadsheet marksheet interface for teachers with instantaneous auto-saving, validation against out-of-range scores, and auto-generated teacher remarks.
- **REQ-3.5**: Official, print-ready NECTA Terminal Student Report Card generation with school coat of arms, class ranks, grading legends, and Headmaster signature validation stamp.

### Module 4: Attendance Tracking & SMS Parent Communication Gateway
- **REQ-4.1**: Daily class session roll-call interface with one-click status buttons: *Present*, *Absent*, *Excused*, and *Dispensary (Clinic)*.
- **REQ-4.2**: Absenteeism rate tracking per student with threshold flags for students dropping below 85% mandatory attendance.
- **REQ-4.3**: Integrated SMS Parent Gateway supporting dynamic template tags (`{{STUDENT_NAME}}`, `{{AMOUNT}}`, `{{CONTROL_NUMBER}}`, `{{DIVISION}}`) for:
  - Immediate unexcused absence alerts to guardian phone numbers.
  - GePG fee payment control number notifications.
  - End-of-term NECTA examination results summaries.

### Module 5: Finance, Fees & GePG Invoicing Engine
- **REQ-5.1**: Configurable statutory fee structures separated by *Boarder* and *Day Scholar* tracks:
  - Tuition, Boarding & Meal Levies, Uniform Kits, Laboratory & Science Levy, Medical Insurance, and Caution Money.
- **REQ-5.2**: Ministry-recommended installment schedules:
  - **Term 1**: 50%
  - **Term 2**: 30%
  - **Term 3**: 20%
- **REQ-5.3**: Automatic 12-digit GePG Control Number generation (e.g., `991200488219`) compliant with Bank of Tanzania (BoT) interbank clearing standards.
- **REQ-5.4**: Multi-channel payment recording and reconciliation (M-Pesa, Airtel Money, Tigo Pesa, CRDB SimBanking, NMB Bank).
- **REQ-5.5**: Printable electronic payment receipt with QR verification stamp and statutory disclaimer.

### Module 6: Statutory Ministry & NECTA Reporting
- **REQ-6.1**: Pre-formatted exports matching Ministry of Education standards:
  - NECTA Form 4 CSEE Candidate Registration Roll (`NECTA-CSEE-S3821`).
  - Annual Basic Education Statistics (BEMIS/EMIS) Census format.
  - Government e-Payment Gateway (GePG) Treasury Remittance ledger.
  - Teachers Service Commission (TSC) Staffing Audit roll.
- **REQ-6.2**: One-click mock synchronization with national MoEST EMIS cloud servers.

### Module 7: Faculty & Staff Management
- **REQ-7.1**: Faculty directory tracking full name, TSC registration number, pedagogical qualification (Master, Bachelor with Education, Diploma), assigned subjects, and contact numbers.
- **REQ-7.2**: Teacher-to-Student ratio metrics auditing compliance against MoEST requirements (Target: 1:20 to 1:35).

### Module 8: Bilingual Localization (English & Swahili)
- **REQ-8.1**: Full bilingual support across all UI text, status indicators, report headers, and table headers for English and Swahili (*Kiswahili*).
- **REQ-8.2**: Instantaneous toggle without page reload.

---

## 4. Non-Functional Requirements (NFRs)

| Category | Specification |
| :--- | :--- |
| **Performance** | Initial screen load time < 1.0s. Search filtering across 1,000+ student records in < 50ms. |
| **Usability & UX** | High-density administrative layouts, zero layout shift, mathematical typography scale, WCAG AA color contrast (4.5:1 ratio). |
| **Printability** | Report cards and receipts must render cleanly on A4 printers without CSS bleed, clipping, or missing background vectors. |
| **Security & Privacy** | Client-side input sanitization, masked NIDA/phone numbers where appropriate, role-based boundary enforcement. |
| **Reliability** | Zero third-party runtime failure points for core academic calculations; robust offline fallback simulation for marks entry. |

---

## 5. Success Metrics & Key Performance Indicators (KPIs)

1. **Academic Administrative Velocity**: Reduction in termly report card generation time from 4 days to under 5 minutes.
2. **Fee Collection Rate**: Increase in timely fee remittances via automated GePG control number SMS dispatches by 35%.
3. **Statutory Accuracy**: 100% compliance with NECTA 7-subject point tally rules and Division I–IV grading criteria.
4. **MoEST Census Timeliness**: Zero late filing penalties for annual BEMIS/EMIS school census submissions.
