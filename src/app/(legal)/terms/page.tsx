import Link from "next/link";
import { Clause, ContactEmail, Fill, LegalPage } from "@/components/legal";
import { APP_NAME, LEGAL } from "@/lib/brand";
import { breadcrumbs, JsonLd, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Terms of Use",
  description: "The terms for using ReedArk, church presentation software: accounts, plans and payment, licences, Bible translations and the shared song library.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <>
    <JsonLd data={breadcrumbs({ name: "Terms of Use", path: "/terms" })} />
    <LegalPage
      title="Terms of Use"
      intro={
        <>
          <p>
            These terms are the agreement between you and <Fill value={LEGAL.operator} /> (“we”, “us”, “our”), the company that runs {APP_NAME}. They cover
            the {APP_NAME} website, the church console, the projector and output pages, and any related emails and services (together, the “service”).
          </p>
          <p className="mt-3">
            By creating an account or using the service you agree to these terms and to our <Link href="/privacy" className="text-accent underline">Privacy Policy</Link>. If you
            don’t agree, please don’t use {APP_NAME}.
          </p>
        </>
      }
    >
      <Clause n={1} title="Who can use ReedArk">
        <ul>
          <li>You must be at least 18, or at least 16 with the permission of a parent or guardian.</li>
          <li>
            If you set up or use {APP_NAME} for a church, ministry or other organisation (a “church”), you confirm you’re authorised to accept these terms
            for it, and the church is bound by them too. “You” then means both you and your church.
          </li>
        </ul>
      </Clause>

      <Clause n={2} title="What the service does">
        <p>
          {APP_NAME} helps a church’s media team put scripture, song lyrics, slides, pictures and videos on a projector, a livestream or another screen.
          During a service it can listen to the sermon or the singing through a microphone or sound desk, recognise Bible references and song lyrics, and
          suggest or show them. It also keeps each church’s service history, song library, presentations, display designs and settings.
        </p>
        <p>
          {APP_NAME} runs in a web browser and needs an internet connection for listening and saving. It only listens after someone presses Start service or
          Start worship, and stops when the service ends or after the period of silence set for the church.
        </p>
      </Clause>

      <Clause n={3} title="Accounts">
        <ul>
          <li>Give accurate details when you sign up, and keep them up to date.</li>
          <li>Keep your password private. You’re responsible for what happens under your account, so tell us straight away if you think someone else has used it.</li>
          <li>Each account belongs to one church at a time. Accounts are for one person each: don’t share a sign-in between several people.</li>
        </ul>
      </Clause>

      <Clause n={4} title="Churches, admins and members">
        <ul>
          <li>
            The person who creates a church becomes its admin. Admins can invite and remove members, choose roles, change the church’s settings and decide
            what it shows on screen. Admins are responsible for who they let in, and for removing people who should no longer have access.
          </li>
          <li>
            A church must be registered under its real name and street address. Where several churches share a name, include the branch, parish or area so
            yours can’t be mistaken for another. Don’t register a church you don’t belong to, or pretend to be one.
          </li>
          <li>
            We may correct a church’s name, or merge, suspend or remove a church that is a duplicate, misleading or set up in breach of these terms. We’ll
            contact its admin first where we reasonably can.
          </li>
        </ul>
      </Clause>

      <Clause n={5} title="Your licence to use ReedArk">
        <p>
          While you keep to these terms, we give you a limited, non-exclusive, non-transferable, revocable licence to use {APP_NAME} for your church’s
          services, events and preparation. You may not:
        </p>
        <ul>
          <li>copy, change, resell, rent or sublicense the service, or offer it to others as your own;</li>
          <li>reverse engineer, decompile or try to extract the source code, models or data behind it, except where the law allows this despite these terms;</li>
          <li>get around plan limits, security, encryption or access controls, or use another church’s account;</li>
          <li>scrape, bulk-download or export content (including Bible text and song lyrics) beyond what the service’s own features offer;</li>
          <li>use the service, or anything taken from it, to build or train a competing product.</li>
        </ul>
      </Clause>

      <Clause n={6} title="Plans, payment and refunds">
        <ul>
          <li>
            Every church starts on the Free plan, which includes every feature with a limited amount of service time (the time {APP_NAME} listens during
            services). The limit and how much is used are shown in the app and on the <Link href="/pricing">Pricing</Link> page. When it’s used up, a
            service already running carries on to its end, and {APP_NAME} won’t start listening again until the church upgrades.
          </li>
          <li>
            A Pro plan runs for the period agreed when it starts. Prices are shown before you pay, may differ by country, and include or exclude taxes as
            stated there. You’re responsible for any bank or transfer charges.
          </li>
          <li>
            When a Pro plan ends without being renewed, the church moves back to the Free plan. Its content stays, and its service time counts toward the Free
            plan’s limit again.
          </li>
          <li>
            We may change prices or what each plan includes. We’ll give at least 30 days’ notice of a price rise, and it won’t affect a period you’ve already
            paid for. We won’t remove a Pro feature during a period you’ve paid for.
          </li>
          <li>
            Payments aren’t refundable once a paid period has started, except where the law requires a refund or we end the service early without cause, in
            which case we’ll refund the unused part.
          </li>
        </ul>
      </Clause>

      <Clause n={7} title="Bible translations">
        <ul>
          <li>Some translations in {APP_NAME} are in the public domain. Others are copyrighted and offered only under permission from their publishers.</li>
          <li>
            Copyrighted translations may be used only to read, search and show verses inside {APP_NAME}, during your church’s services, events and
            preparation, with any credit line the publisher requires. Don’t copy, extract, decrypt, print in bulk or republish their text outside the service.
          </li>
          <li>
            A translation can change or be withdrawn if a publisher’s permission changes. Verses shown are as supplied by the publisher, and we don’t guarantee
            a translation is complete or free of errors.
          </li>
        </ul>
      </Clause>

      <Clause n={8} title="The song library">
        <ul>
          <li>
            {APP_NAME} has one shared song library. A church’s library is the songs it has chosen from it, and every song in it can be listened for during
            worship.
          </li>
          <li>
            When your church adds a song, its words, title and credits join the shared library, so other churches can find it and {APP_NAME} can recognise it
            for them. Other churches aren’t told who added it. Only add songs you have the right to share this way.
          </li>
          <li>
            When your church edits a library song, your version is kept for your church, and the change may be offered to us as a correction for everyone. We
            may accept, change, merge or reject corrections, and remove songs that are duplicates, incorrect or infringing.
          </li>
          <li>
            <b>Projecting, streaming or recording copyrighted song lyrics usually needs a licence</b>, such as a CCLI church copyright licence and, for
            livestreams, a streaming licence. Holding the licences your church needs is your church’s responsibility; having a song in {APP_NAME} doesn’t give
            you that right.
          </li>
        </ul>
      </Clause>

      <Clause n={9} title="Your church's content">
        <p>
          Your church keeps ownership of what it adds to {APP_NAME}: pictures, videos, presentations, slides, notes, playlists, settings and its service
          history (“your content”). You give us a worldwide, non-exclusive, royalty-free licence to store, copy, convert, process and display your content only
          as needed to run the service for your church, to keep it secure, and as described for songs in section 8. This licence ends when your content is
          deleted, except for copies kept for the limited time described in the Privacy Policy.
        </p>
        <ul>
          <li>
            You confirm you have the rights and permissions needed for everything you add, including pictures, videos, fonts, presentation files and anything
            you show from them.
          </li>
          <li>We may remove content that breaks these terms or the law, and we’ll tell the church when we do unless the law prevents it.</li>
        </ul>
      </Clause>

      <Clause n={10} title="Listening, transcripts and AI features">
        <ul>
          <li>
            While {APP_NAME} listens, the sound is sent to a speech-recognition provider and turned into a written transcript, which is saved with the
            service. We don’t keep recordings of the audio.
          </li>
          <li>
            Our team may read transcripts, including those from tests and trials, to support your church, fix problems and improve {APP_NAME}. Anything said
            while it’s listening is transcribed, so end the service when you’re done. See our <Link href="/privacy">Privacy Policy</Link>.
          </li>
          <li>
            Your church is responsible for telling its congregation and guests that services are transcribed, as it would for a recording or livestream, and
            for any consent your local law requires. Don’t start listening during private conversations such as counselling or confession.
          </li>
          <li>
            Recognising speech, verses and songs is automatic and won’t always be right. It can mishear words, pick the wrong verse or song, or miss one. A
            person should watch the console during services. You decide what goes on screen.
          </li>
          <li>
            Some features, such as sermon summaries, use an AI model to write text from a service’s transcript. AI output can be wrong or
            incomplete, so check it before relying on it or sharing it.
          </li>
        </ul>
      </Clause>

      <Clause n={11} title="Output links and other software">
        <ul>
          <li>
            Each church has a private output link that shows what’s on its screen, for projectors, vMix, OBS and similar software. Anyone who has the link can
            see what’s shown. Keep it private, and replace it in Settings if it’s shared by mistake.
          </li>
          <li>
            Software and hardware you use with {APP_NAME}, such as browsers, streaming software, projectors and sound desks, are provided by others under
            their own terms. We aren’t responsible for them.
          </li>
        </ul>
      </Clause>

      <Clause n={12} title="Acceptable use">
        <p>Please don’t use {APP_NAME} to:</p>
        <ul>
          <li>break any law, or infringe anyone’s copyright, trademark, privacy or other rights;</li>
          <li>show or store material that is hateful, harassing, violent, sexually explicit, or that exploits children;</li>
          <li>record or transcribe people without the notice or consent your local law requires;</li>
          <li>get into another church’s data or another person’s account, or test the service for weaknesses without our written permission;</li>
          <li>upload malware, or overload, interfere with or attack the service or the providers we use;</li>
          <li>send spam, or use the service in a way that could harm us, other churches or the public.</li>
        </ul>
        <p>If you find a security problem, please tell us at <ContactEmail /> and give us reasonable time to fix it before telling anyone else.</p>
      </Clause>

      <Clause n={13} title="Services we rely on">
        <p>
          {APP_NAME} uses other companies to host the service, store data, recognise speech, process media, send email and run AI features. They’re listed
          in the Privacy Policy. We choose them carefully, but we aren’t responsible for their outages or changes, and some features may change or stop if a
          provider’s service does.
        </p>
      </Clause>

      <Clause n={14} title="Our intellectual property and feedback">
        <p>
          {APP_NAME}, its software, design, logos, name and the shared designs and library we curate belong to us or our licensors and are protected by law.
          These terms don’t give you any rights in them except the licence in section 5. Don’t use our name or logo in a way that suggests we endorse you
          without our permission.
        </p>
        <p>
          If you send us ideas, suggestions or corrections, we may use them freely without paying you or crediting you, and without any obligation to use
          them.
        </p>
      </Clause>

      <Clause n={15} title="Availability, support and changes">
        <p>
          We work to keep {APP_NAME} running and fast, especially during service times, but we can’t promise it will always be available, uninterrupted or
          error-free. It depends on your internet connection, your devices and the providers we use, and we sometimes need maintenance. Keep a fallback plan
          for important services.
        </p>
        <p>
          We may improve, change or remove features. If we stop the whole service, we’ll give church admins at least 30 days’ notice and a way to get their
          church’s data out. Support is by email at <a href={`mailto:${LEGAL.supportEmail}`}>{LEGAL.supportEmail}</a>, on a reasonable-efforts basis.
        </p>
      </Clause>

      <Clause n={16} title="Disclaimer">
        <p>
          As far as the law allows, {APP_NAME} is provided “as is” and “as available”, without warranties of any kind, whether express or implied, including
          warranties of merchantability, fitness for a particular purpose, accuracy and non-infringement. In particular, we don’t promise that transcripts,
          verse and song detection, AI summaries, Bible text or song lyrics will be accurate or complete. Nothing in these terms takes away rights you have
          under consumer law that can’t be excluded.
        </p>
      </Clause>

      <Clause n={17} title="Limitation of liability">
        <p>As far as the law allows:</p>
        <ul>
          <li>
            we aren’t liable for indirect, incidental, special or consequential losses, or for loss of profits, revenue, data, goodwill or reputation, even if
            we were told they were possible;
          </li>
          <li>we aren’t liable for anything shown, or not shown, on screen during a service, including a wrong or missed verse, lyric or slide;</li>
          <li>
            our total liability for all claims about the service is limited to the greater of what your church paid us in the 12 months before the claim and
            USD 50 (or its equivalent in your currency).
          </li>
        </ul>
        <p>
          Nothing in these terms limits liability for death or personal injury caused by negligence, for fraud, or for anything else that can’t be limited
          by law.
        </p>
      </Clause>

      <Clause n={18} title="Indemnity">
        <p>
          You agree to compensate us, and the people who work with us, for reasonable losses, costs and legal fees arising from a claim by someone else about
          your content, your use of the service in breach of these terms, or your breach of the law or anyone’s rights, including projecting or streaming
          material without the licences needed. We’ll tell you about such a claim promptly and let you help defend it.
        </p>
      </Clause>

      <Clause n={19} title="Suspension and ending">
        <ul>
          <li>
            You can stop using {APP_NAME} at any time. A member can leave their church, and a church admin can ask us to close the church and delete its data
            (see the Privacy Policy).
          </li>
          <li>
            We may suspend or close an account or church that breaks these terms or the law, puts the service or others at risk, or where the law requires it.
            Where it’s reasonable, we’ll warn you first and give you a chance to put things right.
          </li>
          <li>
            We may close a church that has never held a service, or has held none for a long time, after emailing its admin at least 14 days before.
          </li>
          <li>
            When an account or church closes, your right to use the service ends and its data is deleted as described in the Privacy Policy. Sections that
            by their nature should continue, such as 8, 14, and 16 to 22, continue after it ends.
          </li>
        </ul>
      </Clause>

      <Clause n={20} title="Changes to these terms">
        <p>
          We may update these terms as the service and the law change. If a change matters, we’ll tell church admins by email or in the app at least 14 days
          before it takes effect, unless it’s needed sooner for legal or security reasons. The date at the top shows the latest version. If you keep using{" "}
          {APP_NAME} after a change takes effect, you accept the new terms. If you don’t agree, stop using the service before then.
        </p>
      </Clause>

      <Clause n={21} title="Law and disputes">
        <p>
          These terms are governed by the laws of <Fill value={LEGAL.governingLaw} />. If you have a complaint, please contact us first at <ContactEmail />:
          most problems can be solved quickly. If a dispute isn’t resolved within 30 days, either side may take it to the courts of Nigeria, which will have
          jurisdiction. Either side may also ask any court for urgent relief to protect its rights. If you’re a consumer, you keep any right to bring a claim
          in the courts where you live, and the protections of your local law.
        </p>
      </Clause>

      <Clause n={22} title="General">
        <ul>
          <li>These terms and the Privacy Policy are the whole agreement between you and us about the service, and replace any earlier ones.</li>
          <li>If any part of these terms can’t be enforced, the rest still applies, and that part is applied as far as the law allows.</li>
          <li>If we don’t enforce a term straight away, we can still enforce it later.</li>
          <li>
            You may not transfer these terms to someone else without our written permission. We may transfer them to a company that takes over {APP_NAME},
            and we’ll tell church admins if we do.
          </li>
          <li>
            We aren’t responsible for delays or failures caused by events beyond our reasonable control, such as power or internet outages, provider
            failures, natural disasters or government action.
          </li>
          <li>We may send notices to the email address on your account or in the app. You can send notices to us at our contact email.</li>
        </ul>
      </Clause>

      <Clause n={23} title="Contact">
        <p>
          {APP_NAME} is run by <Fill value={LEGAL.operator} />. Questions about these terms: <ContactEmail />. Help with the app:{" "}
          <a href={`mailto:${LEGAL.supportEmail}`}>{LEGAL.supportEmail}</a>.
        </p>
      </Clause>
    </LegalPage>
    </>
  );
}
