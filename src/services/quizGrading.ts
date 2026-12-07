/** Returns a message if the answers can't be graded against these questions, else null. */
export function checkAnswers(
  answers: number[],
  questions: { options: string[] }[],
): string | null {
  if (answers.length !== questions.length) {
    return `This quiz has ${questions.length} questions, but ${answers.length} answers were sent.`
  }
  for (const [i, answer] of answers.entries()) {
    if (!Number.isInteger(answer) || answer < -1 || answer >= questions[i].options.length) {
      return `Answer ${i + 1} is not one of that question's options.`
    }
  }
  return null
}

export function gradeQuiz(
  answers: number[],
  questions: { correctIndex: number }[],
  passingScore: number,
): { correct: number; score: number; passed: boolean } {
  const correct = questions.filter((q, i) => answers[i] === q.correctIndex).length
  const score =
    questions.length === 0 ? 0 : Math.round((correct / questions.length) * 100)
  return { correct, score, passed: score >= passingScore }
}
