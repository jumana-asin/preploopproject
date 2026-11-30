import { notFound, redirect } from "next/navigation";
import InterviewRoom, { type RoomQuestion } from "@/components/InterviewRoom";
import { requireUser } from "@/lib/auth";
import { getSessionDetail } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function InterviewSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const detail = await getSessionDetail(user.id, id);
  if (!detail) notFound();
  if (detail.session.status === "completed") redirect(`/dashboard/interviews/${id}/report`);

  const questions: RoomQuestion[] = detail.questions.map((question) => ({
    id: question.id,
    position: question.position,
    text: question.text,
    category: question.category,
    difficulty: question.difficulty,
    userAnswer: question.userAnswer,
    answerSeconds: question.answerSeconds,
    followUp: question.followUp
      ? {
          id: question.followUp.id,
          question: question.followUp.question,
          answer: question.followUp.answer,
          score: question.followUp.score,
          summary: question.followUp.summary,
          strengths: question.followUp.strengths ?? [],
          improvements: question.followUp.improvements ?? [],
        }
      : null,
    evaluation: question.evaluation
      ? {
          overall: question.evaluation.overall,
          relevance: question.evaluation.relevance,
          clarity: question.evaluation.clarity,
          depth: question.evaluation.depth,
          structure: question.evaluation.structure,
          summary: question.evaluation.summary,
          strengths: question.evaluation.strengths ?? [],
          improvements: question.evaluation.improvements ?? [],
          modelAnswer: question.evaluation.modelAnswer,
          keywordsHit: question.evaluation.keywordsHit ?? [],
          keywordsMissing: question.evaluation.keywordsMissing ?? [],
        }
      : null,
  }));

  return (
    <InterviewRoom
      session={{
        id: detail.session.id,
        title: detail.session.title,
        role: detail.session.role,
        interviewType: detail.session.interviewType,
        difficulty: detail.session.difficulty,
        status: detail.session.status,
        questionCount: detail.session.questionCount,
        overallScore: detail.session.overallScore,
        provider: detail.session.provider,
      }}
      questions={questions}
    />
  );
}
