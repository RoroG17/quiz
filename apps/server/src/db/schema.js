import { relations, sql } from 'drizzle-orm'
import {
  boolean,
  check,
  char,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar
} from 'drizzle-orm/pg-core'

/**
 * Modèle de données (spec technique, section 4).
 * Les migrations SQL sont générées dans /drizzle avec `npm run db:generate`.
 */

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow()

export const sessionStatus = pgEnum('session_status', [
  'LOBBY',
  'QUESTION',
  'REVEAL',
  'LEADERBOARD',
  'FINISHED',
  'CANCELLED'
])

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 254 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: varchar('display_name', { length: 60 }).notNull(),
  createdAt: createdAt()
})

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: createdAt()
  },
  t => [index('refresh_tokens_user_idx').on(t.userId)]
)

export const quizzes = pgTable(
  'quizzes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 120 }).notNull(),
    description: varchar('description', { length: 500 }),
    defaultTimeLimit: smallint('default_time_limit').notNull().default(20),
    parentQuizId: uuid('parent_quiz_id'),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  t => [index('quizzes_owner_idx').on(t.ownerId)]
)

export const questions = pgTable(
  'questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    quizId: uuid('quiz_id')
      .notNull()
      .references(() => quizzes.id, { onDelete: 'cascade' }),
    position: smallint('position').notNull(),
    text: varchar('text', { length: 300 }).notNull(),
    timeLimitS: smallint('time_limit_s').notNull().default(20),
    points: integer('points').notNull().default(1000),
    imageUrl: text('image_url')
  },
  t => [
    uniqueIndex('questions_quiz_position_uq').on(t.quizId, t.position),
    check('questions_time_limit_ck', sql`${t.timeLimitS} BETWEEN 5 AND 120`),
    check('questions_points_ck', sql`${t.points} BETWEEN 0 AND 2000`)
  ]
)

export const choices = pgTable(
  'choices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    position: smallint('position').notNull(),
    label: varchar('label', { length: 120 }).notNull(),
    isCorrect: boolean('is_correct').notNull()
  },
  t => [
    uniqueIndex('choices_question_position_uq').on(t.questionId, t.position),
    check('choices_position_ck', sql`${t.position} BETWEEN 0 AND 3`)
  ]
)

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    quizId: uuid('quiz_id')
      .notNull()
      .references(() => quizzes.id, { onDelete: 'cascade' }),
    hostId: uuid('host_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pin: char('pin', { length: 6 }).notNull(),
    status: sessionStatus('status').notNull().default('LOBBY'),
    currentIndex: smallint('current_index').notNull().default(-1),
    locked: boolean('locked').notNull().default(false),
    createdAt: createdAt(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  t => [
    uniqueIndex('sessions_active_pin_uq')
      .on(t.pin)
      .where(sql`${t.status} NOT IN ('FINISHED', 'CANCELLED')`),
    index('sessions_quiz_created_idx').on(t.quizId, t.createdAt.desc()),
    index('sessions_host_idx').on(t.hostId)
  ]
)

export const players = pgTable(
  'players',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    nickname: varchar('nickname', { length: 20 }).notNull(),
    reconnectTokenHash: char('reconnect_token_hash', { length: 64 }).notNull(),
    score: integer('score').notNull().default(0),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    kickedAt: timestamp('kicked_at', { withTimezone: true })
  },
  t => [
    uniqueIndex('players_session_nickname_uq').on(
      t.sessionId,
      sql`lower(${t.nickname})`
    ),
    index('players_reconnect_idx').on(t.reconnectTokenHash)
  ]
)

export const answers = pgTable(
  'answers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    /** Indices des choix cochés ; vide = pas de réponse avant la fin du temps. */
    choiceIndexes: smallint('choice_indexes')
      .array()
      .notNull()
      .default(sql`'{}'::smallint[]`),
    isCorrect: boolean('is_correct').notNull(),
    responseMs: integer('response_ms').notNull(),
    points: integer('points').notNull(),
    answeredAt: timestamp('answered_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  t => [
    uniqueIndex('answers_player_question_uq').on(t.playerId, t.questionId),
    index('answers_session_question_idx').on(t.sessionId, t.questionId),
    index('answers_player_idx').on(t.playerId),
    check(
      'answers_choice_indexes_ck',
      sql`${t.choiceIndexes} <@ '{0,1,2,3}'::smallint[]`
    )
  ]
)

export const quizzesRelations = relations(quizzes, ({ many, one }) => ({
  questions: many(questions),
  sessions: many(sessions),
  owner: one(users, { fields: [quizzes.ownerId], references: [users.id] })
}))

export const questionsRelations = relations(questions, ({ many, one }) => ({
  choices: many(choices),
  quiz: one(quizzes, { fields: [questions.quizId], references: [quizzes.id] })
}))

export const choicesRelations = relations(choices, ({ one }) => ({
  question: one(questions, {
    fields: [choices.questionId],
    references: [questions.id]
  })
}))

export const sessionsRelations = relations(sessions, ({ many, one }) => ({
  players: many(players),
  quiz: one(quizzes, { fields: [sessions.quizId], references: [quizzes.id] })
}))

export const playersRelations = relations(players, ({ one }) => ({
  session: one(sessions, {
    fields: [players.sessionId],
    references: [sessions.id]
  })
}))
