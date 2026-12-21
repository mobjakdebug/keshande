import { getSampleBubbleCoordinates } from './sheet-layout';
import type { SolvedExamResult } from './types';

// Exact inner-paper boxes mapped to cropped sample_lined_sheet.jpg
const descriptiveBoxes = [
  { yMin: 215, xMin: 68, yMax: 378, xMax: 838 },
  { yMin: 392, xMin: 68, yMax: 562, xMax: 838 },
  { yMin: 580, xMin: 68, yMax: 735, xMax: 838 },
  { yMin: 752, xMin: 68, yMax: 905, xMax: 838 },
];

export const SAMPLE_DESCRIPTIVE_EXAM: SolvedExamResult = {
  id: 'sample-descriptive-math-physics',
  title: 'امتحان تشریحی ریاضی و فیزیک (پایه یازدهم)',
  mode: 'descriptive',
  subjectSummary: 'ریاضی · فیزیک',
  createdAt: '۱۴۰۵/۰۹/۳۰',
  sheetImageUrl: '/images/sample_lined_sheet.jpg',
  sheetAspectRatio: 0.74,
  sheetCrop: { left: 0.083, top: 0.056, right: 0.919, bottom: 0.948 },
  sheetPages: [
    {
      pageIndex: 0,
      imageUrl: '/images/sample_lined_sheet.jpg',
      aspectRatio: 0.74,
      crop: { left: 0.083, top: 0.056, right: 0.919, bottom: 0.948 },
    },
  ],
  isSample: true,
  isCustomSheet: false,
  modelNote: 'نمونه آماده با کسر خطی، رادیکال و کادر دور جواب نهایی',
  header: {
    studentName: 'محمد علیدوستی',
    subjectTitle: 'آزمون ریاضی و فیزیک',
    examDate: '۱۴۰۵/۱۰/۰۱',
    classOrCode: 'کلاس ۱۰۱',
    showHeader: true,
    box: { yMin: 58, xMin: 82, yMax: 158, xMax: 912 },
  },
  questions: [
    {
      id: 'q1',
      number: '۱',
      pageIndex: 0,
      subject: 'ریاضی',
      difficulty: 'medium',
      promptSummary: 'معادله درجه دوم 2x² - 7x + 3 = 0 را به روش دلتا حل کنید.',
      fullExplanation:
        'ضرایب a = 2، b = -7، c = 3 هستند.\nΔ = b² - 4ac = 49 - 24 = 25\nپس x = (7 ± 5) / 4 که ریشه‌های x₁ = 3 و x₂ = 1/2 را می‌دهد.',
      handwrittenAnswer:
        'a = 2 ,  b = -7 ,  c = 3\n\\Delta = (-7)^2 - 4(2)(3) = 49 - 24 = 25\nx = \\frac{7 \\pm \\sqrt{25}}{4} = \\frac{7 \\pm 5}{4} => \\box{x = 3 , \\frac{1}{2}}',
      finalResult: 'x = 3 , 1/2',
      box: descriptiveBoxes[0],
      showNumber: true,
      boxFinal: true,
    },
    {
      id: 'q2',
      number: '۲',
      pageIndex: 0,
      subject: 'فیزیک',
      difficulty: 'hard',
      promptSummary:
        'جسمی به جرم ۴ کیلوگرم از حالت سکون با شتاب ثابت ۳ m/s² به مدت ۵ ثانیه حرکت می‌کند. کار برآیند نیروها را بیابید.',
      fullExplanation:
        'ابتدا سرعت نهایی: v = a·t = 3 × 5 = 15 m/s.\nطبق قضیه کار و انرژی: W = ½ m v² = ½ × 4 × 225 = 450 ژول.',
      handwrittenAnswer:
        'v = a \\cdot t = 3 \\times 5 = 15 m/s\nW = \\frac{1}{2} m v^2 = \\frac{1}{2} \\times 4 \\times 15^2\n=> W = 2 \\times 225 = \\box{450 J}',
      finalResult: '450 J',
      box: descriptiveBoxes[1],
      showNumber: true,
      boxFinal: true,
    },
    {
      id: 'q3',
      number: '۳',
      pageIndex: 0,
      subject: 'ریاضی',
      difficulty: 'easy',
      promptSummary: 'حد تابع (x² - 9) / (x - 3) را وقتی x به سمت ۳ میل می‌کند محاسبه کنید.',
      fullExplanation:
        'صورت را با اتحاد مزدوج تجزیه کرده و عامل (x - 3) را ساده می‌کنیم، سپس x = 3 می‌گذاریم.',
      handwrittenAnswer:
        'lim \\frac{x^2 - 9}{x - 3} = lim \\frac{(x - 3)(x + 3)}{x - 3}\n= lim (x + 3) = 3 + 3 = \\box{6}',
      finalResult: '6',
      box: descriptiveBoxes[2],
      showNumber: true,
      boxFinal: true,
    },
    {
      id: 'q4',
      number: '۴',
      pageIndex: 0,
      subject: 'فیزیک',
      difficulty: 'medium',
      promptSummary: 'دو مقاومت ۶ و ۱۲ اهمی به‌صورت موازی به باتری ۱۲ ولتی متصل‌اند. جریان کل مدار چقدر است؟',
      fullExplanation:
        'مقاومت معادل موازی ۴ اهم است. طبق قانون اهم I = V / R = 12 / 4 = 3 آمپر.',
      handwrittenAnswer:
        '\\frac{1}{R} = \\frac{1}{6} + \\frac{1}{12} = \\frac{3}{12} = \\frac{1}{4} => R = 4 \\Omega\nI = \\frac{V}{R} = \\frac{12}{4} = \\box{3 A}',
      finalResult: '3 A',
      box: descriptiveBoxes[3],
      showNumber: true,
      boxFinal: true,
    },
  ],
};

/**
 * Sample multi-page answer sheet matching the exact structure of the user's
 * 4-page Allameh Helli physics blank PDF (`/assets/aistudio/blank_e109828c.pdf`).
 */
export const SAMPLE_ALLAMEH_PHYSICS_BLUEPRINT: Omit<SolvedExamResult, 'sheetPages' | 'sheetImageUrl'> = {
  id: 'sample-allameh-physics-4p',
  title: 'پاسخ‌برگ ۴ صفحه‌ای فیزیک (علامه حلی ۵)',
  mode: 'descriptive',
  subjectSummary: 'فیزیک · ۴ صفحه · ۷ سوال',
  createdAt: '۱۴۰۵/۱۰/۰۱',
  sheetAspectRatio: 0.707,
  isSample: true,
  isCustomSheet: true,
  modelNote: 'نمونه دقیق روی پاسخ‌برگ ۴ صفحه‌ای آپلود‌شده شما بدون تداخل',
  header: {
    studentName: 'محمد علیدوستی شهرکی',
    subjectTitle: 'آزمون تشریحی فیزیک',
    examDate: '۱۴۰۵/۱۰/۰۱',
    classOrCode: '۱۰۱',
    showHeader: false, // Preserve the printed QR code and header in blank.pdf!
    box: { yMin: 50, xMin: 120, yMax: 160, xMax: 880 },
  },
  questions: [
    {
      id: 'phys-1',
      number: '۱',
      pageIndex: 0,
      subject: 'فیزیک',
      promptSummary: 'محاسبه نیروی وارد بر درپوش کف مخزن به شعاع ۳ سانتی‌متر و عمق ۴۰ سانتی‌متر.',
      fullExplanation:
        'فشار مایع: P = ρgh = 1000 × 10 × 0.4 = 4000 Pa.\nمساحت دایره: A = πr² = 3 × (0.03)² = 27 × 10⁻⁴ m².\nنیرو: F = P·A = 4000 × 27 × 10⁻⁴ = 10.8 N.',
      handwrittenAnswer:
        'P = \\rho g h = 1000 \\times 10 \\times 0.4 = 4000 Pa\nA = \\pi r^2 = 3 \\times (0.03)^2 = 27 \\times 10^{-4} m^2\nF = P A = 4000 \\times 27 \\times 10^{-4} => \\box{F = 10.8 N}',
      finalResult: '10.8 N',
      box: { yMin: 245, xMin: 128, yMax: 538, xMax: 868 },
      showNumber: false,
      boxFinal: true,
    },
    {
      id: 'phys-2',
      number: '۲',
      pageIndex: 0,
      subject: 'فیزیک',
      promptSummary: 'مقایسه فشار کف، نیروی کف و وزن در سه ظرف استوانه‌ای، دهان‌باریک و دهان‌گشاد با ارتفاع آب یکسان.',
      fullExplanation:
        'چون ارتفاع آب در هر سه برابر است فشار کف برابر است. نیرو با مساحت کف متناسب است و وزن روی ترازو با حجم آب متناسب است.',
      handwrittenAnswer:
        'الف) فشار کف: P = \\rho g h => در هر سه \\box{برابر}\nب) نیروی کف: F = P A => استوانه < گشاد < باریک\nپ) وزن روی ترازو: به حجم آب بستگی دارد => \\box{برابر}',
      finalResult: 'فشار برابر',
      box: { yMin: 562, xMin: 128, yMax: 880, xMax: 868 },
      showNumber: false,
      boxFinal: true,
    },
    {
      id: 'phys-3',
      number: '۳',
      pageIndex: 1,
      subject: 'فیزیک',
      promptSummary: 'محاسبه چگالی مایع درون ظرف ترکیبی با ۱۵ لیتر مایع و نیروی ۲۴۰۰ نیوتن بر کف.',
      fullExplanation:
        'حجم کل ۱۵ لیتر = ۱۵۰۰۰ cm³. حجم قسمت پایین ۱۲۰۰۰ cm³ و بالا ۳۰۰۰ cm³ است که ارتفاع کل را ۴۰ cm می‌دهد. سپس ρ = F / (A g h).',
      handwrittenAnswer:
        'V_1 = A_1 h_1 = 1200 \\times 10 = 12 L => V_2 = 15 - 12 = 3 L\nh_2 = \\frac{3000}{100} = 30 cm => h = h_1 + h_2 = 0.4 m\nF = \\rho g h A_1 => 2400 = \\rho \\times 10 \\times 0.4 \\times 0.12 => \\box{\\rho = 5000 kg/m^3}',
      finalResult: '5000 kg/m³',
      box: { yMin: 245, xMin: 128, yMax: 538, xMax: 868 },
      showNumber: false,
      boxFinal: true,
    },
    {
      id: 'phys-4',
      number: '۴',
      pageIndex: 1,
      subject: 'فیزیک',
      promptSummary: 'اگر پنجره زیردریایی بشکند، به کدام سمت شتاب می‌گیرد؟',
      fullExplanation:
        'پیش از شکستن، نیروهای چپ و راست برابرند. با شکستن پنجره سمت راست، نیروی سمت چپ غالب شده و زیردریایی به راست شتاب می‌گیرد.',
      handwrittenAnswer:
        'قبل از شکستن پنجره:  F_R = F_L\nپس از شکستن پنجره سمت راست، دیواره راست حذف می‌شود\n=> F_L > F_R => برآیند نیروها به سمت \\box{راست}',
      finalResult: 'به سمت راست',
      box: { yMin: 562, xMin: 128, yMax: 880, xMax: 868 },
      showNumber: false,
      boxFinal: true,
    },
    {
      id: 'phys-5',
      number: '۵',
      pageIndex: 2,
      subject: 'فیزیک',
      promptSummary: 'محاسبه نیروی وارد از دیواره‌های ظرف کروی پر از آب به آب درون ظرف.',
      fullExplanation:
        'از فیثاغورس شعاع کف ۳۰ cm است. نیروی کف ۲۴۳۰ N می‌شود و اختلاف آن با وزن آب (۵۰۹۰ N) برابر نیروی دیواره‌هاست.',
      handwrittenAnswer:
        'r^2 + d^2 = R^2 => r = 30 cm = 0.3 m\nA = \\pi r^2 = 3 \\times 0.09 = 0.27 m^2\nF_کف = 1000 \\times 10 \\times 0.9 \\times 0.27 = 2430 N\nF_دیواره = 5090 - 2430 = \\box{2660 N}',
      finalResult: '2660 N',
      box: { yMin: 245, xMin: 128, yMax: 538, xMax: 868 },
      showNumber: false,
      boxFinal: true,
    },
    {
      id: 'phys-6',
      number: '۶',
      pageIndex: 2,
      subject: 'فیزیک',
      promptSummary: 'محاسبه فشار متوسط وارد بر مانع مکعب‌مستطیل در پایین مخزن مایع.',
      fullExplanation:
        'میانگین عمق برابر (H - a + H)/2 = H - a/2 است و فشار متوسط برابر ρg(H - a/2).',
      handwrittenAnswer:
        'h_متوسط = \\frac{(H - a) + H}{2} = H - \\frac{a}{2}\nP_متوسط = \\rho g h_متوسط = \\box{\\rho g (H - \\frac{a}{2})}',
      finalResult: 'ρg(H - a/2)',
      box: { yMin: 562, xMin: 128, yMax: 880, xMax: 868 },
      showNumber: false,
      boxFinal: true,
    },
    {
      id: 'phys-7',
      number: '۷',
      pageIndex: 3,
      subject: 'فیزیک',
      promptSummary: 'محاسبه فشار پیمانه‌ای در نقطه A در مانومتر جیوه و آب.',
      fullExplanation:
        'از تراز هم‌ارتفاع M و N داریم P_A + ρ_w g h_w = P_0 + ρ_Hg g h_Hg.',
      handwrittenAnswer:
        'P_M = P_N => P_A + \\rho_w g h_w = P_0 + \\rho_{Hg} g h_{Hg}\nP_A - P_0 = (13600 \\times 10 \\times 0.1) - (1000 \\times 10 \\times 0.25)\n=> P_A - P_0 = 13600 - 2500 = \\box{11100 Pa}',
      finalResult: '11100 Pa',
      box: { yMin: 245, xMin: 128, yMax: 538, xMax: 868 },
      showNumber: false,
      boxFinal: true,
    },
  ],
};

const MCQ_KEY: Array<{
  num: number;
  opt: number;
  subject: string;
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  explanation: string;
}> = [
  { num: 1, opt: 2, subject: 'ریاضی', difficulty: 'easy', prompt: 'مقدار sin(π/6) + cos(π/3) کدام است؟', explanation: 'هر دو مقدار برابر ۱/۲ هستند؛ حاصل ۱ می‌شود (گزینه ۲).' },
  { num: 2, opt: 4, subject: 'فیزیک', difficulty: 'medium', prompt: 'واحد توان الکتریکی در SI کدام است؟', explanation: 'ژول بر ثانیه همان وات است (گزینه ۴).' },
  { num: 3, opt: 1, subject: 'شیمی', difficulty: 'medium', prompt: 'در تناوب سوم بیشترین الکترونگاتیوی مال کدام عنصر است؟', explanation: 'کلر (Cl) بیشترین است (گزینه ۱).' },
  { num: 4, opt: 3, subject: 'ریاضی', difficulty: 'hard', prompt: 'مشتق f(x) = x³·ln(x) در x = 1 کدام است؟', explanation: 'f\'(1) = 1 (گزینه ۳).' },
  { num: 5, opt: 2, subject: 'زیست', difficulty: 'easy', prompt: 'محل اصلی تولید ATP در تنفس هوازی کدام است؟', explanation: 'راکیزه / میتوکندری (گزینه ۲).' },
  { num: 6, opt: 1, subject: 'ادبیات', difficulty: 'easy', prompt: 'آرایه «ابر و باد و مه و خورشید و فلک در کارند»؟', explanation: 'مراعات نظیر (گزینه ۱).' },
  { num: 7, opt: 3, subject: 'فیزیک', difficulty: 'hard', prompt: 'با نصف شدن طول موج، انرژی فوتون چه تغییری می‌کند؟', explanation: 'دو برابر می‌شود (گزینه ۳).' },
  { num: 8, opt: 4, subject: 'شیمی', difficulty: 'medium', prompt: 'pH محلول ۰٫۰۰۱ مولار HCl کدام است؟', explanation: 'pH = ۳ (گزینه ۴).' },
  { num: 9, opt: 2, subject: 'ریاضی', difficulty: 'medium', prompt: 'تعداد زیرمجموعه‌های ۴ عضوی مجموعه ۵ عضوی؟', explanation: '۵ (گزینه ۲).' },
  { num: 10, opt: 3, subject: 'زیست', difficulty: 'medium', prompt: 'هورمون کاهنده قند خون کدام است؟', explanation: 'انسولین (گزینه ۳).' },
  { num: 11, opt: 1, subject: 'فیزیک', difficulty: 'easy', prompt: 'شتاب گرانش زمین تقریباً چقدر است؟', explanation: '۱۰ m/s² (گزینه ۱).' },
  { num: 12, opt: 4, subject: 'شیمی', difficulty: 'hard', prompt: 'نوع پیوند در مولکول N₂ کدام است؟', explanation: 'کووالانسی سه‌گانه (گزینه ۴).' },
  { num: 13, opt: 3, subject: 'ریاضی', difficulty: 'medium', prompt: 'مجموع زوایای داخلی پنج‌ضلعی منتظم؟', explanation: '۵۴۰ درجه (گزینه ۳).' },
  { num: 14, opt: 2, subject: 'فیزیک', difficulty: 'medium', prompt: 'جهت شتاب مرکزگرا در حرکت دایره‌ای؟', explanation: 'به سمت مرکز (گزینه ۲).' },
  { num: 15, opt: 1, subject: 'ادبیات', difficulty: 'easy', prompt: 'سراینده مثنوی معنوی؟', explanation: 'مولانا (گزینه ۱).' },
  { num: 16, opt: 4, subject: 'شیمی', difficulty: 'easy', prompt: 'نماد شیمیایی پتاسیم؟', explanation: 'K (گزینه ۴).' },
];

export const SAMPLE_MCQ_EXAM: SolvedExamResult = {
  id: 'sample-mcq-konkoor',
  title: 'پاسخ‌برگ تستی جمع‌بندی علوم و ریاضی',
  mode: 'mcq',
  subjectSummary: 'تستی · ۱۶ سوال',
  createdAt: '۱۴۰۵/۰۹/۳۰',
  sheetImageUrl: '/images/sample_bubble_sheet.jpg',
  sheetAspectRatio: 0.76,
  sheetCrop: { left: 0.062, top: 0.062, right: 0.952, bottom: 0.946 },
  sheetPages: [
    {
      pageIndex: 0,
      imageUrl: '/images/sample_bubble_sheet.jpg',
      aspectRatio: 0.76,
      crop: { left: 0.062, top: 0.062, right: 0.952, bottom: 0.946 },
    },
  ],
  isSample: true,
  isCustomSheet: false,
  modelNote: 'نمونه پاسخ‌برگ تستی با پرکردن طبیعی خانه‌ها توسط مداد HB',
  header: {
    studentName: 'زهرا کریمی',
    subjectTitle: 'آزمون تستی جامع',
    examDate: '۱۴۰۵/۰۹/۳۰',
    classOrCode: 'دفترچه A',
    showHeader: false,
    box: { yMin: 40, xMin: 140, yMax: 90, xMax: 860 },
  },
  questions: MCQ_KEY.map((item) => {
    const rawBubble = getSampleBubbleCoordinates(item.num, item.opt, true);
    const bubble = {
      optionIndex: rawBubble.optionIndex,
      x: ((rawBubble.x / 1000 - 0.062) / (0.952 - 0.062)) * 1000,
      y: ((rawBubble.y / 1000 - 0.062) / (0.946 - 0.062)) * 1000,
      rx: rawBubble.rx / (0.952 - 0.062),
      ry: rawBubble.ry / (0.946 - 0.062),
    };
    return {
      id: `mcq-${item.num}`,
      number: String(item.num),
      pageIndex: 0,
      subject: item.subject,
      difficulty: item.difficulty,
      promptSummary: item.prompt,
      fullExplanation: item.explanation,
      handwrittenAnswer: `گزینه ${item.opt}`,
      finalResult: `گزینه ${item.opt}`,
      selectedOption: item.opt,
      box: {
        yMin: bubble.y - bubble.ry - 6,
        xMin: bubble.x - bubble.rx - 6,
        yMax: bubble.y + bubble.ry + 6,
        xMax: bubble.x + bubble.rx + 6,
      },
      bubble,
      showNumber: true,
    };
  }),
};
