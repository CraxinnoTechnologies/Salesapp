// In-app "Ask Claude" — answers questions grounded in a project's knowledge
// pack. Env-gated like Stripe/R2/Resend: without ANTHROPIC_API_KEY the
// feature reports itself unconfigured instead of erroring.

import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { buildProjectKnowledge } from "@/server/services/discussions";

let cached: Anthropic | null = null;

export function isAssistantConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function client(): Anthropic | null {
  if (!isAssistantConfigured()) return null;
  cached ??= new Anthropic();
  return cached;
}

export class AssistantServiceError extends Error {
  constructor(
    public code: "NOT_CONFIGURED" | "EMPTY" | "UPSTREAM",
    message: string,
  ) {
    super(message);
    this.name = "AssistantServiceError";
  }
}

export async function askProjectQuestion(
  projectId: string,
  companyId: string,
  question: string,
): Promise<{ answer: string }> {
  const anthropic = client();
  if (!anthropic) {
    throw new AssistantServiceError(
      "NOT_CONFIGURED",
      "Claude isn't configured yet — set ANTHROPIC_API_KEY in .env.local",
    );
  }
  const trimmed = question.trim();
  if (!trimmed) throw new AssistantServiceError("EMPTY", "Ask a question first");

  const { markdown, projectName } = await buildProjectKnowledge(projectId, companyId);

  try {
    const response = await anthropic.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      system: [
        {
          type: "text",
          text:
            "You are the project assistant inside a sales/project-management tool. " +
            "Answer the team's question using ONLY the project knowledge document provided. " +
            "Be concrete and cite the relevant items (milestone names, quote numbers, discussion notes). " +
            "If the answer isn't in the document, say so plainly rather than guessing. " +
            "Keep answers concise and skimmable.",
        },
      ],
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `<project_knowledge project="${projectName}">\n${markdown}\n</project_knowledge>`,
              // Repeat questions on the same project reuse the cached pack.
              cache_control: { type: "ephemeral" },
            },
            { type: "text", text: trimmed },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      throw new AssistantServiceError("UPSTREAM", "Claude declined to answer this question");
    }
    const answer = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    return { answer: answer || "Claude returned an empty answer — try rephrasing." };
  } catch (err) {
    if (err instanceof AssistantServiceError) throw err;
    if (err instanceof Anthropic.APIError) {
      throw new AssistantServiceError("UPSTREAM", `Claude request failed: ${err.message}`);
    }
    throw err;
  }
}
