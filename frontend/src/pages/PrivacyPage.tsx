/** What ScoutIQ stores about you, where, and how to remove it. Linked from sign-up and Google's consent screen. */
export function PrivacyPage() {
  return (
    <article aria-labelledby="privacy-h" className="mx-auto max-w-[68ch] pt-3 pb-16 text-[15px] leading-[1.6]">
      <h2 id="privacy-h" className="ui-h2">
        Privacy policy
      </h2>
      <p className="mt-1 text-[13px] text-muted">Last updated 20 December 2026</p>

      <h3 className="mt-6 text-[17px] font-semibold">What we store</h3>
      <p className="mt-2 text-ink-2">Only if you create an account:</p>
      <ul className="mt-2 list-disc space-y-1 pl-6 text-ink-2">
        <li>The email address of the Google account you sign in with (we never see your Google password).</li>
        <li>Your FPL team ID, once you load your team, so it&apos;s there next time.</li>
        <li>One record each time the app analyses a team: when, which gameweek, and whether it was loaded by ID or picked by hand. We use these to count how many people use ScoutIQ.</li>
      </ul>
      <p className="mt-2 text-ink-2">
        We never ask for your FPL password. Your team comes from FPL&apos;s public pages, the same ones anyone can open. Planned
        transfers and Paths stay in your browser and are not sent to us.
      </p>

      <h3 className="mt-6 text-[17px] font-semibold">Visits</h3>
      <p className="mt-2 text-ink-2">
        Page views are counted with Vercel Web Analytics, which uses no cookies and doesn&apos;t identify you. There are no ads
        and no tracking cookies. Only where you sign in, the page loads Google&apos;s sign-in button from Google, which
        works under Google&apos;s own privacy policy.
      </p>

      <h3 className="mt-6 text-[17px] font-semibold">Where it&apos;s kept</h3>
      <p className="mt-2 text-ink-2">
        Accounts and usage records are stored with Supabase in the EU. The app runs on Vercel and Google Cloud (Finland). Nothing
        is sold or shared with anyone else.
      </p>

      <h3 className="mt-6 text-[17px] font-semibold">Deleting your data</h3>
      <p className="mt-2 text-ink-2">
        Signed in, click your email at the top right and choose <b className="text-ink">Delete account</b>. It deletes your
        account, your saved FPL team ID and every usage record linked to you, at once and for good.
      </p>

      <h3 className="mt-6 text-[17px] font-semibold">Not affiliated</h3>
      <p className="mt-2 text-ink-2">ScoutIQ is not affiliated with or endorsed by the Premier League or Fantasy Premier League.</p>
    </article>
  );
}
