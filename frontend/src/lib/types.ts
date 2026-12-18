/** Shapes returned by the API. Keep in sync with backend public projections. */

export type BoardCategory = 'central' | 'state' | 'other';
export type BoardAvailability = 'live' | 'coming_soon';
export type JurisdictionType = 'national' | 'state' | 'union_territory';
export type SchoolStage = 'foundation' | 'middle' | 'secondary' | 'senior_secondary';

export interface Jurisdiction {
  _id: string;
  name: string;
  code: string;
  slug: string;
  type: JurisdictionType;
  boardCount?: number;
}

export interface Medium {
  _id: string;
  name: string;
  nativeName?: string;
  code: string;
}

export interface Board {
  _id: string;
  name: string;
  abbreviation: string;
  slug: string;
  category: BoardCategory;
  description?: string;
  officialWebsite?: string;
  classes: number[];
  streams: string[];
  availability: BoardAvailability;
  jurisdiction: Pick<Jurisdiction, '_id' | 'name' | 'code' | 'slug' | 'type'>;
  mediums: Medium[];
  verification?: { status: 'pending' | 'verified' | 'needs_update'; checkedAt?: string };
  examPattern?: string;
  updatedAt: string;
}

export interface BoardClass {
  level: number;
  label: string;
  stage: SchoolStage;
  streams: string[];
}

export type UserStatus = 'active' | 'pending_guardian_consent' | 'disabled' | 'deletion_requested';
export type Stream = 'science' | 'commerce' | 'humanities';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: string;
  permissions: string[];
  status: UserStatus;
  ageGroup: 'under_18' | 'adult';
  guardian?: { email?: string; consentedAt?: string; requestedAt?: string };
  preferences: {
    board?: Pick<Board, '_id' | 'name' | 'abbreviation' | 'slug' | 'category'>;
    jurisdiction?: Pick<Jurisdiction, '_id' | 'name' | 'code'>;
    medium?: Medium;
    classLevel?: number;
    session?: string;
    stream?: Stream;
  };
  stage?: SchoolStage;
  onboardingCompleted: boolean;
  plan?: 'free' | 'premium';
  dailyGoalMinutes?: number;
  createdAt: string;
}

export interface AuthResponse {
  user: PublicUser;
  accessToken: string;
}
