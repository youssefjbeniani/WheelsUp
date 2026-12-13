import { refersToSchoolRecords } from "./questions.ts";

export const assistantPromptLimit = 4_000;
export const assistantHistoryLimit = 3;

export interface AssistantExchange {
  question: string;
  answer: string;
}

export function hasPrivateDetails(message: string): boolean {
  return /[^\s@]+@[^\s@]+\.[^\s@]+|(?:\p{Nd}[\s().-]*){7,}/u.test(message);
}

export function readAssistantHistory(value: unknown): AssistantExchange[] {
  if (!Array.isArray(value)) return [];

  const exchanges: AssistantExchange[] = [];
  for (const exchange of value.slice(-assistantHistoryLimit)) {
    if (typeof exchange?.question !== "string" || typeof exchange?.answer !== "string") continue;
    if (hasPrivateDetails(exchange.question) || hasPrivateDetails(exchange.answer)) continue;
    if (refersToSchoolRecords(exchange.question) || refersToSchoolRecords(exchange.answer)) continue;

    const question = exchange.question.slice(0, 800).trim();
    const answer = exchange.answer.slice(0, 1_200).trim();
    if (question && answer) exchanges.push({ question, answer });
  }
  return exchanges;
}

