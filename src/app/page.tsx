import { RootGate } from "./root-gate";

/**
 * Runs before the page paints: if a learner was active on this phone, go straight to Home and
 * keep the sign-in screen hidden meanwhile. A constant string (no user data), allowed by the CSP's
 * script-src 'unsafe-inline' like Next's own bootstrap scripts.
 */
const RETURNING_LEARNER = `try{var s=JSON.parse(localStorage.getItem("edureach-app")||"{}").state;if(s&&s.activeProfileId){document.documentElement.dataset.redirect="1";location.replace("/home")}}catch(e){}`;

export default function Root() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: RETURNING_LEARNER }} />
      <RootGate />
    </>
  );
}
