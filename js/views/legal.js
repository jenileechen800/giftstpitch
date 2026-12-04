import { ic, esc, logo, socialLinks } from '../ui.js';
import { TEXTS_ENABLED, REDDIT_PIXEL_ID, LINKEDIN_PARTNER_ID } from '../domain.js';
import { pixelEnabled, optedOut } from '../pixel.js';
const AD = !!(REDDIT_PIXEL_ID || LINKEDIN_PARTNER_ID);
const ADV = [REDDIT_PIXEL_ID && 'Reddit', LINKEDIN_PARTNER_ID && 'LinkedIn'].filter(Boolean).join(' and ');
const TAGS = [REDDIT_PIXEL_ID && 'the Reddit Ads Pixel from Reddit, Inc.', LINKEDIN_PARTNER_ID && 'the LinkedIn Insight Tag from LinkedIn Corporation'].filter(Boolean).join(' and ');

// Text messaging is off for now (TEXTS_ENABLED in js/domain.js), so its wording is left out of the Terms and Privacy pages.
const T = TEXTS_ENABLED;

// Fill in the highlighted [BRACKETED] items before launch. They show up in yellow on the page so none get missed.
export const LEGAL = {
  entity: 'GiftsPitch LLC',
  address: '',   // optional: add a PO box or business mailing address here and it will appear in the Contact sections
  email: 'support@giftspitch.com',
  law: 'the State of California, United States',
  venue: 'San Mateo County, California',
  updated: 'November 30, 2026',
};
const L = LEGAL;

/* Each section is [heading, [paragraphs or { list: [...] }]]. */
const TERMS = [
  ['1. Who we are and what these terms cover', [
    `GiftsPitch (“GiftsPitch”, “we”, “us”) is run by ${L.entity}. These Terms of Service (“Terms”) are an agreement between you and us about your use of the GiftsPitch website and services (the “Service”). By creating an account or using the Service you agree to these Terms and to our <a href="#/legal/privacy">Privacy Policy</a>. If you do not agree, do not use the Service.`,
    'You must be at least 18 years old and able to enter a binding contract. If you use the Service for a company, you confirm you have authority to bind that company, and “you” includes it.',
    'GiftsPitch is currently available only in the United States. It is not available to people who work for government or public-sector bodies, healthcare providers, financial-services firms, or schools, colleges and universities. By creating an account you confirm that you are in the United States and that your employer is not one of these. We may refuse or close accounts that are.']],
  ['2. What GiftsPitch does', [
    'GiftsPitch connects two kinds of users. <b>Teams</b> (companies and their staff) define the kinds of people they want to reach and offer them a gift in exchange for a short product demo. <b>People</b> (working professionals) receive those offers and can book a demo, pass, or ignore them.',
    'We provide the platform only. We are not a party to any demo, we do not buy, hold, ship or guarantee any gift, and we are not the seller or sender of any gift. Offers, demos and gifts are arrangements between a Team and a Person.']],
  ['3. Accounts', [
    { list: [
      'Giving gifts (Teams) and receiving gifts (People) are separate accounts, even if they use the same email. Each has its own password and settings.',
      'You must give accurate information and keep it up to date, including a working email address. We check that your email domain matches your company website. Where it does not match, we may review your account by hand and may approve it, ask for more information, or decline it.',
      'Keep your password secret. You are responsible for activity on your account. Tell us promptly at the contact address below if you think someone else has used it.',
      'We may suspend or remove an account that breaks these Terms, puts others at risk, or that we cannot verify.']}]],
  ['4. Rules for Teams', [
    { list: [
      'You choose the gifts and are responsible for them: buying them, shipping them on time, their quality and safety, and any returns or complaints.',
      'You must follow all laws and rules that apply to giving gifts to business contacts, including anti-bribery and anti-corruption laws, sanctions, export rules, and any gift or hospitality limits set by the recipient’s employer or by law. Do not send gifts to government officials or to people whose employers forbid gifts unless the law and their rules allow it.',
      'A gift is offered in exchange for a genuine demo. You may not require a purchase, a contract, or personal data beyond what the demo needs, and you may not misrepresent your product, your company or the offer.',
      'Only contact people through the Service and only about the offer. Do not use details you learn through the Service for unrelated marketing, resale or lists.',
      'You are responsible for the photos, descriptions and values you enter for your gifts. They must be accurate and you must have the right to use them.']}]],
  ['5. Rules for People', [
    { list: [
      'Offers are optional. You can pass on any offer, and an offer expires if nobody responds (currently after 14 days). You are never required to buy anything.',
      'If you book a demo, attend it or cancel in good time, and be honest about who you are and where you work. Booking only to collect gifts, or repeatedly missing demos, may lead to removal.',
      'Check your employer’s gift and conflict-of-interest policies before you accept a gift. You are responsible for following them and for any tax on gifts you receive.',
      'Give a shipping address only if you want to receive gifts. You are responsible for it being correct.']}]],
  ['6. Gifts, delivery and disputes', [
    'Gift values shown are set by the Team and are an estimate. We do not guarantee that a gift will be sent, arrive, or match its description. If there is a problem with a gift or a demo, contact the other party first. We may help in good faith but are not obliged to, and we are not responsible for what Teams or People do or fail to do.']],
  ['7. Acceptable use', [
    'You must not:',
    { list: [
      'break the law or the rights of others, or use the Service for fraud, harassment, spam or discrimination;',
      'upload content that is unlawful, misleading, infringing or harmful, including malware;',
      'scrape, copy, resell or build lists from the Service, or collect other users’ information other than to run an offer or demo;',
      'try to get around security, review or limits, or access accounts or data that are not yours;',
      'use the Service to offer anything that is illegal or unsafe, or to give gifts in a way that could improperly influence a person’s duties to their employer;',
      'create accounts with false details or impersonate any person or company.']}]],
  ['8. Your content', [
    'You keep ownership of the content you add, such as your profile, company details, gift names and photos. You give us a non-exclusive, worldwide licence to host, display, copy and send that content as needed to run the Service, for example to show a gift photo on an offer. This licence ends when you delete the content or your account, except for copies already sent to others and routine backups.',
    'We own the Service, its software and design. These Terms do not give you any right to our name, logo or other marks.']],
  [T ? '9. Messages, email and text' : '9. Messages and email', [
    'By creating an account you agree that we may send you service emails, such as verification codes, security messages, offer notices and booking notices.',
    ...(T ? ['<b>Text messages.</b> If you turn on text offers and give a mobile number, you agree to receive text messages from GiftsPitch about new gift offers and about your account. Message frequency varies and depends on offers that match you. Message and data rates may apply. Reply <b>STOP</b> to cancel at any time and <b>HELP</b> for help. You can also turn texts off in your profile. Consent to texts is not a condition of using the Service. Carriers are not liable for delayed or undelivered messages. See the Privacy Policy for how we handle your number.'] : [])]],
  ['10. Third-party services', [
    `The Service relies on other providers, for example for hosting, email${T ? ' and text' : ''} delivery, company information. Their own terms and privacy policies apply to what they do. We are not responsible for their services. Links to other sites are provided for convenience.`]],
  ['11. Fees', [
    'The Service is free for People.',
    '<b>Tokens (Teams).</b> Teams use tokens to see who books. Each new Team account starts with 10 free tokens. More tokens cost $10 USD each and are bought by card through our payment processor, Stripe. One token is used each time a Person accepts an offer and books a demo, which is when the Team sees that Person’s name, job title, company and email. Offers that are passed on, expire or are not booked use no token. Tokens held for open offers cannot be used for new offers until those offers are answered or expire.',
    'Tokens have no cash value, cannot be transferred, and are not refundable except where the law requires or at our discretion. Prices may change for future purchases, and taxes may be added where required. Gifts and their shipping are paid for by Teams directly and are not part of any fee to us.']],
  ['12. Ending your account', [
    'You can delete your account at any time from your profile (People) or company page (Teams). We can suspend or end your access if you break these Terms or if we must by law. When an account is deleted, we remove its profile, settings and unbooked offers as described in the Privacy Policy. Rules that by their nature should survive, such as ownership, disclaimers, liability and disputes, continue after that.']],
  ['13. No warranty', [
    'The Service is provided “as is” and “as available”. To the fullest extent the law allows, we do not make any promises that it will be uninterrupted, error-free, secure, or that any offer, demo or gift will happen, or lead to any result. We do not verify every user and do not promise that any user is who they say they are.']],
  ['14. Limit of liability', [
    'To the fullest extent the law allows, GiftsPitch and its owners, staff and suppliers are not liable for indirect, incidental, special or consequential losses, or for lost profits, revenue, data or goodwill, or for anything that happens between Teams and People. Our total liability for any claim about the Service is limited to the greater of the fees you paid us in the 12 months before the claim or US$100. Some places do not allow some of these limits, so they apply only as far as the law permits. Nothing here limits liability that cannot be limited by law.']],
  ['15. Your responsibility to us', [
    'You agree to defend and reimburse us for claims, losses and costs (including reasonable legal fees) brought by a third party that arise from your content, your gifts or offers, your breach of these Terms, or your breach of the law or someone’s rights.']],
  ['16. Disputes and governing law', [
    `These Terms are governed by the laws of ${L.law}, without regard to conflict-of-law rules. State and federal courts located in ${L.venue} have exclusive jurisdiction over disputes, and you and we consent to them, except that either of us may seek urgent relief in any court that has jurisdiction. Before starting a claim, please contact us so we can try to resolve it informally.`]],
  ['17. Changes', [
    'We may update these Terms. If a change is important, we will tell you by email or in the Service before it takes effect. If you keep using the Service after the new date, you accept the updated Terms. The date at the top shows when they were last changed.']],
  ['18. Contact', [
    `${L.entity}${L.address ? `, ${L.address}` : ''}. Email: <a href="mailto:${L.email}">${L.email}</a>.`]],
];

const PRIVACY_ALL = [
  ['1. About this policy', [
    `This Privacy Policy explains what personal information ${L.entity} (“GiftsPitch”, “we”, “us”) collects through the GiftsPitch website and services, how we use it, who we share it with, and the choices you have. It applies to both <b>People</b> (who receive gift offers) and <b>Teams</b> (who send them). Our <a href="#/legal/terms">Terms of Service</a> apply as well.`]],
  ['2. Information we collect', [
    { list: [
      '<b>Account details:</b> your name, work email address, password (stored only in scrambled, one-way form), and which kind of account you have.',
      '<b>Work details:</b> your job title, company name and website, and, for People, your function, seniority, where you are based, and your company’s industry, headcount and headquarters.',
      '<b>Company information we look up:</b> from your company’s website address, we look up public company facts such as number of employees, industry, revenue range and organisation type through a data provider. This is information about the company, not about you.',
      `<b>Contact and delivery details:</b> ${T ? 'your mobile number if you want text offers, ' : ''}an additional (non-work) email address if you choose to add one, and your shipping address if you add one.`,
      `<b>Preferences:</b> the kinds of gifts you like, and your email${T ? ', text' : ''} and pause settings.`,
      '<b>Offers and activity:</b> offers you send or receive, whether you booked or passed, demo times you chose, tiers and gifts you set up, gift photos you upload, and your messages with us.',
      '<b>Technical data:</b> basic request information such as IP address, browser type and time, used to run and secure the Service, plus the cookies described below.']}]],
  ['3. How we use it', [
    { list: [
      'To create and secure accounts, verify email addresses and check that an email matches a company website.',
      'To match People with Teams’ tiers, so a Team can choose who to send an offer to.',
      'To send, show, expire and track offers, book demos, and tell the Team and the Person what happens.',
      `To send emails${T ? ' and, if you opt in, texts' : ''}: verification codes, password resets, offer and booking notices, and account messages. If you add an additional email address, we send offer and booking notices there as well as to your work email. We never show that address to Teams, and you still sign in with your work email. Notice emails include a link to turn them off and our mailing address.`,
      'To review accounts by hand, prevent fraud and abuse, and keep the Service safe and working.',
      'To improve the Service and fix problems, and to meet legal duties.']},
    'We do not sell your personal information, and we do not use it for third-party advertising.']],
  ['4. What other people can see', [
    '<b>Before you book:</b> a Team sees matching People only as anonymous matches: the details used to match (such as function, seniority, state, company headcount and industry, and filters on where your company is headquartered) and a short match code. Teams can search for matches by job-title keywords, but they get back only whether you match, not your title. Teams do not see your name, job title, company, email address or mobile number at this stage. A Team can match you only if you are verified, not paused, and not at the same company as the Team.',
    '<b>When you book a demo:</b> the Team uses one token and we tell it your name, job title, company and email address so they can send the meeting invite. We may also share your shipping address with that Team so they can send your gift.',
    '<b>Teams’ information:</b> People see a Team’s company name, the offer, the gift, its value and any photo the Team added.',
    'You can hide yourself from Teams at any time by turning on <b>Pause offers</b> in your profile.']],
  ['5. Who we share information with', [
    'We share information only as needed to run the Service:',
    { list: [
      `<b>Service providers</b> who work for us: hosting and database (Replit), email delivery (Resend),${AD ? ` advertising measurement (${ADV}),` : ''}${T ? ' text messages (Twilio),' : ''} payments (Stripe, which handles Teams’ card details; we never see or store full card numbers), company data lookups (People Data Labs, company website addresses only), and sign-in (Google, if you choose it). Fonts and icons may load from content delivery networks such as Google Fonts and jsDelivr, which can see your IP address.`,
      '<b>The other party to an offer</b>, as described above.',
      '<b>Authorities or others</b> when the law requires it, to enforce our Terms, or to protect people’s safety and our rights.',
      '<b>A buyer or successor</b> if GiftsPitch is involved in a merger, sale or similar change. We will tell you if your information is handed over and becomes subject to a different policy.']},
    ...(T ? ['Mobile numbers and text-message consent are not shared with third parties or affiliates for their own marketing or promotional purposes.'] : [])]],
  ['6. Cookies and local storage', [
    `We use a small number of cookies that are needed to keep you signed in. They are marked HttpOnly (not readable by page scripts), are specific to People, Teams or admin sign-in, and last up to 30 days or until you sign out. We may also use your browser’s local storage for settings in demo mode. ${AD ? '' : 'We do not use advertising or cross-site tracking cookies. '}If you use Google sign-in, Google may set its own cookies.`,
    ...(AD ? [`<b>Advertising pixel.</b> On our public pages (sign-in, sign-up, and legal pages) we use ${TAGS}. They may set cookies or similar identifiers and send ${ADV} information such as the page you visited, that you started or completed a sign-up, your IP address and device and browser details, so we can measure our ${ADV} ads and show ads to people who visited us. It is not used inside your signed-in account, and we do not send ${ADV} your name, email, profile details or anything you enter in your account. We treat this as sharing for advertising. You can opt out with the “Opt out of ad tracking” link at the bottom of any page, or by turning on Global Privacy Control or Do Not Track in your browser, which we honor. You can also change ad settings in your ${ADV} account. Their own privacy policies apply to what they collect.`] : [])]],
  ...(T ? [['7. Text messages', [
    'If you opt in to text offers, we use your mobile number only to send texts about offers and your account, and to reply to your messages. Message frequency varies. Message and data rates may apply. Reply STOP at any time to unsubscribe and HELP for help. You can also turn texts off in your profile. We do not share your number or opt-in with third parties for their marketing.']]] : []),
  ['8. How long we keep it', [
    'We keep your information while your account is active. When you delete your account, we delete your profile, settings, address, additional email, sign-in sessions, token history and offers sent to you right away. We delete offers you sent that nobody booked. A booked demo can stay in the other person’s history. When a Team deletes its account, those records remain for the Person with only the company name, without the Team’s account attached.',
    { list: [
      '<b>Backups:</b> deleted data can remain in our hosting provider’s database backups for up to 28 days, then it is overwritten. We do not restore deleted accounts from backups.',
      '<b>Server logs:</b> technical logs (such as IP address and time of requests) are kept by our hosting provider for up to 7 days.',
      '<b>Payment records:</b> Stripe keeps its own records of payments as the law requires. We do not control these.',
      '<b>Legal and safety:</b> we may keep limited records for as long as needed to meet legal duties, resolve disputes and prevent abuse.',
      '<b>Information already shared:</b> once a Team has received your name and email because you booked a demo, that Team holds that information under its own practices.',
      '<b>Company information we look up</b> is about the company, not you, and is refreshed about every 90 days.']}]],
  ['9. Your choices and rights', [
    { list: [
      'See and change your details in your profile or company page.',
      `Turn emails${T ? ' and texts' : ''} on or off, or pause offers, in your profile.`,
      'Download a copy of your data at any time in the app, next to Delete account.',
      'Delete your account at any time in the app.',
      `Ask us to access, correct, export or delete your information, or object to how we use it, by writing to <a href="mailto:${L.email}">${L.email}</a>. We will answer within the time the law requires.`]},
    'Depending on where you live, you may have additional rights, such as those under California, other US state, UK or EU/EEA privacy laws, including the right to complain to your privacy regulator. We do not discriminate against you for using your rights.']],
  ['10. Security', [
    'We use reasonable safeguards, including one-way password hashing, encrypted connections, access controls and limited staff access. No system is completely secure, so we cannot guarantee absolute security. Use a strong, unique password and tell us if you suspect misuse.']],
  ['11. Where information is handled', [
    'The Service is run from the United States, and your information may be processed there and in other countries where our providers operate. Those places may have different data protection laws from yours. Where required, we use appropriate safeguards for transfers.']],
  ['12. Children', [
    'The Service is for people aged 18 and over. We do not knowingly collect information from anyone under 18. If you think a child has given us information, contact us and we will delete it.']],
  ['13. Changes to this policy', [
    'We may update this policy. If a change is important, we will tell you by email or in the Service before it takes effect. The date at the top shows when it was last changed.']],
  ['14. Contact us', [
    `${L.entity}${L.address ? `, ${L.address}` : ''}. Email: <a href="mailto:${L.email}">${L.email}</a>.`]],
];

const PRIVACY = PRIVACY_ALL.map(([h, ps], n) => [h.replace(/^\d+\./, `${n + 1}.`), ps]);   // numbers stay in order when a section is left out
const ABOUT = [
  ['', [
    'GiftsPitch connects teams that build products with the people who use them. A team offers a gift, such as a gadget, a gift card or a product, and in return the person you choose gives a short product demo.',
    'Teams define who they want to reach and what they will send. They choose the people they want from anonymous matches and send each one an offer. Nobody receives offers unless a team has picked them.',
    'If you are the person receiving an offer, you decide. Accept it and pick a time, or pass. Your name, job title, company and email are shared with the team only when you book, and your gift ships after the call.',
    'We built GiftsPitch because cold outreach is easy to ignore and demos are hard to get. A real gift in exchange for twenty honest minutes is a fairer deal for both sides.']]];
const TEAM = [
  ['Founder: Jenilee Chen', [
    { img: 'img/jenilee-chen.jpg', alt: 'Jenilee Chen, founder of GiftsPitch, with her dog' },
    'Jenilee graduated from the University of British Columbia in 2024.',
    'Her first role out of college was in sales and marketing, where she quickly noticed how hard it was to get in front of the right customers.',
    'That problem is why she started GiftsPitch. We help sales teams identify their target personas and connect with them, and we give the people on the other side a real reason to take the call: a gift in exchange for a short demo.',
  ]],
  ['Get in touch', [`Questions, ideas or feedback? Write to Jenilee and the team at <a href="mailto:${L.email}">${L.email}</a>.`]]];
const CONTACT = [['', [
  `Questions, feedback or a request about your account? Write to us at <a href="mailto:${L.email}">${L.email}</a>.`,
  'We read every message and usually reply within a few business days.']]];
const PAGES = { terms: ['Terms of Service', TERMS], privacy: ['Privacy Policy', PRIVACY], about: ['About Us', ABOUT], team: ['About the Team', TEAM], contact: ['Contact Us', CONTACT] };
export const legalTitle = (page) => (PAGES[page] || PAGES.terms)[0];

// Turn [BRACKETED CAPS] placeholders into a yellow marker so they are easy to find.
const mark = (s) => s.replace(/\[[A-Z][A-Z ,/]*\]/g, (m) => `<mark class="todo">${m}</mark>`);
const para = (p) => (typeof p === 'string' ? `<p>${mark(p)}</p>` : p.img ? `<img class="founder" src="${p.img}" alt="${esc(p.alt || '')}" width="360" loading="lazy">` : `<ul>${p.list.map((x) => `<li>${mark(x)}</li>`).join('')}</ul>`);

export function legalView(page) {
  const [title, sections] = PAGES[page] || PAGES.terms, info = ['about', 'team', 'contact'].includes(page);
  return `<div class="legal">
    <header class="legalbar"><a href="#/people/login" aria-label="GiftsPitch home" style="text-decoration:none;color:inherit">${logo}</a>
      <span class="grow"></span><a class="muted" href="#/people/login">Sign in</a></header>
    <main class="legalmain">
      ${info ? '' : `<div class="eyebrow">Last updated ${esc(L.updated)}</div>`}
      <h1>${title}</h1>
      ${sections.map(([h, ps]) => `<section>${h ? `<h2>${h}</h2>` : ''}${ps.map(para).join('')}</section>`).join('')}
      <p class="muted" style="margin-top:36px;font-size:13px"><a href="#/legal/about">About Us</a> · <a href="#/legal/team">About the Team</a> · <a href="#/legal/contact">Contact Us</a> · <a href="#/legal/terms">Terms of Service</a> · <a href="#/legal/privacy">Privacy Policy</a>${pixelEnabled() ? `<br><a href="#" data-adoptout>${optedOut() ? 'Turn ad tracking back on' : 'Opt out of ad tracking'}</a>` : ''}<br>${socialLinks}</p>
    </main></div>`;
}
