import { pgTable, text, timestamp, boolean, integer, jsonb } from 'drizzle-orm/pg-core';

// User table - Better Auth base + custom fields
export const user = pgTable('user', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text('name'),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),

  // Custom fields per CONTEXT.md
  displayName: text('display_name'), // Optional, auto-import from Discord
  signupSource: text('signup_source'), // 'email' | 'discord'
  deletedAt: timestamp('deleted_at'), // Soft delete

  // Credit system
  creditBalance: integer('credit_balance').notNull().default(0),
});

// Session table - Better Auth requirement
export const session = pgTable('session', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

// Account table - Better Auth requirement for OAuth
export const account = pgTable('account', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(), // 'credential' or 'discord'
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'), // Hashed password for credential provider
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Verification table - Better Auth requirement for email verification
export const verification = pgTable('verification', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  identifier: text('identifier').notNull(), // email address
  value: text('value').notNull(), // verification token
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Transaction types for the type field
// 'signup_bonus' - Initial credits on account creation
// 'chapter_read' - Deduction for dubbing a chapter

export const transactions = pgTable('transactions', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  amount: integer('amount').notNull(), // Positive for additions, negative for deductions
  type: text('type').notNull(), // 'signup_bonus' | 'chapter_read'
  description: text('description').notNull(),

  // Metadata for chapter_read transactions (null for signup_bonus)
  mangaTitle: text('manga_title'),
  chapterNumber: text('chapter_number'),
  platform: text('platform'), // 'webtoon' | 'tapas' | 'mangadex'
  sourceUrl: text('source_url'),
  cached: boolean('cached'), // true = 2 credits (cached), false = 4 credits (new)

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Create compound index for efficient user transaction queries
// Note: Index will be created via migration, documented here for clarity
// CREATE INDEX idx_transactions_user_created ON transactions(user_id, created_at DESC);

// Dialog extraction types for cache storage
export interface DialogBox {
  text: string;
  sequence: number;
  type: 'speech' | 'thought' | 'narration' | 'sfx' | 'whisper' | 'shout';
}

export interface PanelExtraction {
  panelIndex: number;
  imageHash: string;
  dialogs: DialogBox[];
}

// Chapter cache table - stores extraction results per chapter
export const chapterCache = pgTable('chapter_cache', {
  // Composite key: platform:series:chapter (e.g., "webtoon:tower-of-god:ep-523")
  cacheKey: text('cache_key').primaryKey(),

  // All panel extractions as JSON blob (atomic chapter storage)
  extractions: jsonb('extractions').$type<PanelExtraction[]>().notNull(),

  // Provenance metadata
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  modelVersion: text('model_version').notNull(),
  accessCount: integer('access_count').default(0).notNull(),
  lastAccessed: timestamp('last_accessed'),
});
