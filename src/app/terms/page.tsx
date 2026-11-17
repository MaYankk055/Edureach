import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Terms of Use" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="18 November 2026">
      <p>EduReach AI is a free, non-commercial educational project in pilot stage.</p>
      <h2>Use</h2>
      <ul>
        <li>Children should use EduReach with the knowledge of a parent, guardian or teacher.</li>
        <li>Do not misuse the AI tools or try to get unsafe content from them.</li>
        <li>Teachers must only add learners whose guardians have agreed.</li>
      </ul>
      <h2>Content</h2>
      <p>
        Lessons are original material written to NCERT learning outcomes, or openly licensed
        material shown with its source and licence. Official textbooks are linked, not copied.
      </p>
      <h2>AI answers can be wrong</h2>
      <p>
        AI help is meant to guide thinking, not replace teachers or textbooks. Check important
        answers and use the &quot;report a problem&quot; button when something looks wrong.
      </p>
      <h2>No warranty</h2>
      <p>The service is provided as is during the pilot and may change or be unavailable.</p>
    </LegalPage>
  );
}
