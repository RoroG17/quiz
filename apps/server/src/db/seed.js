import argon2 from 'argon2'
import { eq } from 'drizzle-orm'
import { validateQuiz } from '@quiz/shared'
import { createQuiz } from '../modules/quiz/service.js'
import { closeDb, db } from './client.js'
import { users } from './schema.js'

/** Données de démo : un présentateur et deux quiz. */
const DEMO = { email: 'demo@quiz.local', password: 'demo-quiz-2026', displayName: 'Démo' }

const quizzes = [
  {
    title: 'Culture générale',
    description: '6 questions pour s’échauffer',
    defaultTimeLimit: 20,
    questions: [
      { text: "Quelle est la capitale de l'Australie ?", timeLimit: 15, choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correct: [1] },
      { text: 'Lesquels de ces animaux sont des mammifères ?', choices: ['Dauphin', 'Requin', 'Chauve-souris', 'Manchot'], correct: [0, 2] },
      { text: 'Le soleil est une étoile.', timeLimit: 10, points: 500, choices: ['Vrai', 'Faux'], correct: [0] },
      { text: 'Quel est le plus long fleuve de France ?', choices: ['Seine', 'Loire', 'Rhône', 'Garonne'], correct: [1] },
      { text: 'Quel est le symbole chimique de l’or ?', choices: ['Ag', 'Au', 'Or', 'Go'], correct: [1] },
      { text: 'Quelles planètes sont gazeuses ?', choices: ['Mars', 'Jupiter', 'Saturne', 'Vénus'], correct: [1, 2] }
    ]
  },
  {
    title: 'Capitales d’Europe',
    defaultTimeLimit: 15,
    questions: [
      { text: 'Capitale du Portugal ?', choices: ['Porto', 'Lisbonne', 'Madrid'], correct: [1] },
      { text: 'Capitale de la Belgique ?', choices: ['Bruxelles', 'Anvers', 'Liège', 'Gand'], correct: [0] },
      { text: 'Capitale de la Norvège ?', choices: ['Stockholm', 'Helsinki', 'Oslo', 'Bergen'], correct: [2] }
    ]
  }
]

async function main() {
  let user = await db.query.users.findFirst({ where: eq(users.email, DEMO.email) })
  if (!user) {
    ;[user] = await db
      .insert(users)
      .values({
        email: DEMO.email,
        displayName: DEMO.displayName,
        passwordHash: await argon2.hash(DEMO.password, { type: argon2.argon2id })
      })
      .returning()
    for (const q of quizzes) {
      const result = validateQuiz(q)
      if (!result.ok) throw new Error(JSON.stringify(result.errors))
      await createQuiz(user.id, result.quiz)
    }
    console.log(`Compte de démo créé : ${DEMO.email} / ${DEMO.password}`)
  } else {
    console.log('Données de démo déjà présentes.')
  }
  await closeDb()
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
