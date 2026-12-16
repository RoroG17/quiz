/** Limites métier communes au front et au back (spec technique, sections 5 et 8). */
export const LIMITS = Object.freeze({
  TITLE_MAX: 120,
  DESCRIPTION_MAX: 500,
  QUESTIONS_MIN: 1,
  QUESTIONS_MAX: 100,
  QUESTION_TEXT_MAX: 300,
  CHOICES_MIN: 2,
  CHOICES_MAX: 4,
  CHOICE_LABEL_MAX: 120,
  TIME_LIMIT_MIN: 5,
  TIME_LIMIT_MAX: 120,
  TIME_LIMIT_DEFAULT: 20,
  POINTS_MIN: 0,
  POINTS_MAX: 2000,
  POINTS_DEFAULT: 1000,
  NICKNAME_MIN: 2,
  NICKNAME_MAX: 20,
  PLAYERS_MAX: 200,
  IMPORT_MAX_BYTES: 1024 * 1024,
  /** Marge réseau accordée après la fin du minuteur (ms). */
  ANSWER_GRACE_MS: 500,
  /** Durée de la pop-up « plusieurs réponses » affichée avant une question à choix multiples (ms). */
  MULTI_INTRO_MS: 3000,
  /** Taille du top affiché sur l'écran projeté entre deux questions. */
  LEADERBOARD_TOP: 5
})

/** États d'une session (enum Prisma SessionStatus). */
export const SESSION_STATUS = Object.freeze({
  LOBBY: 'LOBBY',
  QUESTION: 'QUESTION',
  REVEAL: 'REVEAL',
  LEADERBOARD: 'LEADERBOARD',
  FINISHED: 'FINISHED',
  CANCELLED: 'CANCELLED'
})

export const ACTIVE_STATUSES = Object.freeze([
  SESSION_STATUS.LOBBY,
  SESSION_STATUS.QUESTION,
  SESSION_STATUS.REVEAL,
  SESSION_STATUS.LEADERBOARD
])

export const CHOICE_LETTERS = Object.freeze(['A', 'B', 'C', 'D'])

/** Codes d'erreur métier renvoyés par l'API REST et les acks Socket.io. */
export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  QUIZ_INVALID: 'QUIZ_INVALID',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  SESSION_ALREADY_ACTIVE: 'SESSION_ALREADY_ACTIVE',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  RATE_LIMITED: 'RATE_LIMITED',
  SESSION_LOCKED: 'SESSION_LOCKED',
  SESSION_FULL: 'SESSION_FULL',
  NICKNAME_TAKEN: 'NICKNAME_TAKEN',
  NICKNAME_INVALID: 'NICKNAME_INVALID',
  ALREADY_ANSWERED: 'ALREADY_ANSWERED',
  INVALID_ANSWER: 'INVALID_ANSWER',
  TOO_LATE: 'TOO_LATE',
  WRONG_STATE: 'WRONG_STATE',
  INTERNAL: 'INTERNAL'
})

/** Messages lisibles affichés côté front pour chaque code. */
export const ERROR_MESSAGES = Object.freeze({
  VALIDATION_ERROR: 'Certaines données sont invalides.',
  QUIZ_INVALID: 'Le fichier contient des erreurs.',
  UNAUTHENTICATED: 'Connecte-toi pour continuer.',
  FORBIDDEN: "Tu n'as pas accès à cette ressource.",
  NOT_FOUND: 'Introuvable.',
  SESSION_NOT_FOUND: 'Aucune partie avec ce code.',
  EMAIL_TAKEN: 'Un compte existe déjà avec cet email.',
  SESSION_ALREADY_ACTIVE: 'Tu as déjà une session en cours.',
  PAYLOAD_TOO_LARGE: 'Fichier trop volumineux (1 Mo maximum).',
  RATE_LIMITED: 'Trop de tentatives, réessaie dans une minute.',
  SESSION_LOCKED: "La partie est verrouillée par l'animateur.",
  SESSION_FULL: 'La partie est complète.',
  NICKNAME_TAKEN: 'Ce pseudo est déjà pris dans cette partie.',
  NICKNAME_INVALID: 'Pseudo invalide.',
  ALREADY_ANSWERED: 'Tu as déjà répondu.',
  INVALID_ANSWER: 'Réponse invalide.',
  TOO_LATE: 'Trop tard, le temps est écoulé.',
  WRONG_STATE: "Action impossible à ce moment de la partie.",
  INTERNAL: 'Erreur inattendue, réessaie.'
})
