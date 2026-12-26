import type { ResumeSummary } from "@laplace/contracts";

// Preserve the entire statement, including a condition after "até" or "until".
export function proposalFrom(text: string) {
  const sentences = text.trim().split(/\n+|(?<=[.!?])\s+/u);
  return sentences.find(
    (sentence) =>
      sentence.length <= 2048 &&
      /^(vamos manter|decidimos|ficou decidido|we (?:will keep|decided)|we'll keep)\s/i.test(
        sentence,
      ) &&
      !/\?|\b(talvez|hipótese|poderíamos|maybe|hypothesis|perhaps)\b/i.test(
        sentence,
      ),
  );
}
export function nextStep(resume: ResumeSummary, changed: boolean) {
  const last = resume.activity.lastExecution;
  if (resume.nextAction.blockedByConflict) return "blocked";
  if (last?.state === "completed" && !last.reviewChoice) return "review";
  if (changed) return "source";
  if (
    last &&
    ["failed", "cancelled", "interrupted", "timeout"].includes(last.state)
  )
    return "interrupted";
  return "continue";
}
