/**
 * Reference data for the initial seed.
 *
 * This is structural data (states, languages, the national boards' names),
 * NOT educational content. Board entries are seeded with
 * verification.status = "pending" and availability = "coming_soon":
 * an admin must confirm details against the official website, and a board
 * only becomes "live" once verified content is published for it.
 *
 * State boards are intentionally NOT seeded — admins add them through the CMS
 * with their official source, so nothing here is guessed.
 */

export const JURISDICTIONS = [
  { name: 'All India', code: 'IN', type: 'national' },
  // States (28)
  { name: 'Andhra Pradesh', code: 'AP', type: 'state' },
  { name: 'Arunachal Pradesh', code: 'AR', type: 'state' },
  { name: 'Assam', code: 'AS', type: 'state' },
  { name: 'Bihar', code: 'BR', type: 'state' },
  { name: 'Chhattisgarh', code: 'CG', type: 'state' },
  { name: 'Goa', code: 'GA', type: 'state' },
  { name: 'Gujarat', code: 'GJ', type: 'state' },
  { name: 'Haryana', code: 'HR', type: 'state' },
  { name: 'Himachal Pradesh', code: 'HP', type: 'state' },
  { name: 'Jharkhand', code: 'JH', type: 'state' },
  { name: 'Karnataka', code: 'KA', type: 'state' },
  { name: 'Kerala', code: 'KL', type: 'state' },
  { name: 'Madhya Pradesh', code: 'MP', type: 'state' },
  { name: 'Maharashtra', code: 'MH', type: 'state' },
  { name: 'Manipur', code: 'MN', type: 'state' },
  { name: 'Meghalaya', code: 'ML', type: 'state' },
  { name: 'Mizoram', code: 'MZ', type: 'state' },
  { name: 'Nagaland', code: 'NL', type: 'state' },
  { name: 'Odisha', code: 'OD', type: 'state' },
  { name: 'Punjab', code: 'PB', type: 'state' },
  { name: 'Rajasthan', code: 'RJ', type: 'state' },
  { name: 'Sikkim', code: 'SK', type: 'state' },
  { name: 'Tamil Nadu', code: 'TN', type: 'state' },
  { name: 'Telangana', code: 'TS', type: 'state' },
  { name: 'Tripura', code: 'TR', type: 'state' },
  { name: 'Uttar Pradesh', code: 'UP', type: 'state' },
  { name: 'Uttarakhand', code: 'UK', type: 'state' },
  { name: 'West Bengal', code: 'WB', type: 'state' },
  // Union Territories (8)
  { name: 'Andaman and Nicobar Islands', code: 'AN', type: 'union_territory' },
  { name: 'Chandigarh', code: 'CH', type: 'union_territory' },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', code: 'DH', type: 'union_territory' },
  { name: 'Delhi', code: 'DL', type: 'union_territory' },
  { name: 'Jammu and Kashmir', code: 'JK', type: 'union_territory' },
  { name: 'Ladakh', code: 'LA', type: 'union_territory' },
  { name: 'Lakshadweep', code: 'LD', type: 'union_territory' },
  { name: 'Puducherry', code: 'PY', type: 'union_territory' },
] as const;

export const MEDIUMS = [
  { name: 'English', nativeName: 'English', code: 'en', script: 'Latin' },
  { name: 'Hindi', nativeName: 'हिन्दी', code: 'hi', script: 'Devanagari' },
  { name: 'Assamese', nativeName: 'অসমীয়া', code: 'as', script: 'Bengali-Assamese' },
  { name: 'Bengali', nativeName: 'বাংলা', code: 'bn', script: 'Bengali-Assamese' },
  { name: 'Gujarati', nativeName: 'ગુજરાતી', code: 'gu', script: 'Gujarati' },
  { name: 'Kannada', nativeName: 'ಕನ್ನಡ', code: 'kn', script: 'Kannada' },
  { name: 'Malayalam', nativeName: 'മലയാളം', code: 'ml', script: 'Malayalam' },
  { name: 'Marathi', nativeName: 'मराठी', code: 'mr', script: 'Devanagari' },
  { name: 'Odia', nativeName: 'ଓଡ଼ିଆ', code: 'or', script: 'Odia' },
  { name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', code: 'pa', script: 'Gurmukhi' },
  { name: 'Tamil', nativeName: 'தமிழ்', code: 'ta', script: 'Tamil' },
  { name: 'Telugu', nativeName: 'తెలుగు', code: 'te', script: 'Telugu' },
  { name: 'Urdu', nativeName: 'اردو', code: 'ur', script: 'Perso-Arabic' },
] as const;

export const NATIONAL_BOARDS = [
  {
    name: 'Central Board of Secondary Education',
    abbreviation: 'CBSE',
    slug: 'cbse',
    category: 'central',
    officialWebsite: 'https://www.cbse.gov.in',
    classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    mediums: ['en', 'hi'],
    streams: ['science', 'commerce', 'humanities'],
    sortOrder: 1,
  },
  {
    name: 'Council for the Indian School Certificate Examinations',
    abbreviation: 'CISCE',
    slug: 'cisce',
    category: 'central',
    description: 'Conducts the ICSE (Class 10) and ISC (Class 12) examinations.',
    officialWebsite: 'https://cisce.org',
    classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    mediums: ['en'],
    streams: ['science', 'commerce', 'humanities'],
    sortOrder: 2,
  },
  {
    name: 'National Institute of Open Schooling',
    abbreviation: 'NIOS',
    slug: 'nios',
    category: 'other',
    description: 'Open schooling at secondary and senior secondary level.',
    officialWebsite: 'https://www.nios.ac.in',
    classes: [10, 12],
    mediums: ['en', 'hi'],
    streams: [],
    sortOrder: 3,
  },
] as const;
