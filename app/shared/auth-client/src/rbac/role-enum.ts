// Port verbatim từ doltech libs/core/src/lib/roles/RoleEnum.ts (lines 1-82).
// Thuần data, không React. HOI-98 [doltech-map] RBAC roles/auth-v2.

// doltech RoleEnum.ts line 1-26
const values = {
  ENGINEER: 'Engineer',
  MARKETER: 'Marketer',
  TEACHER: 'Teacher',
  TA: 'Assignment TA',
  ORC_MANAGER: 'Course Data Entry',
  ONLINE_TESTS_INPUT: 'Data Entry',
  PROGRAM_DIRECTOR: 'Program Director',
  DATA_ENTRY_DOL_ENGLISH: 'Data Entry DolEnglish',
  MARKETER_DOL_ENGLISH: 'Marketer DolEnglish',
  DATA_ENTRY_DICTIONARY: 'Data Entry Từ Điển',
  MARKETER_DICTIONARY: 'Marketer Từ Điển',
  ENTRANCE_TEST_MANAGER: 'EC/CS',
  TA_TM: 'TA/TM',
  CDCM: 'CD/CM',
  DATA_ENTRY_GRAMMAR: 'Data Entry Grammar',
  MARKETER_GRAMMAR: 'Marketer Grammar',
  POLICE: 'Police',
  EC_X_UEF: 'EC/CS',

  ONLINE_TESTS_CHINA_INPUT: 'Data Entry China',
  MARKETER_CHINA: 'Marketer China',

  ONLINE_TESTS_GLOBAL_INPUT: 'Data Entry Global',
  MARKETER_GLOBAL: 'Marketer Global',
} as const;

// doltech RoleEnum.ts lines 28-57 — 26 keys (đếm tay 26 dòng key)
export const RoleEnum = {
  ENGINEER: 'ENGINEER',
  MARKETER: 'MARKETER',
  TEACHER: 'TEACHER',
  ORC_MANAGER: 'ORC_MANAGER',
  ONLINE_TESTS_INPUT: 'ONLINE_TESTS_INPUT',
  CDCM: 'CDCM',
  PROGRAM_DIRECTOR: 'PROGRAM_DIRECTOR',
  DATA_ENTRY_DOL_ENGLISH: 'DATA_ENTRY_DOL_ENGLISH',
  MARKETER_DOL_ENGLISH: 'MARKETER_DOL_ENGLISH',
  DATA_ENTRY_DICTIONARY: 'DATA_ENTRY_DICTIONARY',
  MARKETER_DICTIONARY: 'MARKETER_DICTIONARY',
  ENTRANCE_TEST_MANAGER: 'ENTRANCE_TEST_MANAGER',
  TA_TM: 'TA_TM',
  DATA_ENTRY_GRAMMAR: 'DATA_ENTRY_GRAMMAR',
  MARKETER_GRAMMAR: 'MARKETER_GRAMMAR',
  CS: 'CS',
  MARKETING: 'MARKETING',
  POLICE: 'POLICE',
  EC_X_UEF: 'EC_X_UEF',

  MARKETER_CHINA: 'MARKETER_CHINA',
  ONLINE_TESTS_CHINA_INPUT: 'ONLINE_TESTS_CHINA_INPUT',

  ONLINE_TESTS_GLOBAL_INPUT: 'ONLINE_TESTS_GLOBAL_INPUT',
  MARKETER_GLOBAL: 'MARKETER_GLOBAL',
  REFERRAL_ADMIN: 'REFERRAL_ADMIN',
  REFERRER: 'REFERRER',
  SALE_ADMIN: 'SALE_ADMIN',
} as const;

export type RoleEnum = (typeof RoleEnum)[keyof typeof RoleEnum];

// doltech RoleEnum.ts lines 61-62
export const EC_CS_UNIVERSITY_ROLE = [RoleEnum.EC_X_UEF];
export const EC_CS_ROLE = [RoleEnum.ENTRANCE_TEST_MANAGER, RoleEnum.EC_X_UEF];

// doltech RoleEnum.ts lines 64-67
export const ECRoleEnum = {
  ENTRANCE_TEST_MANAGER: 'ENTRANCE_TEST_MANAGER',
  EC_X_UEF: 'EC_X_UEF',
} as const;

export type ECRoleEnum = (typeof ECRoleEnum)[keyof typeof ECRoleEnum];

// doltech RoleEnum.ts lines 69-72
const ecRoleValues = {
  ENTRANCE_TEST_MANAGER: 'DOL English',
  EC_X_UEF: 'UEF',
};

// doltech RoleEnum.ts lines 76-82
export const getRoleEnumTextByKey = (key: string): string => {
  return (values as Record<string, string>)[key] || key;
};

export const getEcRoleEnumTextByKey = (key: string): string => {
  return ecRoleValues[key] || key;
};
