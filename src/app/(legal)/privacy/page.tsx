import Link from "next/link";
import { Clause, ContactEmail, Fill, LegalPage } from "@/components/legal";
import { APP_NAME, LEGAL } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Privacy Policy",
  description: "How ReedArk handles personal data, service audio and transcripts, and church content: what we collect, why, who we share it with and your rights.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <>
    <JsonLd data={breadcrumbs({ name: "Privacy Policy", path: "/privacy" })} />
    <LegalPage
      title="Privacy Policy"
      intro={
        <>
          <p>
            This policy explains what personal data {APP_NAME} collects, why, who it’s shared with, how long it’s kept and the choices you have. {APP_NAME} is
            run by <Fill value={LEGAL.operator} /> (“we”, “us”), which is responsible for your personal data under this policy.
          </p>
          <p className="mt-3">
            <b>In short:</b> we use your data only to run {APP_NAME} for your church. We don’t sell it, we don’t show adverts, we don’t use advertising
            trackers. We don’t keep recordings of sermons. Worship is recorded to improve song detection and stored privately.
          </p>
        </>
      }
    >
      <Clause n={1} title="What we collect">
        <ul>
          <li>
            <b>Your account:</b> your name, email address, phone number and password. Passwords are stored only in hashed form by our sign-in provider. If you
            sign in with Google, we receive your name and email address from Google.
          </li>
          <li>
            <b>Your church:</b> its name, address, members and their roles, its plan and its settings.
          </li>
          <li>
            <b>Services:</b> when each service started and ended, a written transcript of what was said or sung while {APP_NAME} was listening, and which
            verses, songs and slides were shown.
          </li>
          <li>
            <b>Your church’s content:</b> songs it adds or edits, presentations, slides, pictures and videos it uploads, playlists and display designs.
          </li>
          <li>
            <b>If you join a church as a member:</b> your name, your email, which church you joined and when you agreed to this. Joining a church may show your faith, so we only do this with your agreement when you sign up, and you can delete your account at any time in Settings.
          </li>
          <li>
            <b>Messages:</b> what you send us when you email us for help.
          </li>
          <li>
            <b>Technical data:</b> the sign-in cookie, and the logs our hosting keeps to run the service securely, such as IP addresses, browser type and
            error reports.
          </li>
          <li>
            <b>Visit statistics:</b> which pages are visited, and roughly from which country and device, counted without cookies and without identifying you.
          </li>
        </ul>
      </Clause>

      <Clause n={2} title="Sound from the microphone">
        <p>
          {APP_NAME} only listens after someone presses <b>Start service</b> or <b>Start worship</b>, and stops when the service ends or after the
          church’s chosen period of silence. While it listens, the sound is streamed to our speech-recognition provider and turned into text.{" "}
          During a sermon <b>we don’t keep recordings of the audio</b>, only the written transcript.
        </p>
        <p>
          <b>Worship is recorded</b> so we can learn how each church sings. We use these recordings to improve song detection and lyric
          projection. They’re stored privately and never published, sold or shared outside {APP_NAME}. We keep recordings for up to a
          year to train our AI.
        </p>
        <p>
          Services can include the voices of people other than the preacher. The church decides whether to use {APP_NAME} during its services, and should
          let its congregation know that services are transcribed, as it would for a recording or livestream. It shouldn’t listen during private
          conversations such as counselling.
        </p>
      </Clause>

      <Clause n={3} title="How we use it">
        <ul>
          <li>To provide {APP_NAME}: sign you in, recognise verses and songs, put them on screen, and keep your church’s history, content and settings.</li>
          <li>To send emails about your account and church, such as confirming your email, resetting your password, plan changes and sermon summaries waiting for approval.</li>
          <li>To answer your questions and give support.</li>
          <li>To improve recognition and the song library, for example by learning which songs are sung and how, across churches.</li>
          <li>To keep {APP_NAME} secure, prevent abuse, and meet our legal obligations.</li>
        </ul>
        <p>
          We do this to provide the service you asked for (our contract with you), in our legitimate interests in running, improving and protecting it, to
          meet legal obligations, and with your consent where the law requires it. We don’t use your data for advertising or sell it to anyone.
        </p>
      </Clause>

      <Clause n={4} title="AI features">
        <p>
          Speech recognition and some features, such as sermon summaries, are provided by AI services. For a summary, the service’s
          transcript and what was shown are sent to an AI provider, which is told to leave out personal details such as names, prayer requests and
          testimonies. We use Kimi to write summaries.
        </p>
      </Clause>

      <Clause n={5} title="The shared song library">
        <p>
          When your church adds a song, its words, title and credits join {APP_NAME}’s shared song library, where other churches can find and use it. Other
          churches don’t see which church added a song, and they never see your church’s services, transcripts or other content. Which songs a church sings,
          and in what order, may be used in a form that doesn’t identify the church to improve recognition and suggestions for everyone.
        </p>
      </Clause>

      <Clause n={6} title="Who we share it with">
        <p>We use a small number of providers to run {APP_NAME}:</p>
        <ul>
          <li>
            <b>Supabase</b>: database, file storage and sign-in. Data is stored in Dublin, Ireland.
          </li>
          <li>
            <b>Vercel</b>: hosting for the website and app, and visit statistics.
          </li>
          <li>
            <b>Deepgram</b>: speech recognition, while {APP_NAME} is listening.
          </li>
          <li>
            <b>Moonshot AI (Kimi)</b>: AI-written sermon summaries.
          </li>
          <li>
            <b>Cloudinary</b>: storing, converting and delivering pictures, videos and imported presentations.
          </li>
          <li>
            <b>Resend</b>: sending our emails.
          </li>
          <li>
            <b>Google</b>: only if you choose to sign in with Google.
          </li>
        </ul>
        <p>
          We may also disclose data if the law requires it, to protect people, our rights or the service from harm, or to a company that takes over{" "}
          {APP_NAME}, which would have to keep to this policy.
        </p>
      </Clause>

      <Clause n={7} title="International transfers">
        <p>
          Some of our providers store or process data outside your country, including in the European Union and the United States. Where data leaves your
          country, we rely on the safeguards the law requires, such as the providers’ data protection agreements and standard contractual clauses.
        </p>
      </Clause>

      <Clause n={8} title="Who in your church can see what">
        <ul>
          <li>Members of your church can see its services, transcripts, songs, slides and settings. Church admins can also see members’ names, emails and phone numbers.</li>
          <li>
            If you join a church as a member, its media team can see that you joined. You can read its sermon summaries once its pastor or an admin has approved them. You can’t see its transcripts, recordings or settings, and other churches can’t see that you joined.
          </li>
          <li>Other churches can’t see your church’s data, apart from songs in the shared library as explained above.</li>
          <li>
            Anyone with your church’s <b>output link</b> can see what’s on the screen, the same as the congregation. Keep it private, and replace it in
            Settings if it’s shared by mistake.
          </li>
          <li>A small number of people who run {APP_NAME} can access data when needed to support you, keep the service running, or meet a legal obligation.</li>
        </ul>
      </Clause>

      <Clause n={9} title="How long we keep it">
        <ul>
          <li>Audio isn’t kept after it’s turned into text.</li>
          <li>Accounts whose email isn’t confirmed within 24 hours are deleted.</li>
          <li>Your account, and your church’s services, transcripts and content, are kept while the account and church are open, unless you delete them sooner.</li>
          <li>
            When a church is closed, its data is deleted within 30 days. Songs it added to the shared library stay there, without any link to the church.
          </li>
          <li>Security logs and backups are kept for a limited time and then overwritten. Records we must keep by law, such as payment records, are kept as long as the law requires.</li>
        </ul>
      </Clause>

      <Clause n={10} title="Cookies and storage on your device">
        <p>
          We use one essential cookie to keep you signed in. {APP_NAME} also saves things in your browser to work well, such as your preferences, Bible
          translations for use when the internet is slow (licensed ones stay encrypted), and transcript lines until they can be saved. We don’t use
          advertising or tracking cookies, so there’s nothing to opt out of. Clearing your browser’s data removes what’s stored there.
        </p>
      </Clause>

      <Clause n={11} title="Security">
        <p>
          Data is encrypted in transit, each church’s data is kept apart by access rules enforced in the database, licensed Bible text is encrypted for each
          church, and secret keys stay on our servers. No system is perfectly secure, so please use a strong password and tell us about anything that looks
          wrong. If a breach puts your personal data at risk, we’ll tell the authorities and the people affected as the law requires.
        </p>
      </Clause>

      <Clause n={12} title="Your rights">
        <p>
          Depending on where you live, for example under the Nigeria Data Protection Act 2023, the UK or EU GDPR, or US state privacy laws, you can ask to
          see the personal data we hold about you, correct it, delete it, receive a copy, or object to or restrict how we use it. Where we rely on your
          consent, you can withdraw it at any time.
        </p>
        <p>
          You can change your own details in Settings. For anything else, email <ContactEmail />. We may need to confirm who you are, and we’ll reply within
          30 days. If your request is about a church’s data, such as its transcripts, we may involve the church’s admin. You can also complain to your data
          protection authority, such as the Nigeria Data Protection Commission.
        </p>
      </Clause>

      <Clause n={13} title="Children">
        <p>
          {APP_NAME} is for church teams, not children, and accounts aren’t for anyone under 16. If you think a child has given us personal data, contact us
          and we’ll delete it.
        </p>
      </Clause>

      <Clause n={14} title="Changes and contact">
        <p>
          We may update this policy as {APP_NAME} and the law change. If a change matters, we’ll tell church admins before it takes effect, and the date at
          the top shows the latest version. Questions or requests: <ContactEmail />. See also our <Link href="/terms">Terms of Use</Link>.
        </p>
      </Clause>
    </LegalPage>
    </>
  );
}
