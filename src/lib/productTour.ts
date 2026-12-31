import type { ScreenId, UserRole } from '../types';

export type ProductTourStep = {
  screen: ScreenId;
  title: string;
  titleSw: string;
  description: string;
  descriptionSw: string;
};

const roleTours: Record<UserRole, ProductTourStep[]> = {
  owner: [
    { screen: 'dashboard', title: 'Your school overview', titleSw: 'Muhtasari wa shule yako', description: 'Start here for school activity, key totals, and shortcuts to common tasks.', descriptionSw: 'Anzia hapa kuona shughuli za shule, jumla muhimu, na njia za mkato za kazi za kawaida.' },
    { screen: 'school_setup', title: 'School settings', titleSw: 'Mipangilio ya shule', description: 'Set school details, academic terms, classes, and other information used across TSMS.', descriptionSw: 'Weka taarifa za shule, mihula ya masomo, madarasa, na taarifa nyingine zinazotumika kwenye TSMS.' },
    { screen: 'student_directory', title: 'Student records', titleSw: 'Rekodi za wanafunzi', description: 'Find student profiles, review contact details, and open an individual student record.', descriptionSw: 'Tafuta wasifu wa mwanafunzi, kagua mawasiliano, na fungua rekodi yake.' },
    { screen: 'attendance_tracking', title: 'Attendance and academics', titleSw: 'Mahudhurio na taaluma', description: 'Record attendance and use the academic sections to enter marks and review results.', descriptionSw: 'Rekodi mahudhurio na tumia sehemu za taaluma kuingiza alama na kukagua matokeo.' },
    { screen: 'finance_overview', title: 'School finances', titleSw: 'Fedha za shule', description: 'Review fee balances and transactions. Fee structures and invoices are available in the finance menu.', descriptionSw: 'Kagua salio la ada na miamala. Muundo wa ada na ankara vinapatikana kwenye menyu ya fedha.' },
    { screen: 'staff_management', title: 'Staff and access', titleSw: 'Watumishi na ruhusa', description: 'Manage staff records and accounts. Give each person only the access needed for their role.', descriptionSw: 'Simamia rekodi na akaunti za watumishi. Mpe kila mtu ruhusa zinazohitajika kwa wadhifa wake pekee.' },
    { screen: 'subscription', title: 'Plan and help', titleSw: 'Kifurushi na msaada', description: 'Check your trial or subscription and choose a package. Customer Support is also available from the sidebar.', descriptionSw: 'Angalia jaribio au usajili wako na uchague kifurushi. Msaada kwa Wateja pia unapatikana kwenye menyu ya pembeni.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Use Customer Support to find the school system support contacts when you need help.', descriptionSw: 'Tumia Msaada kwa Wateja kupata mawasiliano ya msaada wa mfumo unapohitaji.' }
  ],
  admin: [
    { screen: 'dashboard', title: 'Your school overview', titleSw: 'Muhtasari wa shule yako', description: 'Start here for school activity, key totals, and shortcuts to common tasks.', descriptionSw: 'Anzia hapa kuona shughuli za shule, jumla muhimu, na njia za mkato za kazi za kawaida.' },
    { screen: 'school_setup', title: 'School settings', titleSw: 'Mipangilio ya shule', description: 'Set school details, academic terms, classes, and other information used across TSMS.', descriptionSw: 'Weka taarifa za shule, mihula ya masomo, madarasa, na taarifa nyingine zinazotumika kwenye TSMS.' },
    { screen: 'student_directory', title: 'Student records', titleSw: 'Rekodi za wanafunzi', description: 'Find student profiles, review contact details, and open an individual student record.', descriptionSw: 'Tafuta wasifu wa mwanafunzi, kagua mawasiliano, na fungua rekodi yake.' },
    { screen: 'attendance_tracking', title: 'Attendance and academics', titleSw: 'Mahudhurio na taaluma', description: 'Record attendance and use the academic sections to enter marks and review results.', descriptionSw: 'Rekodi mahudhurio na tumia sehemu za taaluma kuingiza alama na kukagua matokeo.' },
    { screen: 'finance_overview', title: 'School finances', titleSw: 'Fedha za shule', description: 'Review fee balances and transactions. Fee structures and invoices are available in the finance menu.', descriptionSw: 'Kagua salio la ada na miamala. Muundo wa ada na ankara vinapatikana kwenye menyu ya fedha.' },
    { screen: 'staff_management', title: 'Staff and access', titleSw: 'Watumishi na ruhusa', description: 'Manage staff records and accounts. Give each person only the access needed for their role.', descriptionSw: 'Simamia rekodi na akaunti za watumishi. Mpe kila mtu ruhusa zinazohitajika kwa wadhifa wake pekee.' },
    { screen: 'subscription', title: 'Plan and help', titleSw: 'Kifurushi na msaada', description: 'Check your trial or subscription and choose a package. Customer Support is also available from the sidebar.', descriptionSw: 'Angalia jaribio au usajili wako na uchague kifurushi. Msaada kwa Wateja pia unapatikana kwenye menyu ya pembeni.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Use Customer Support to find the school system support contacts when you need help.', descriptionSw: 'Tumia Msaada kwa Wateja kupata mawasiliano ya msaada wa mfumo unapohitaji.' }
  ],
  teacher: [
    { screen: 'dashboard', title: 'Your teaching dashboard', titleSw: 'Dashibodi yako ya ualimu', description: 'Start here to see your work area and move to the tools available for your role.', descriptionSw: 'Anzia hapa kuona eneo lako la kazi na kufungua zana zinazopatikana kwa wadhifa wako.' },
    { screen: 'student_directory', title: 'Your students', titleSw: 'Wanafunzi wako', description: 'Find students and open profiles for the classes and subjects assigned to you.', descriptionSw: 'Tafuta wanafunzi na ufungue wasifu wa madarasa na masomo uliyopewa.' },
    { screen: 'exam_marks_entry', title: 'Exam marks', titleSw: 'Alama za mitihani', description: 'Enter marks for your assigned assessments. Submitted marks may need academic review before publication.', descriptionSw: 'Ingiza alama za tathmini ulizopewa. Alama zilizowasilishwa zinaweza kuhitaji ukaguzi kabla ya kuchapishwa.' },
    { screen: 'attendance_tracking', title: 'Class attendance', titleSw: 'Mahudhurio ya darasa', description: 'Record attendance for your assigned class. The school can use these records to follow attendance over time.', descriptionSw: 'Rekodi mahudhurio ya darasa ulilopewa. Shule inaweza kutumia rekodi hizi kufuatilia mahudhurio.' },
    { screen: 'class_timetable', title: 'Timetable and calendar', titleSw: 'Ratiba na kalenda', description: 'Check your timetable and school calendar for lesson times and upcoming events.', descriptionSw: 'Angalia ratiba yako na kalenda ya shule kwa vipindi na matukio yajayo.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Contact school system support if you need help using your account.', descriptionSw: 'Wasiliana na msaada wa mfumo wa shule ukihitaji usaidizi wa akaunti yako.' }
  ],
  academic_master: [
    { screen: 'dashboard', title: 'Your work area', titleSw: 'Eneo lako la kazi', description: 'Use the sidebar to reach academic review and the sections available to your role.', descriptionSw: 'Tumia menyu ya pembeni kufungua ukaguzi wa taaluma na sehemu zinazopatikana kwa wadhifa wako.' },
    { screen: 'academic_marks_review', title: 'Review submitted marks', titleSw: 'Kagua alama zilizowasilishwa', description: 'Review teacher submissions, approve or return them, and publish approved results.', descriptionSw: 'Kagua alama za walimu, zikubali au zirudishe, kisha chapisha matokeo yaliyoidhinishwa.' },
    { screen: 'academic_performance', title: 'Academic performance', titleSw: 'Matokeo ya taaluma', description: 'Review student and class results after marks have been approved and published.', descriptionSw: 'Kagua matokeo ya wanafunzi na madarasa baada ya alama kuidhinishwa na kuchapishwa.' },
    { screen: 'class_timetable', title: 'Planning', titleSw: 'Mipango', description: 'Check class timetables and the school calendar for schedules and events.', descriptionSw: 'Angalia ratiba za madarasa na kalenda ya shule kwa vipindi na matukio.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Contact school system support if you need help using your account.', descriptionSw: 'Wasiliana na msaada wa mfumo wa shule ukihitaji usaidizi wa akaunti yako.' }
  ],
  bursar: [
    { screen: 'finance_overview', title: 'Finance overview', titleSw: 'Muhtasari wa fedha', description: 'Review fee balances and recorded school payment transactions.', descriptionSw: 'Kagua salio la ada na miamala ya malipo ya shule iliyorekodiwa.' },
    { screen: 'fee_structure', title: 'Fee structure', titleSw: 'Muundo wa ada', description: 'View or manage the fee items and charges used when preparing student invoices.', descriptionSw: 'Angalia au simamia ada zinazotumika kuandaa ankara za wanafunzi.' },
    { screen: 'invoicing', title: 'Invoices and payments', titleSw: 'Ankara na malipo', description: 'Create and review invoices, record payments, and check outstanding balances.', descriptionSw: 'Tengeneza na kagua ankara, rekodi malipo, na angalia salio linalodaiwa.' },
    { screen: 'payment_settings', title: 'Payment settings', titleSw: 'Mipangilio ya malipo', description: 'Check the school payment setup. Contact an administrator if gateway credentials need changing.', descriptionSw: 'Angalia mipangilio ya malipo ya shule. Wasiliana na msimamizi ikiwa taarifa za lango la malipo zinahitaji kubadilishwa.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Contact school system support if you need help using your account.', descriptionSw: 'Wasiliana na msaada wa mfumo wa shule ukihitaji usaidizi wa akaunti yako.' }
  ],
  receptionist: [
    { screen: 'student_directory', title: 'Find student records', titleSw: 'Tafuta rekodi za wanafunzi', description: 'Search for students and check their profiles and contact details.', descriptionSw: 'Tafuta wanafunzi na kagua wasifu na mawasiliano yao.' },
    { screen: 'register_student', title: 'Register a student', titleSw: 'Sajili mwanafunzi', description: 'Use the registration form to add a new student to the school records.', descriptionSw: 'Tumia fomu ya usajili kuongeza mwanafunzi mpya kwenye rekodi za shule.' },
    { screen: 'attendance_tracking', title: 'Attendance', titleSw: 'Mahudhurio', description: 'Record daily attendance for the classes you are allowed to manage.', descriptionSw: 'Rekodi mahudhurio ya kila siku kwa madarasa unayoruhusiwa kusimamia.' },
    { screen: 'class_timetable', title: 'Timetable and calendar', titleSw: 'Ratiba na kalenda', description: 'Check class schedules and upcoming school events.', descriptionSw: 'Angalia ratiba za madarasa na matukio yajayo ya shule.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Contact school system support if you need help using your account.', descriptionSw: 'Wasiliana na msaada wa mfumo wa shule ukihitaji usaidizi wa akaunti yako.' }
  ],
  librarian: [
    { screen: 'library', title: 'Library', titleSw: 'Maktaba', description: 'Manage the library catalogue and track books loaned to students.', descriptionSw: 'Simamia orodha ya vitabu na fuatilia vitabu vilivyoazimwa na wanafunzi.' },
    { screen: 'student_directory', title: 'Student records', titleSw: 'Rekodi za wanafunzi', description: 'Look up student details when managing library loans.', descriptionSw: 'Tafuta taarifa za mwanafunzi unaposhughulikia mikopo ya vitabu.' },
    { screen: 'class_timetable', title: 'Timetable and calendar', titleSw: 'Ratiba na kalenda', description: 'Check school schedules and upcoming events.', descriptionSw: 'Angalia ratiba za shule na matukio yajayo.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Contact school system support if you need help using your account.', descriptionSw: 'Wasiliana na msaada wa mfumo wa shule ukihitaji usaidizi wa akaunti yako.' }
  ],
  inspector: [
    { screen: 'ministry_reporting', title: 'Regulatory reports', titleSw: 'Ripoti za udhibiti', description: 'Review the school information and reports available to your inspector role.', descriptionSw: 'Kagua taarifa na ripoti za shule zinazopatikana kwa wadhifa wako wa mkaguzi.' },
    { screen: 'academic_performance', title: 'Academic performance', titleSw: 'Matokeo ya taaluma', description: 'Review published academic results and performance summaries.', descriptionSw: 'Kagua matokeo ya taaluma yaliyochapishwa na muhtasari wa ufaulu.' },
    { screen: 'attendance_tracking', title: 'Attendance', titleSw: 'Mahudhurio', description: 'Review attendance information available to your role.', descriptionSw: 'Kagua taarifa za mahudhurio zinazopatikana kwa wadhifa wako.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Contact school system support if you need help using your account.', descriptionSw: 'Wasiliana na msaada wa mfumo wa shule ukihitaji usaidizi wa akaunti yako.' }
  ],
  parent: [
    { screen: 'student_profile', title: 'Your child’s portal', titleSw: 'Tovuti ya mtoto wako', description: 'View your child’s profile and the school information shared with your account.', descriptionSw: 'Angalia wasifu wa mtoto na taarifa za shule zilizoshirikiwa na akaunti yako.' },
    { screen: 'academic_performance', title: 'Academic results', titleSw: 'Matokeo ya taaluma', description: 'Review published results and academic progress.', descriptionSw: 'Kagua matokeo yaliyochapishwa na maendeleo ya masomo.' },
    { screen: 'attendance_tracking', title: 'Attendance', titleSw: 'Mahudhurio', description: 'Check attendance information recorded by the school.', descriptionSw: 'Angalia taarifa za mahudhurio zilizorekodiwa na shule.' },
    { screen: 'invoicing_payments', title: 'Fees and payments', titleSw: 'Ada na malipo', description: 'Review invoices, balances, and available payment information.', descriptionSw: 'Kagua ankara, salio, na taarifa za malipo zinazopatikana.' },
    { screen: 'class_timetable', title: 'Timetable and calendar', titleSw: 'Ratiba na kalenda', description: 'Check class schedules and school events.', descriptionSw: 'Angalia ratiba za madarasa na matukio ya shule.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Use Customer Support if you have a question about the portal or school system.', descriptionSw: 'Tumia Msaada kwa Wateja ukiwa na swali kuhusu tovuti au mfumo wa shule.' }
  ],
  student: [
    { screen: 'student_profile', title: 'Your student portal', titleSw: 'Tovuti yako ya mwanafunzi', description: 'View your profile and the school information shared with your account.', descriptionSw: 'Angalia wasifu wako na taarifa za shule zilizoshirikiwa na akaunti yako.' },
    { screen: 'academic_performance', title: 'Your results', titleSw: 'Matokeo yako', description: 'Review published results and your academic progress.', descriptionSw: 'Kagua matokeo yaliyochapishwa na maendeleo yako ya masomo.' },
    { screen: 'attendance_tracking', title: 'Attendance', titleSw: 'Mahudhurio', description: 'Check attendance information recorded by the school.', descriptionSw: 'Angalia taarifa za mahudhurio zilizorekodiwa na shule.' },
    { screen: 'invoicing_payments', title: 'Fees and payments', titleSw: 'Ada na malipo', description: 'Review invoices and payment information available to your account.', descriptionSw: 'Kagua ankara na taarifa za malipo zinazopatikana kwenye akaunti yako.' },
    { screen: 'class_timetable', title: 'Timetable and calendar', titleSw: 'Ratiba na kalenda', description: 'Check your class schedule and school events.', descriptionSw: 'Angalia ratiba ya darasa lako na matukio ya shule.' },
    { screen: 'customer_support', title: 'Get support', titleSw: 'Pata msaada', description: 'Use Customer Support if you need help with your student portal.', descriptionSw: 'Tumia Msaada kwa Wateja ukihitaji usaidizi wa tovuti yako ya mwanafunzi.' }
  ],
  system_owner: [
    { screen: 'system_owner', title: 'Platform overview', titleSw: 'Muhtasari wa mfumo', description: 'This console gives you a platform-wide view of schools, subscriptions, and system operations.', descriptionSw: 'Dashibodi hii inakuonyesha shule, usajili, na shughuli za mfumo mzima.' },
    { screen: 'system_owner', title: 'School accounts', titleSw: 'Akaunti za shule', description: 'Manage school records, administrator access, subscription status, and trial periods.', descriptionSw: 'Simamia rekodi za shule, ruhusa za wasimamizi, hali ya usajili, na vipindi vya majaribio.' },
    { screen: 'system_owner', title: 'Payments and plans', titleSw: 'Malipo na vifurushi', description: 'Review payment records and package prices. Revenue counts confirmed paid subscriptions, not trials or pending payments.', descriptionSw: 'Kagua malipo na bei za vifurushi. Mapato huhesabu usajili uliolipwa, si majaribio au malipo yanayosubiri.' },
    { screen: 'system_owner', title: 'Support and system health', titleSw: 'Msaada na afya ya mfumo', description: 'Find platform support settings, provider configuration, audit history, and operational errors on this console.', descriptionSw: 'Pata mipangilio ya msaada, watoa huduma, historia ya ukaguzi, na hitilafu za mfumo kwenye dashibodi hii.' }
  ]
};

export const getProductTourSteps = (
  role: UserRole,
  canAccess: (screen: ScreenId) => boolean
): ProductTourStep[] => roleTours[role].filter(step => canAccess(step.screen));
