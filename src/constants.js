// ثوابت النظام — أنواع العينات، الجهات المحيلة، بطاقات الفحص، وقائمة المواد المرجعية

export const APP_NAME = 'كَاشِف'
export const APP_SUB = 'نظام إدارة معامل السموم الشرعية'
export const APP_TAGLINE = 'كشفٌ علمي.. وتوثيقٌ دقيق'

// شعار «كَاشِف» (PNG شفاف) — يُستخدم في الواجهة والتقارير والإيصالات
export const LOGO_URL =
  'https://api.whacka.app/storage/v1/object/public/app-images/7120d852-8843-45a0-ad7a-f695e2b38b4f/images/kashif_logo.png?v=a842f0afcc'

// أدوار الفريق — تُمرَّر إلى شاشة إدارة الفريق
export const ROLES = [
  { name: 'admin', label: 'مدير النظام', admin: true },
  { name: 'chemist', label: 'كيميائي مراجع', powers: ['read', 'write'] },
  { name: 'data_entry', label: 'مدخل بيانات', powers: ['read', 'write'] },
  { name: 'viewer', label: 'اطلاع فقط', powers: ['read'] },
]

export const ROLE_LABEL = {
  admin: 'مدير النظام',
  chemist: 'كيميائي مراجع',
  data_entry: 'مدخل بيانات',
  viewer: 'اطلاع فقط',
  member: 'بدون دور',
}

export const CASE_STATUS = {
  draft: { label: 'مسودة', tone: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  results_entered: { label: 'بانتظار المراجعة', tone: 'bg-amber-50 text-amber-700', dot: 'bg-amber-400' },
  reviewed: { label: 'تمت المراجعة', tone: 'bg-sky-50 text-sky-700', dot: 'bg-sky-400' },
  approved: { label: 'معتمد ونهائي', tone: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
}

export const RESULT_OPTIONS = [
  { value: 'positive', label: 'إيجابي', tone: 'bg-rose-50 text-rose-700 border-rose-200', short: 'إيجابي' },
  { value: 'negative', label: 'سلبي', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200', short: 'سلبي' },
  { value: 'inconclusive', label: 'غير حاسم', tone: 'bg-amber-50 text-amber-700 border-amber-200', short: 'غير حاسم' },
  { value: 'invalid', label: 'غير صالح', tone: 'bg-slate-100 text-slate-600 border-slate-200', short: 'غير صالح' },
  { value: 'not_performed', label: 'لم يُجرَ', tone: 'bg-white text-slate-400 border-slate-200', short: 'لم يُجرَ' },
]

export const RESULT_MAP = Object.fromEntries(RESULT_OPTIONS.map((r) => [r.value, r]))

// الحالة الابتدائية لكل نتيجة جديدة — لا تُفسَّر كإيجابية أو سلبية
export const PENDING_LABEL = 'لم تُسجَّل بعد'

// بطاقات / طرق الفحص — كل مادة مرتبطة بالطرق التي يمكنها كشفها
export const TEST_CARDS = [
  { code: 'tlc', nameAr: 'كروماتوغرافيا الطبقة الرقيقة', nameEn: 'Thin Layer Chromatography (TLC)', abbr: 'TLC' },
  { code: 'immuno', nameAr: 'المقايسة المناعية', nameEn: 'Immunoassay (EMIT/ELISA)', abbr: 'IA' },
  { code: 'gcms', nameAr: 'كروماتوغرافيا الغاز / مطياف الكتلة', nameEn: 'Gas Chromatography–Mass Spectrometry (GC-MS)', abbr: 'GC-MS' },
  { code: 'lcmsms', nameAr: 'كروماتوغرافيا السائل / مطياف الكتلة', nameEn: 'Liquid Chromatography–Tandem MS (LC-MS/MS)', abbr: 'LC-MS/MS' },
  { code: 'hsgc', nameAr: 'الرأس الغازي', nameEn: 'Headspace Gas Chromatography', abbr: 'HS-GC' },
  { code: 'color', nameAr: 'اختبارات لونية نوعية', nameEn: 'Chemical Colour Tests', abbr: 'COL' },
  { code: 'aas', nameAr: 'مطيافية الامتصاص الذري', nameEn: 'Atomic Absorption Spectrometry (AAS)', abbr: 'AAS' },
]

export const TEST_MAP = Object.fromEntries(TEST_CARDS.map((t) => [t.code, t]))

export const DEFAULT_AUTHORITIES = ['مدني', 'نيابة', 'طوارئ']

export const DEFAULT_SAMPLES = ['بول', 'دم', 'قيء', 'بول ودم', 'بول ودم وقيء', 'بول وقيء', 'دم وقيء']

export const DEFAULT_LAB = {
  labName: 'الإدارة العامة للمختبرات الجنائية',
  deptName: 'معمل السموم الجنائية',
  address: 'القاهرة – شارع المختبرات الجنائية',
  phone: '022-000-0000',
  logoUrl: '',
  reportTitle: 'نتيجة الفحص المعملي',
  showFullId: false,
  signature1: 'الكيميائي المسؤول',
  signature2: 'مدير المعمل',
  signature3: 'الاستلام والتسجيل',
}

export const DEFAULT_NUMBERING = {
  monthly: true,
  start: 59863,
  end: 999999,
  length: 6,
  prefix: 'No.',
}

// ── قائمة المواد المرجعية ───────────────────────────────────────────────
// code = المعرّف الثابت للنظام، nameEn = الاسم العلمي المعتمد،
// tests = طرق الفحص القادرة على كشف المادة (لا تُفترض كل البطاقات لكل مادة)
export const SUBSTANCES = [
  // منشطات
  { code: 'amphetamine', nameEn: 'Amphetamine', nameAr: 'الأمفيتامين', group: 'المنشطات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'methamphetamine', nameEn: 'Methamphetamine', nameAr: 'الميثامفيتامين', group: 'المنشطات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'mdma', nameEn: '3,4-Methylenedioxymethamphetamine (MDMA)', nameAr: 'الإكستاسي', group: 'المنشطات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'cocaine', nameEn: 'Cocaine', nameAr: 'الكوكايين', group: 'المنشطات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'benzoylecgonine', nameEn: 'Benzoylecgonine', nameAr: 'بنزويل إيكجونين (ناتج الكوكايين)', group: 'المنشطات', tests: ['immuno', 'gcms'] },
  { code: 'ephedrine', nameEn: 'Ephedrine', nameAr: 'الإيفيدرين', group: 'المنشطات', tests: ['tlc', 'gcms'] },
  { code: 'caffeine', nameEn: 'Caffeine', nameAr: 'الكافيين', group: 'المنشطات', tests: ['tlc', 'gcms'] },
  { code: 'nicotine', nameEn: 'Nicotine', nameAr: 'النيكوتين', group: 'المنشطات', tests: ['tlc', 'gcms'] },
  { code: 'cotinine', nameEn: 'Cotinine', nameAr: 'الكوتينين (ناتج النيكوتين)', group: 'المنشطات', tests: ['immuno', 'gcms'] },

  // مخدرات ومهلوسات
  { code: 'cannabinoids', nameEn: 'Cannabinoids (Δ9-THC)', nameAr: 'الكانابينويدات (الحشيش)', group: 'المخدرات والمهلوسات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'k2', nameEn: 'K2 / Spice (Synthetic Cannabinoids)', nameAr: 'كي ٢ (كانابينويدات صناعية)', group: 'المخدرات والمهلوسات', tests: ['tlc', 'immuno', 'gcms', 'lcmsms'] },
  { code: 'thc_cooh', nameEn: '11-nor-Δ9-THC-COOH', nameAr: 'ناتج الحشيش THC-COOH', group: 'المخدرات والمهلوسات', tests: ['immuno', 'gcms'] },
  { code: 'ketamine', nameEn: 'Ketamine', nameAr: 'الكيتامين', group: 'المخدرات والمهلوسات', tests: ['tlc', 'gcms', 'lcmsms'] },
  { code: 'pcp', nameEn: 'Phencyclidine (PCP)', nameAr: 'الفينسيكليدين', group: 'المخدرات والمهلوسات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'lsd', nameEn: 'Lysergic acid diethylamide (LSD)', nameAr: 'ثنائي إيثيل أميد حمض الليسرجيك', group: 'المخدرات والمهلوسات', tests: ['lcmsms'] },
  { code: 'psilocybin', nameEn: 'Psilocybin', nameAr: 'السيلوسيبين', group: 'المخدرات والمهلوسات', tests: ['lcmsms'] },

  // أفيونات
  { code: 'morphine', nameEn: 'Morphine', nameAr: 'المورفين', group: 'الأفيونات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'codeine', nameEn: 'Codeine', nameAr: 'الكودايين', group: 'الأفيونات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'tramadol', nameEn: 'Tramadol', nameAr: 'الترامادول', group: 'الأفيونات', tests: ['tlc', 'gcms', 'lcmsms'] },
  { code: 'mam', nameEn: '6-Monoacetylmorphine (6-MAM)', nameAr: 'ناتج الهيروين', group: 'الأفيونات', tests: ['tlc', 'gcms'] },
  { code: 'methadone', nameEn: 'Methadone', nameAr: 'الميثادون', group: 'الأفيونات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'buprenorphine', nameEn: 'Buprenorphine', nameAr: 'البوبرينورفين', group: 'الأفيونات', tests: ['lcmsms'] },
  { code: 'fentanyl', nameEn: 'Fentanyl', nameAr: 'الفنتانيل', group: 'الأفيونات', tests: ['gcms', 'lcmsms'] },

  // مهدئات ومنومات
  { code: 'benzodiazepines', nameEn: 'Benzodiazepines', nameAr: 'البنزوديازيبينات', group: 'المهدئات والمنومات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'diazepam', nameEn: 'Diazepam', nameAr: 'الديازيبام', group: 'المهدئات والمنومات', tests: ['tlc', 'gcms', 'lcmsms'] },
  { code: 'barbiturates', nameEn: 'Barbiturates', nameAr: 'الباربيتيورات', group: 'المهدئات والمنومات', tests: ['tlc', 'immuno', 'gcms'] },
  { code: 'phenobarbital', nameEn: 'Phenobarbital', nameAr: 'الفينوباربيتال', group: 'المهدئات والمنومات', tests: ['tlc', 'gcms'] },
  { code: 'zolpidem', nameEn: 'Zolpidem', nameAr: 'الزولبيديم', group: 'المهدئات والمنومات', tests: ['tlc', 'lcmsms'] },
  { code: 'chloral_hydrate', nameEn: 'Chloral hydrate', nameAr: 'الهيدرات الكلورالية', group: 'المهدئات والمنومات', tests: ['color', 'gcms'] },
  { code: 'ghb', nameEn: 'Gamma-hydroxybutyric acid (GHB)', nameAr: 'جاما هيدروكسي بيوتيرات', group: 'المهدئات والمنومات', tests: ['lcmsms'] },

  // كحولات ومذيبات
  { code: 'ethanol', nameEn: 'Ethanol', nameAr: 'الإيثانول', group: 'الكحولات والمذيبات', tests: ['hsgc', 'gcms'] },
  { code: 'methanol', nameEn: 'Methanol', nameAr: 'الميثانول', group: 'الكحولات والمذيبات', tests: ['hsgc', 'gcms'] },
  { code: 'isopropanol', nameEn: 'Isopropanol', nameAr: 'الأيزوبروبانول', group: 'الكحولات والمذيبات', tests: ['hsgc', 'gcms'] },
  { code: 'acetone', nameEn: 'Acetone', nameAr: 'الأسيتون', group: 'الكحولات والمذيبات', tests: ['hsgc', 'gcms'] },

  // سموم ومبيدات
  { code: 'cyanide', nameEn: 'Cyanide', nameAr: 'السيانيد', group: 'السموم والمبيدات', tests: ['color', 'hsgc'] },
  { code: 'organophosphates', nameEn: 'Organophosphates', nameAr: 'مركبات الفوسفات العضوية', group: 'السموم والمبيدات', tests: ['tlc', 'gcms', 'color'] },
  { code: 'carbamates', nameEn: 'Carbamates', nameAr: 'مركبات الكاربامات', group: 'السموم والمبيدات', tests: ['tlc', 'lcmsms'] },
  { code: 'strychnine', nameEn: 'Strychnine', nameAr: 'الستركنين', group: 'السموم والمبيدات', tests: ['tlc', 'gcms', 'color'] },
  { code: 'warfarin', nameEn: 'Warfarin', nameAr: 'الوارفارين', group: 'السموم والمبيدات', tests: ['tlc', 'lcmsms'] },

  // معادن ثقيلة
  { code: 'arsenic', nameEn: 'Arsenic', nameAr: 'الزرنيخ', group: 'المعادن الثقيلة', tests: ['aas'] },
  { code: 'lead', nameEn: 'Lead', nameAr: 'الرصاص', group: 'المعادن الثقيلة', tests: ['aas'] },
  { code: 'mercury', nameEn: 'Mercury', nameAr: 'الزئبق', group: 'المعادن الثقيلة', tests: ['aas'] },
  { code: 'thallium', nameEn: 'Thallium', nameAr: 'الثاليوم', group: 'المعادن الثقيلة', tests: ['aas'] },
  { code: 'iron', nameEn: 'Iron', nameAr: 'الحديد', group: 'المعادن الثقيلة', tests: ['color', 'aas'] },
  { code: 'lithium', nameEn: 'Lithium', nameAr: 'الليثيوم', group: 'المعادن الثقيلة', tests: ['aas', 'color'] },

  // أدوية علاجية
  { code: 'paracetamol', nameEn: 'Paracetamol (Acetaminophen)', nameAr: 'الباراسيتامول', group: 'الأدوية العلاجية', tests: ['tlc', 'color', 'lcmsms'] },
  { code: 'salicylates', nameEn: 'Salicylates', nameAr: 'الساليسيلات', group: 'الأدوية العلاجية', tests: ['tlc', 'color'] },
  { code: 'carbamazepine', nameEn: 'Carbamazepine', nameAr: 'الكاربامازيبين', group: 'الأدوية العلاجية', tests: ['tlc', 'lcmsms'] },
  { code: 'phenytoin', nameEn: 'Phenytoin', nameAr: 'الفينيتوين', group: 'الأدوية العلاجية', tests: ['tlc', 'lcmsms'] },
  { code: 'valproic_acid', nameEn: 'Valproic acid', nameAr: 'حمض الفالبروييك', group: 'الأدوية العلاجية', tests: ['lcmsms'] },
  { code: 'pregabalin', nameEn: 'Pregabalin', nameAr: 'البريجابالين', group: 'الأدوية العلاجية', tests: ['lcmsms'] },
  { code: 'amitriptyline', nameEn: 'Amitriptyline', nameAr: 'الأميتريبتيلين', group: 'الأدوية العلاجية', tests: ['tlc', 'gcms', 'lcmsms'] },
  { code: 'tricyclics', nameEn: 'Tricyclic antidepressants', nameAr: 'مضادات الاكتئاب ثلاثية الحلقات', group: 'الأدوية العلاجية', tests: ['tlc', 'gcms'] },
  { code: 'chlorpromazine', nameEn: 'Chlorpromazine', nameAr: 'الكلوربرومازين', group: 'الأدوية العلاجية', tests: ['tlc', 'gcms'] },
  { code: 'chlorpheniramine', nameEn: 'Chlorpheniramine', nameAr: 'الكلورفينيرامين', group: 'الأدوية العلاجية', tests: ['tlc', 'gcms'] },
  { code: 'theophylline', nameEn: 'Theophylline', nameAr: 'الثيوفيلين', group: 'الأدوية العلاجية', tests: ['tlc', 'lcmsms'] },
  { code: 'digoxin', nameEn: 'Digoxin', nameAr: 'الديجوكسين', group: 'الأدوية العلاجية', tests: ['lcmsms'] },
]

// ── قواعد التعليقات المخبرية (نصوص مقترحة للمراجعة، لا تُعتمد تلقائياً) ──
export const COMMENT_RULES = [
  {
    id: 'stimulants',
    match: { group: 'المنشطات', positive: true },
    text: 'أظهر الفحص وجود إحدى مواد المنشطات في العينة المفحوصة. يُرجى مطابقة النتيجة مع البيانات الإكلينيكية وتقرير الاستلام، ويلزم تأكيد النتيجة بكروماتوغرافيا الغاز / مطياف الكتلة قبل الاعتماد النهائي.',
  },
  {
    id: 'cannabis',
    match: { codes: ['cannabinoids', 'thc_cooh'], positive: true },
    text: 'أظهر الفحص وجود كانابينويدات (مشتقات الحشيش) في العينة المفحوصة، وهي نتيجة تستلزم التأكيد بالطرق الكروماتوغرافية المعتمدة ومراجعة الكيميائي المختص.',
  },
  {
    id: 'opioids',
    match: { group: 'الأفيونات', positive: true },
    text: 'أظهر الفحص وجود إحدى المواد الأفيونية في العينة. يجب التمييز بين الاستخدام العلاجي والتناول غير المشروع بالرجوع إلى التاريخ الدوائي والبيانات المصاحبة للقضية.',
  },
  {
    id: 'benzo',
    match: { codes: ['benzodiazepines', 'diazepam', 'phenobarbital', 'barbiturates'], positive: true },
    text: 'أظهر الفحص وجود مهدئات / منومات من مجموعة البنزوديازيبينات أو الباربيتيورات في العينة المفحوصة. يوصى بتحديد التركيز الكمي في حال توفر العينة.',
  },
  {
    id: 'alcohol',
    match: { group: 'الكحولات والمذيبات', positive: true },
    text: 'أظهر الفحص وجود كحول / مذيب عضوي في العينة المفحوصة. يُراعى عند التفسير احتمال التكوّن الداخلي أو التلوث بالتعفن، ويلزم إجراء الضبط اللازم قبل الاعتماد.',
  },
  {
    id: 'poison',
    match: { group: 'السموم والمبيدات', positive: true },
    text: 'أظهر الفحص وجود مادة سامة / من مركبات المبيدات في العينة المفحوصة، وهي حالة تستوجب الإبلاغ العاجل للجهة المحيلة ومطابقة العينة وطريقة الحفظ.',
  },
  {
    id: 'metals',
    match: { group: 'المعادن الثقيلة', positive: true },
    text: 'أظهر الفحص وجود معدن ثقيل في العينة المفحوصة بتركيز يتجاوز الحد المرجعي المعتمد بالمعمل، ويلزم إجراء تحليل كمي وتكرار القياس.',
  },
  {
    id: 'inconclusive',
    match: { anyInconclusive: true },
    text: 'توجد نتائج غير حاسمة / غير صالحة في بعض الفحوص؛ يوصى بإعادة سحب عينة جديدة وإعادة الفحص بطرق تأكيدية، ولا تُعد النتيجة نهائية قبل ذلك.',
  },
  {
    id: 'allnegative',
    match: { allNegative: true },
    text: 'لم يُكشف عن أي من المواد المشمولة في الفحص في العينة / العينات المفحوصة ضمن حدود حساسية الطرق المستخدمة، ولا يمكن استبعاد وجود مواد أخرى خارج نطاق الفحص.',
  },
]

export const ALL_GROUPS = [...new Set(SUBSTANCES.map((s) => s.group))]

// ── ملفات الفحص الافتراضية حسب الجهة المحيلة ──────────────────────────
// ترتيب المواد داخل كل ملف هو ترتيب ظهورها في شاشة النتائج والتقرير.
export const PROFILE_KEYS = [
  { key: 'civilian', label: 'مدني' },
  { key: 'prosecution', label: 'نيابة' },
  { key: 'emergency', label: 'طوارئ' },
]

export const PROFILE_LABEL = Object.fromEntries(PROFILE_KEYS.map((p) => [p.key, p.label]))

export const DEFAULT_PROFILES = {
  civilian: ['cannabinoids', 'tramadol', 'cocaine', 'benzodiazepines'],
  prosecution: ['cocaine', 'cannabinoids', 'amphetamine', 'methamphetamine', 'benzodiazepines', 'tramadol', 'k2'],
  emergency: [],
}

// الجهة المحيلة (نص حر قابل للتعديل) ← ملف الفحص الافتراضي
export function authorityProfileKey(authority) {
  const v = String(authority || '').trim()
  if (!v) return 'civilian'
  if (v.includes('نياب')) return 'prosecution'
  if (v.includes('طوار')) return 'emergency'
  return 'civilian'
}

// ── دورة حياة القضية (تتبع الإجراءات والاستلام) ────────────────────────
export const TRACKING_STATES = [
  { key: 'registered', label: 'مسجّلة', tone: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  { key: 'sample_collected', label: 'تم سحب العينة', tone: 'bg-sky-50 text-sky-700', dot: 'bg-sky-400' },
  { key: 'in_progress', label: 'تحت التحليل', tone: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-400' },
  { key: 'results_entered', label: 'تم إدخال النتائج', tone: 'bg-amber-50 text-amber-700', dot: 'bg-amber-400' },
  { key: 'chemist_review', label: 'مراجعة الكيميائي', tone: 'bg-cyan-50 text-cyan-700', dot: 'bg-cyan-400' },
  { key: 'report_ready', label: 'التقرير جاهز', tone: 'bg-teal-50 text-teal-700', dot: 'bg-teal-500' },
  { key: 'notified', label: 'تم إبلاغ المفحوص', tone: 'bg-violet-50 text-violet-700', dot: 'bg-violet-400' },
  { key: 'collected', label: 'تم الاستلام', tone: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
]
export const TRACKING_LABEL = Object.fromEntries(TRACKING_STATES.map((t) => [t.key, t.label]))
export const TRACKING_MAP = Object.fromEntries(TRACKING_STATES.map((t) => [t.key, t]))

// ── أنواع المستندات المرفقة ────────────────────────────────────────────
export const DOC_KINDS = [
  { key: 'national_id', label: 'صورة بطاقة الرقم القومي', scan: true },
  { key: 'passport', label: 'صورة جواز السفر', scan: true },
  { key: 'face', label: 'صورة الوجه الشخصية', face: true },
  { key: 'criminal_print', label: 'صورة البرنت الجنائي', scan: true },
  { key: 'referral', label: 'مستندات الإحالة الرسمية', scan: true },
  { key: 'prescription', label: 'روشتة / تقرير طبي رسمي', scan: true },
  { key: 'positive_doc', label: 'مستند نتيجة إيجابية', scan: true },
  { key: 'negative_doc', label: 'مستند نتيجة سلبية', scan: true },
  { key: 'correspondence', label: 'مراسلات رسمية', scan: true },
  { key: 'lab_record', label: 'سجلات معملية مساندة', scan: true },
  { key: 'other', label: 'مستندات إضافية', scan: true },
]
export const DOC_KIND_MAP = Object.fromEntries(DOC_KINDS.map((d) => [d.key, d]))

export const BIOMETRIC_KINDS = [
  { key: 'fingerprint', label: 'بصمة إصبع' },
  { key: 'face', label: 'صورة وجه' },
]

export const LEGAL_BASES = [
  { key: 'referral', label: 'إحالة رسمية من جهة قضائية' },
  { key: 'consent', label: 'موافقة موثقة من صاحب الشأن' },
  { key: 'emergency', label: 'حالة طارئة موثقة' },
  { key: 'law', label: 'سند قانوني آخر (يُذكر في الملاحظات)' },
]

// ── بطاقات التحليل وأسعارها (القيم الأساسية والخصومات المعتمدة) ────────
// pct تُحسب بدقة عالية وتُعرض بمنزلتين عشريتين، والمبلغ النهائي يُقرَّب لأقرب جنيه.
export const DEFAULT_PRICE_CARDS = [
  {
    key: 'seven',
    label: 'بطاقة سبع لوحات',
    panels: 7,
    basePrice: 450,
    tiers: [
      { label: 'السعر الأساسي', amount: 450 },
      { label: 'خصم ١', amount: 405 },
      { label: 'خصم ٢', amount: 380 },
    ],
  },
  {
    key: 'five',
    label: 'بطاقة خمس لوحات',
    panels: 5,
    basePrice: 375,
    tiers: [
      { label: 'السعر الأساسي', amount: 375 },
      { label: 'خصم ١', amount: 335 },
      { label: 'خصم ٢', amount: 320 },
    ],
  },
  {
    key: 'four',
    label: 'بطاقة أربع لوحات',
    panels: 4,
    basePrice: 300,
    tiers: [
      { label: 'السعر الأساسي', amount: 300 },
      { label: 'خصم ١', amount: 275 },
      { label: 'خصم ٢', amount: 255 },
    ],
  },
]

export const PAYMENT_METHODS = [
  { key: 'cash', label: 'نقدي' },
  { key: 'electronic', label: 'دفع إلكتروني' },
  { key: 'instapay', label: 'إنستاباي / تحويل' },
  { key: 'wallet', label: 'محفظة إلكترونية' },
  { key: 'other', label: 'أخرى' },
]
export const PAYMENT_METHOD_MAP = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.key, m.label]))

export const PAYMENT_STATUS = {
  unpaid: { label: 'غير مسددة', tone: 'bg-rose-50 text-rose-700 border-rose-200' },
  partial: { label: 'مسددة جزئياً', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  paid: { label: 'مسددة بالكامل', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  refunded: { label: 'مستردة', tone: 'bg-slate-100 text-slate-600 border-slate-200' },
  cancelled: { label: 'ملغاة', tone: 'bg-slate-100 text-slate-500 border-slate-200' },
}

// ── المخزون ────────────────────────────────────────────────────────────
export const INVENTORY_CATEGORIES = [
  { key: 'card7', label: 'بطاقات سبع لوحات' },
  { key: 'card5', label: 'بطاقات خمس لوحات' },
  { key: 'card4', label: 'بطاقات أربع لوحات' },
  { key: 'card_single', label: 'بطاقات فحص مفردة' },
  { key: 'reagent', label: 'كواشف معملية' },
  { key: 'consumable', label: 'مستهلكات' },
  { key: 'other', label: 'مستلزمات أخرى' },
]
export const INVENTORY_CATEGORY_MAP = Object.fromEntries(INVENTORY_CATEGORIES.map((c) => [c.key, c.label]))

export const CARD_USAGE_STATES = [
  { key: 'selected', label: 'مختارة', tone: 'bg-slate-100 text-slate-600' },
  { key: 'issued', label: 'مصروفة', tone: 'bg-amber-50 text-amber-700' },
  { key: 'consumed', label: 'مستهلكة فعلياً', tone: 'bg-emerald-50 text-emerald-700' },
  { key: 'wasted', label: 'تالفة / هالكة', tone: 'bg-rose-50 text-rose-700' },
]

// ── التحليل المساعد لصور TLC ───────────────────────────────────────────
export const TLC_CLASSES = [
  { key: 'candidate_positive', label: 'مرشّح إيجابي', tone: 'bg-rose-50 text-rose-700 border-rose-200' },
  { key: 'candidate_negative', label: 'مرشّح سلبي', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { key: 'inconclusive', label: 'غير حاسم', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  { key: 'poor_quality', label: 'جودة صورة ضعيفة', tone: 'bg-slate-100 text-slate-600 border-slate-200' },
  { key: 'out_of_distribution', label: 'خارج نطاق المعايرة', tone: 'bg-violet-50 text-violet-700 border-violet-200' },
]
export const TLC_CLASS_MAP = Object.fromEntries(TLC_CLASSES.map((c) => [c.key, c]))
