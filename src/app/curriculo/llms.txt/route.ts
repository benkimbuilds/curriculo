import { buildCurriculumLlmsTxt, llmsTextResponse } from "@/modules/llms/content";

export const dynamic = "force-static";

export function GET() {
  return llmsTextResponse(buildCurriculumLlmsTxt());
}
