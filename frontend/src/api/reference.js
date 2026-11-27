// Seeded reference data. Mirrors the knowledge-layer vocabulary
// (FieldOfStudy, QualificationLevel, Province, Area, EmploymentStatus, Skill, DocumentType).
// In live mode these come from GET /reference/*; the codes must match the backend seed.

export const FIELDS = [
  { code: 'stem', name: 'STEM', parent: null },
  { code: 'ict', name: 'ICT', parent: 'stem' },
  { code: 'cs', name: 'Computer Science', parent: 'ict' },
  { code: 'it', name: 'Information Technology', parent: 'ict' },
  { code: 'is', name: 'Information Systems', parent: 'ict' },
  { code: 'data_science', name: 'Data Science', parent: 'ict' },
  { code: 'maths', name: 'Mathematics & Statistics', parent: 'stem' },
  { code: 'eng', name: 'Engineering', parent: 'stem' },
  { code: 'eng_elec', name: 'Electrical Engineering', parent: 'eng' },
  { code: 'eng_civil', name: 'Civil Engineering', parent: 'eng' },
  { code: 'commerce', name: 'Commerce', parent: null },
  { code: 'accounting', name: 'Accounting', parent: 'commerce' },
  { code: 'marketing', name: 'Marketing', parent: 'commerce' },
  { code: 'humanities', name: 'Humanities', parent: null },
  { code: 'education', name: 'Education', parent: 'humanities' },
];

// Profile picker label -> NQF level (Frontend overview v0.2, Screen 2)
export const QUALIFICATIONS = [
  { nqf: 4, name: 'Matric (NSC)' },
  { nqf: 5, name: 'Higher Certificate' },
  { nqf: 6, name: 'Diploma' },
  { nqf: 7, name: "Bachelor's degree / Advanced Diploma" },
  { nqf: 8, name: 'Honours / Postgraduate Diploma' },
  { nqf: 9, name: "Master's degree" },
  { nqf: 10, name: 'Doctorate' },
];

export const PROVINCES = [
  { code: 'GP', name: 'Gauteng' },
  { code: 'WC', name: 'Western Cape' },
  { code: 'KZN', name: 'KwaZulu-Natal' },
  { code: 'EC', name: 'Eastern Cape' },
  { code: 'FS', name: 'Free State' },
  { code: 'LP', name: 'Limpopo' },
  { code: 'MP', name: 'Mpumalanga' },
  { code: 'NW', name: 'North West' },
  { code: 'NC', name: 'Northern Cape' },
];

export const AREAS = [
  { code: 'soweto', name: 'Soweto', province: 'GP' },
  { code: 'johannesburg', name: 'Johannesburg', province: 'GP' },
  { code: 'tshwane', name: 'Tshwane', province: 'GP' },
  { code: 'ekurhuleni', name: 'Ekurhuleni', province: 'GP' },
  { code: 'cape_town', name: 'Cape Town', province: 'WC' },
  { code: 'khayelitsha', name: 'Khayelitsha', province: 'WC' },
  { code: 'durban', name: 'Durban', province: 'KZN' },
  { code: 'umlazi', name: 'Umlazi', province: 'KZN' },
  { code: 'gqeberha', name: 'Gqeberha', province: 'EC' },
  { code: 'mthatha', name: 'Mthatha', province: 'EC' },
  { code: 'bloemfontein', name: 'Bloemfontein', province: 'FS' },
  { code: 'polokwane', name: 'Polokwane', province: 'LP' },
  { code: 'mbombela', name: 'Mbombela', province: 'MP' },
  { code: 'mahikeng', name: 'Mahikeng', province: 'NW' },
  { code: 'kimberley', name: 'Kimberley', province: 'NC' },
];

export const STATUSES = [
  { code: 'student', name: 'Student' },
  { code: 'unemployed', name: 'Unemployed' },
  { code: 'employed', name: 'Employed' },
  { code: 'self_employed', name: 'Self-employed' },
];

export const SKILLS = [
  { code: 'python', name: 'Python' },
  { code: 'sql', name: 'SQL' },
  { code: 'excel', name: 'Excel' },
  { code: 'cloud_fundamentals', name: 'Cloud fundamentals' },
  { code: 'cybersecurity_basics', name: 'Cybersecurity basics' },
  { code: 'networking', name: 'Networking' },
  { code: 'customer_service', name: 'Customer service' },
  { code: 'digital_marketing', name: 'Digital marketing' },
];

export const DOC_TYPES = [
  { code: 'cv', name: 'CV', certified: false },
  { code: 'certified_id', name: 'Certified ID copy', certified: true },
  { code: 'transcript', name: 'Academic transcript', certified: false },
  { code: 'degree_certificate', name: 'Certified degree certificate', certified: true },
  { code: 'matric_certificate', name: 'Certified matric certificate', certified: true },
];

export const INTERESTS = [
  { code: 'job', name: 'Jobs' },
  { code: 'learnership', name: 'Learnerships' },
  { code: 'bursary', name: 'Bursaries' },
  { code: 'internship', name: 'Internships' },
  { code: 'funding', name: 'Funding' },
];

// "What do you want to become?" goals. Opportunities, events and programmes are tagged with these.
export const GOALS = [
  { code: 'software_dev', name: 'Software developer' },
  { code: 'data_analyst', name: 'Data analyst / scientist' },
  { code: 'cloud_engineer', name: 'Cloud engineer' },
  { code: 'cyber_analyst', name: 'Cybersecurity analyst' },
  { code: 'it_support', name: 'IT support technician' },
  { code: 'teacher', name: 'Teacher' },
  { code: 'engineer', name: 'Engineer' },
  { code: 'founder', name: 'Start my own business' },
];
export const goalName = (c) => GOALS.find((g) => g.code === c)?.name ?? c;

// Role levels a recruiter can hire for. min_years pre-fills the EXPERIENCE rule.
export const LEVELS = [
  { code: 'graduate', name: 'Graduate / entry', hint: '0 years', min_years: 0 },
  { code: 'junior', name: 'Junior', hint: '1–2 years', min_years: 1 },
  { code: 'intermediate', name: 'Intermediate', hint: '3–5 years', min_years: 3 },
];
export const levelName = (c) => LEVELS.find((l) => l.code === c)?.name ?? c;
export const levelOfYears = (y) => (y >= 3 ? 'intermediate' : y >= 1 ? 'junior' : 'graduate');

export const byCode = (list, code) => list.find((x) => x.code === code);
export const fieldName = (c) => byCode(FIELDS, c)?.name ?? c;
export const areaName = (c) => byCode(AREAS, c)?.name ?? c;
export const provinceName = (c) => byCode(PROVINCES, c)?.name ?? c;
export const skillName = (c) => byCode(SKILLS, c)?.name ?? c;
export const docName = (c) => byCode(DOC_TYPES, c)?.name ?? c;
export const statusName = (c) => byCode(STATUSES, c)?.name ?? c;
export const qualName = (n) => QUALIFICATIONS.find((q) => q.nqf === n)?.name ?? `NQF ${n}`;
export const typeName = (c) => ({ job: 'Job', learnership: 'Learnership', bursary: 'Bursary', internship: 'Internship', funding: 'Funding', graduate_programme: 'Graduate programme', hackathon: 'Hackathon', competition: 'Competition', short_course: 'Short course', workshop: 'Workshop', volunteering: 'Volunteering', fellowship: 'Fellowship' })[c] ?? c;

/** FieldOfStudy SUBFIELD_OF walk: ['cs','ict','stem'] */
export function fieldPath(code) {
  const out = [];
  let cur = byCode(FIELDS, code);
  while (cur) {
    out.push(cur.code);
    cur = cur.parent ? byCode(FIELDS, cur.parent) : null;
  }
  return out;
}
