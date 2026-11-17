import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="18 November 2026">
      <p>
        EduReach AI is a free learning app for children. We collect as little as possible, we never
        show ads, and we never sell or share personal data for marketing.
      </p>
      <h2>Without an account</h2>
      <p>
        Everything (nickname, class, board, language, PIN and progress) stays on your phone. Nothing
        is sent to our servers.
      </p>
      <h2>With an account</h2>
      <ul>
        <li>The account holder&apos;s email address (or Google account email) to sign in.</li>
        <li>
          For each learner, only after a parent or guardian agrees: nickname, picture choice, class,
          board, language, and learning activity (answers, scores, progress).
        </li>
        <li>
          We do not ask for a child&apos;s full name, date of birth, address, school name or photo.
        </li>
        <li>PINs never leave the phone.</li>
      </ul>
      <h2>Parental consent</h2>
      <p>
        Under India&apos;s Digital Personal Data Protection Act, 2023, a parent or guardian must
        agree before a child&apos;s data is processed. In this pilot, the signed-in account holder
        confirms they are the child&apos;s parent or guardian and 18 or older. Consent can be
        withdrawn at any time, which stops further online processing.
      </p>
      <h2>AI features</h2>
      <p>
        When AI tools are added, questions are sent to an AI service after names, phone numbers and
        email addresses are removed. During the free pilot we use Google&apos;s Gemini API free
        tier; Google&apos;s terms allow it to use free-tier inputs to improve its products. Do not
        type personal details into the tutor.
      </p>
      <h2>Your choices</h2>
      <ul>
        <li>Use the app without an account.</li>
        <li>Download or delete your data (account settings; available before the pilot starts).</li>
        <li>Contact the project team to ask questions or make a complaint.</li>
      </ul>
      <h2>Analytics and trackers</h2>
      <p>
        No third-party trackers and no advertising SDKs. Error reports contain no learner content.
      </p>
    </LegalPage>
  );
}
