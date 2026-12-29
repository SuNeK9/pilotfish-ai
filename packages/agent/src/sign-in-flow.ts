// A sign-in owned by the harness, as a small explicit state machine (29 Nov), not prompt rules. Real users' runs
// failed at sign-in more than anywhere else (the main cause in 26 of 121 failed runs, a cause in 38): an answer
// "code login" that was never acted on, the same sign-in question asked three times, a phone number typed into an
// email-only field, an unresolved `{{...}}` placeholder typed as text, a code sent again while the first was still on
// its way (the site cancels the first), a page tool that failed on every call. This module holds the decisions, with
// no page and no model in it; agent.ts acts on them.
//
// For one site the flow goes: choose the way (the task's words, a saved login, an answer the person already gave, the
// one way the page offers, else one choice question) → type the identifier into a field that takes it → send the code
// once → wait for it (a saved authenticator key, the inbox, then the person, asked once) → type it → signed in.

import { isAuthPath, looksLikePhone, signInPreference, type SignInWay } from "./sign-in.js";

/** What a text input takes, read from its type, inputmode, autocomplete, pattern and words. */
export type FieldTakes = "phone" | "email" | "either" | "user" | "code" | "password" | "other";

/** The parts of a snapshot node read here (a `SnapNode` is one). */
export interface FieldShape {
  tag: string;
  attrs: Record<string, string>;
  name?: string;
}

const PHONE_WORDS = /\b(phone|mobile|cell(phone)?|msisdn|tel(ephone)?)\b|\bmob(ile)?[\s_-]?(no|num(ber)?)\b/i;
const EMAIL_WORDS = /\be-?mail\b/i;
const USER_WORDS = /\b(user ?name|user ?id|log ?in( id| name)?|account (number|name|id)|member (id|number)|customer (id|number))\b/i;
const CODE_WORDS = /\b(otp|one[- ]time|verification|passcode|security code|code)\b/i;
const NOT_TEXT = new Set(["hidden", "checkbox", "radio", "submit", "button", "image", "file", "reset", "range", "color", "date", "datetime-local", "month", "week", "time"]);

/**
 * What a field takes. A field a phone number may go in: type tel, inputmode tel, autocomplete tel*, a pattern of digits
 * only, or its words name a phone; an email: type email, inputmode email, autocomplete email, a pattern with "@", or its
 * words name an email; both named ("Email or mobile number"): either; a username or login id: user (an email, a phone or
 * a name all go there). A code box or a password field is neither.
 */
export function fieldTakes(n: FieldShape): FieldTakes {
  const tag = n.tag.toLowerCase();
  if (tag !== "input") return "other";
  const type = (n.attrs["type"] ?? "text").toLowerCase();
  if (NOT_TEXT.has(type)) return "other";
  if (type === "password") return "password";
  const ac = (n.attrs["autocomplete"] ?? "").toLowerCase();
  if (ac.includes("one-time-code")) return "code";
  const mode = (n.attrs["inputmode"] ?? "").toLowerCase();
  const pattern = n.attrs["pattern"] ?? "";
  const words = [n.name, n.attrs["name"], n.attrs["id"], n.attrs["placeholder"], n.attrs["aria-label"], n.attrs["title"]].filter(Boolean).join(" ");
  const phoneWords = PHONE_WORDS.test(words);
  const emailWords = EMAIL_WORDS.test(words);
  // The browser's own reading of the field first: its type, keyboard and autofill say what it takes.
  const typedPhone = type === "tel" || mode === "tel" || /\btel\b|\btel-/.test(ac);
  const typedEmail = type === "email" || mode === "email" || /\bemail\b/.test(ac);
  if (typedEmail && !phoneWords) return "email";
  if (typedPhone && !emailWords) return "phone";
  if ((phoneWords && emailWords) || (typedPhone && emailWords) || (typedEmail && phoneWords)) return "either";
  if (phoneWords) return "phone";
  if (emailWords) return "email";
  if (/\busername\b/.test(ac) || USER_WORDS.test(words)) return "user";
  // A pattern of digits only, seven or more of them (a code box's pattern is one digit, or six): a phone number.
  const digits = /^\^?(?:\\d|\[0-9\])(?:\{(\d+)(?:,(\d*))?\}|([+*]))?\$?$/.exec(pattern.trim());
  if (digits && !CODE_WORDS.test(words)) {
    const most = digits[2] !== undefined ? (digits[2] === "" ? Infinity : Number(digits[2])) : digits[1] ? Number(digits[1]) : digits[3] ? Infinity : 1;
    if (most >= 7) return "phone";
  }
  if (pattern.includes("@")) return "email";
  if (CODE_WORDS.test(words) || n.attrs["maxlength"] === "1") return "code";
  return "other";
}

export type IdentifierKind = "phone" | "email";

/** A value's kind as an identifier: a phone number, an email address, or neither (a username). */
export function identifierKindOf(value: string): IdentifierKind | null {
  const v = value.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "email";
  if (looksLikePhone(v)) return "phone";
  return null;
}

/** Whether an identifier of `kind` may be typed into a field that takes `takes`. */
export function identifierFits(kind: IdentifierKind, takes: FieldTakes): boolean {
  if (takes === "either" || takes === "user") return true;
  return kind === takes;
}

const TAKES_WORDS: Record<FieldTakes, string> = {
  phone: "a phone number",
  email: "an email address",
  either: "an email address or a phone number",
  user: "a username",
  code: "a code",
  password: "a password",
  other: "something else",
};

/**
 * Why `value` (the identifier a placeholder stands for) may not go into a field that takes `takes`, or null. A phone
 * number is never typed into an email-only field, nor an email into a phone field (real runs: a
 * phone typed where the form wanted an email, the site refused it, and the same question came back three times).
 */
export function identifierMismatch(value: string, takes: FieldTakes): { kind: IdentifierKind; takes: FieldTakes; words: string } | null {
  const kind = identifierKindOf(value);
  if (!kind || (takes !== "phone" && takes !== "email") || identifierFits(kind, takes)) return null;
  return { kind, takes, words: TAKES_WORDS[takes] };
}

export const takesWords = (t: FieldTakes): string => TAKES_WORDS[t];

/** `{{name}}` placeholders in a text. */
const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

/**
 * The placeholders still in a text after substitution: names no secret here stands for. Typing them would put the
 * literal "{{…}}" into the field (a real run: a phone field held "{{<another site>.username}}"), so the run
 * refuses and says which ones it has.
 */
export function unresolvedPlaceholders(text: string): string[] {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]!))];
}

/** A placeholder of an identifier the person gave for a code (`SecretBroker.addIdentifier`): `{{<site>.entered_phone}}`. */
export const IDENTIFIER_PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_.-]+\.entered_(?:phone|email))\s*\}\}/;

/** Placeholder names that stand for a secret (a site's login, a code), as opposed to a page's own template text. */
export const SECRET_NAME = /\.|user|pass|code|phone|mobile|e-?mail|login|otp|pin|secret|token|key/i;

const PHONE_WAY = /\b(?:use|with|via|continue with|sign ?in with|log ?in with|login with|enter) (?:your |a |my )?(?:phone|mobile)(?: number| no\.?)?\b|\b(?:log ?in|sign ?in|login|continue) (?:with|via|using) (?:an? )?otp\b/i;
const EMAIL_WAY = /\b(?:use|with|via|continue with|sign ?in with|log ?in with|login with|enter) (?:your |an? |my )?e-?mail(?: address)?(?: instead)?\b|\be-?mail me an? (?:code|link)\b/i;

/** Whether a button, link or tab switches the page's sign-in to a phone number (or an email) for a code. */
export function wayControl(name: string, kind: IdentifierKind): boolean {
  return (kind === "phone" ? PHONE_WAY : EMAIL_WAY).test(name);
}

/** A button that moves a sign-in form on once its identifier is typed. */
export const NEXT_CONTROL = /^(?:continue|next|proceed|submit|log ?in|sign ?in|login|verify|get started|go|ok|done)\b/i;
/** Buttons that are never a sign-in form's next step. */
export const NOT_NEXT = /\b(?:cancel|back|close|google|apple|facebook|microsoft|github|twitter|linkedin|sso|forgot|reset|password|sign ?up|register|create)\b/i;

/**
 * A phone number or an email the person wrote in their own words to sign in with ("log in with 98765 43210 and the
 * OTP"): the run types it itself and asks only for the code, never a sign-in question. Only when the words name signing
 * in or a code; null otherwise (a phone number in a delivery note is no login).
 */
export function wordsIdentifier(words: string): { value: string; kind: IdentifierKind } | null {
  if (!/\b(?:sign|log) ?in|\blogin\b|\botp\b|\bone[- ]time\b|\bverification code\b|\bcode\b/i.test(words)) return null;
  const email = /[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}/i.exec(words)?.[0];
  if (email && /\b(?:sign|log) ?in|\blogin\b|\be-?mail\b/i.test(words)) return { value: email, kind: "email" };
  // A date or an amount is no phone number: ten digits or more, a leading "+", or the words naming a phone.
  const phoneSaid = /\b(?:phone|mobile|cell|number)\b/i.test(words);
  for (const m of words.matchAll(/\+?\d[\d\s().-]{5,18}\d/g)) {
    const v = m[0].trim();
    const digits = v.replace(/\D/g, "").length;
    if (looksLikePhone(v) && (digits >= 10 || v.startsWith("+") || phoneSaid) && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { value: v, kind: "phone" };
  }
  return null;
}

/** A control that sends or sends again a sign-in code or link ("Send OTP", "Get code", "Resend", "Text me a code"). */
export const SEND_CODE_CONTROL =
  /\b(?:re-?send|send (?:it |the code |a new code |code |otp )?again|(?:send|get|request|text|email) (?:me )?(?:an? |the |another |new |a new )?(?:one[- ]time |verification |login |sign[- ]?in |security )?(?:otp|code|passcode|password|sms|link|pin)\b|didn.?t (?:get|receive))/i;

/** Whether a control's name says it sends or resends a sign-in code. */
export const sendsCode = (name: string): boolean => SEND_CODE_CONTROL.test(name);

/** A control about something else than opening the site's own sign-in: another audience's, an account's settings, a way out. */
const NOT_THE_OPENER =
  /\b(?:partners?|sellers?|vendors?|merchants?|employees?|staff|admin|business|agents?|affiliates?|developers?|security|settings|details|history|activity|alerts|help|trouble|forgot\w*|why|how|without|out|sso)\b/i;
/**
 * The control that opens a site's sign-in from a page with no sign-in form ("Sign in", "Login / Sign up", "Hello, sign
 * in"), of the names given: one that begins with it, then a greeting that asks for it, then the only one that names it at
 * all; its index, or -1.
 */
export function signInOpener(names: readonly string[]): number {
  const all = names.map((n, i) => ({ n: n.replace(/\s+/g, " ").trim(), i })).filter(({ n }) => n.length <= 60 && /\b(?:sign|log)[ -]?in\b/i.test(n) && !NOT_THE_OPENER.test(n));
  const first = all.find(({ n }) => /^(?:sign|log)[ -]?in\b/i.test(n)) ?? all.find(({ n }) => /^(?:hello|hi|hey|welcome)\b[,.! ]*(?:please )?(?:sign|log)[ -]?in\b/i.test(n));
  if (first) return first.i;
  return new Set(all.map(({ n }) => n.toLowerCase())).size === 1 ? all[0]!.i : -1;
}

/** A site's words that it does not take the phone number, email or username it was given. */
const ID_REFUSED =
  /\b(?:invalid|incorrect|wrong|unrecogni[sz]ed|unregistered)\b|\b(?:is|are|was|were|does|do|did|could|can)(?:n['’]?t| not) (?:a )?(?:valid|correct|right|registered|recogni[sz]ed?|found|exist|match|look (?:right|valid)|seem)\b|\bnot (?:a )?(?:valid|correct|registered|recogni[sz]ed|found|associated|linked)\b|\b(?:enter|provide|use) (?:a|an|your) (?:valid|correct)\b|\b(?:can['’]?t|cannot|can not|couldn['’]?t|could not|unable to) (?:find|locate|recogni[sz]e)\b|\bno (?:[\w-]+ )?(?:account|user) (?:found|exists?|with|for|matches)\b/i;
/** Words about something else a sign-in page refuses (a code, a password, a check), or a fault of the site's own. */
const NOT_THE_ID = /\b(?:went wrong|try (?:again )?later|otp|passcode|captcha|password|characters you see|(?<!country |calling |dial )code)\b/i;
/**
 * The page's line refusing the identifier just sent ("Invalid mobile number"), of the lines not there before it was
 * typed; null when none does. `before` null: it is not known what the page said before (typed by the model).
 */
export function idRefusal(before: string | null, after: string): string | null {
  const norm = (l: string) => l.replace(/\s+/g, " ").trim();
  const had = new Set((before ?? "").split("\n").map(norm));
  for (const raw of after.split("\n")) {
    const l = norm(raw);
    if (l && l.length <= 160 && !had.has(l) && ID_REFUSED.test(l) && !NOT_THE_ID.test(l)) return l;
  }
  return null;
}

const CODE_INSTEAD = /\b(?:use|with|via|using|by)\s+(?:\w+[- ]){0,3}(?:code|otp|passcode)\b/i;
/**
 * A control on a page asking for a password that signs in with a one-time code instead ("Get an OTP on your phone",
 * "Email me a code", "Sign in with a code"): never one for a forgotten password, an app's or a QR code, or a resend.
 */
export function codeInsteadControl(name: string): boolean {
  if (!/\b(?:otp|code|passcode|one[- ]time)\b/i.test(name)) return false;
  if (/\b(?:forgot\w*|reset|recover\w*|trouble|re-?send|again|authenticator|app|qr|pass ?key|recovery|backup|promo|coupon|gift|referral|postal|zip|invite)\b/i.test(name)) return false;
  return sendsCode(name) || CODE_INSTEAD.test(name);
}

/** The site's own words that its code or link is no longer good: then, and only then, a new one may be asked for. */
export const CODE_EXPIRED = /\b(?:code|otp|one[- ]time password|passcode|link)\b[^.!?\n]{0,40}\b(?:has |have |is )?(?:expired|timed out|no longer valid)\b|\bexpired (?:code|otp|link)\b|\b(?:request|get) a new (?:code|otp|link)\b/i;

/**
 * A control that takes a passkey or security-key page to the site's other ways ("Other ways to sign in", "Sign in
 * another way", "Use your password instead", "Can't use your passkey?"): an org sign-in that always lands on the passkey
 * page (seven runs, about 23 minutes of a person's time, no form field reached) is passed by this route, never by a
 * live-view wait.
 */
export const OTHER_WAYS =
  /\b(?:other ways? to (?:sign|log) ?in|(?:sign|log) ?in (?:another|a different) way|(?:use|try) (?:another|a different|other) (?:way|method|option)|try another way|more (?:sign[- ]?in |login )?options|other (?:sign[- ]?in |login )?options|use (?:your |a |my )?password(?: instead)?|(?:sign|log) ?in with (?:a |your |my )?password|use (?:a |an )?(?:verification )?code(?: instead)?|(?:can['’]?t|cannot|unable to) use (?:your |my |a )?(?:passkey|security key)|(?:i )?don['’]?t have (?:my |a )?(?:passkey|security key|device))\b/i;

/** How a run signs in to a site. */
export type SignInMethod = "password" | "phone_code" | "email_code" | "passkey" | "provider";

/** A saved login's shape, as the run may know it (never its values). */
export interface SavedLoginShape {
  password: boolean;
  /** Its OTP tag: where the site sends its codes. */
  otp?: "sms" | "email";
}

/** The way chosen, and where it came from; or the ways to ask the person to choose between; or nothing to go on. */
export type MethodChoice = { method: SignInMethod; from: "task" | "saved" | "answered" | "page" } | { ask: SignInWay[] } | null;

const FORM_METHOD: Partial<Record<SignInWay, SignInMethod>> = { password: "password", phone_code: "phone_code", email_code: "email_code", passkey: "passkey" };

/**
 * The way to sign in, in order: the way the person already answered in this conversation (never asked twice), the
 * task's and their messages' own words ("with my phone number", "the code to my email"), a saved login for the site (a
 * password, else its OTP tag), the one way the page offers; else, the page offering two or more, one choice question
 * listing them (`ask`); else nothing to go on (null). A way the words or the saved login name is taken whether or not
 * the page shows it yet (a page that takes the identifier first shows the rest after it).
 */
export function chooseSignInMethod(o: { words: readonly string[]; saved?: SavedLoginShape; answered?: SignInMethod; offered: readonly SignInWay[] }): MethodChoice {
  if (o.answered) return { method: o.answered, from: "answered" };
  const said = signInPreference(o.words);
  if (said) return { method: said === "phone" ? "phone_code" : said === "email_code" ? "email_code" : "password", from: "task" };
  if (o.saved) {
    if (o.saved.password) return { method: "password", from: "saved" };
    if (o.saved.otp) return { method: o.saved.otp === "sms" ? "phone_code" : "email_code", from: "saved" };
  }
  const ways = o.offered.filter((w) => w !== "identifier_first");
  if (ways.length === 1 && FORM_METHOD[ways[0]!]) return { method: FORM_METHOD[ways[0]!]!, from: "page" };
  if (o.offered.length >= 2) return { ask: [...o.offered] };
  return null;
}

/** Whether the task's own words ask to sign in before anything else ("sign in first", "log in, then …"). */
export function signInFirstAsked(task: string): boolean {
  return /\b(?:first|before (?:anything|you|searching|browsing|starting))\b[^.!?\n]{0,30}\b(?:sign|log) ?in\b|\b(?:sign|log) ?in\b[^.!?\n]{0,30}\b(?:first|before (?:anything|you|searching|browsing|starting))\b|^\s*(?:please\s+)?(?:sign|log) ?in(?:to)?\b[^.!?\n]{0,60}\b(?:then|and then|after that)\b/i.test(task);
}

/**
 * The person's words use something their account on the site keeps: their saved address, card, location or details ("use
 * my saved address if one is set", "use one of my saved cards", "my saved delivery address Home"). Only a signed-in page
 * lists those, so signing in comes first (1 Dec, a real session: answered "use my saved address", the run set a typed
 * location signed out, asked for the address again, and found the saved list only after a later sign-in).
 */
export function usesAccountKept(text: string): boolean {
  return /\b(?:my|our|the)\s+(?:saved|stored|default)\s+(?:[a-z]+\s+){0,2}?(?:address(?:es)?|cards?|payment(?:\s+methods?)?|details|location|upi(?:\s+ids?)?)\b|\bsaved\s+(?:address(?:es)?|cards?|locations?)\b|\b(?:one of )?my saved\b/i.test(text);
}

/**
 * The executor's line for a task that needs the person's account (29 Nov): sign-in is a soft prerequisite. What works
 * signed out (setting the location, opening a menu or a product, searching) comes first; the sign-in happens at the
 * step that needs it (the cart, checkout, the account's own pages), unless the task asks to sign in first. Five real
 * runs never reached the location or the menu because they stopped at a sign-in loop first.
 */
export const SIGN_IN_WHEN_NEEDED =
  "ACCOUNT: this task needs the person's own account on the site. Do what works signed out first (set the location, open the menu or the product, search), and sign in at the step that needs it (the cart, checkout, the account's own pages), or at once when the site will not go on without it. Look whether the site shows you signed in (an account menu, their name or initials); if not, open its sign-in and call ask_user with kind \"login\" saying what the account is needed for (a saved login is typed by the harness by itself). If the person skips it, do all you can without an account and say what needed one.";

/** How long a code sent is taken to be on its way: past it, a new one may be asked for (codes last 5-10 minutes). */
export const CODE_PENDING_MS = 10 * 60_000;

/**
 * A question about what signing in asks (a one-time code, a password, credentials): never asked up front. A code does
 * not exist until the site sends it, and secrets go through the sign-in hand-off (a sealed form), never a plain question
 * whose answer reaches the model. A postal "PIN code", a promo or coupon code and a zip code are not sign-in values.
 */
export const SIGN_IN_ASK =
  /\b(?:otp|one[- ]time|passcodes?|passwords?|passphrase|two[- ]factor|2fa|mfa|verification code|security code|auth(?:entication)? code|(?:log ?in|sign[- ]?in) (?:code|details|credentials)|credentials|username)\b|\bcode\b[^?]{0,40}\b(?:sent|texted|emailed|text(?:s|ed)? (?:to )?(?:you|me)|receive[ds]?)\b/i;
/** The account to sign in with (an email, phone or account named beside logging in): the sign-in card asks it. */
const SIGN_IN_WORD = /\b(?:sign|log)[- ]?(?:in|on|into)\b|\blogin\b/i;
const IDENTIFIER_WORD = /\b(?:e-?mail|phone|mobile|number|account|user ?id)\b/i;
export const asksSignIn = (question: string): boolean => SIGN_IN_ASK.test(question) || (SIGN_IN_WORD.test(question) && IDENTIFIER_WORD.test(question));

/**
 * A question for the email or phone the person's account already has ("What email address is your account registered
 * with?", "Which mobile number is linked to your account?"): what signing in asks, in other words, so the sign-in's to
 * ask, and never when a login is saved. Only on a task that signs in (the plan's `account`): elsewhere a registered
 * number may be what a form needs. Never a value to set or change, nor another kind of account (a bank's, a bill's).
 * 29 Dec, live: a saved phone number, and the plan asked for the account's email before starting.
 */
export function asksAccountIdentifier(question: string): boolean {
  const q = question.replace(/\s+/g, " ");
  if (!/\b(?:e-?mail(?: address| id)?|phone|mobile|user ?id|user ?name)\b/i.test(q) || !/\baccount\b/i.test(q)) return false;
  if (/\b(?:new|chang\w*|updat\w*|replac\w*|creat\w*|open(?:ing)?|add(?:ed|ing)?|set|recover\w*|send|sent|deliver\w*|contact|call|receipt|invoice|confirmation|recharge|top[- ]?up|bill\w*|bank|card|wallet|upi|electricity|gas|water|consumer|loan|insurance|someone|friend|recipient|their|his|her)\b/i.test(q)) return false;
  return /\b(?:registered|associated|linked|connected|tied|on file|on|for|with|use[sd]?|under|your)\b/i.test(q);
}

/**
 * A plan's criterion about how the sign-in is done ("The account email was entered", "The 4-digit text-message code was
 * entered and accepted"), not that the person is signed in: a person signed in already, or signed in another way, would
 * fail it. Kept when it says a signed-in state, when the value is one the task itself is about (`task` names it), and
 * always when it says what must not happen ("No password or verification code is entered").
 */
export function signInStepOnly(criterion: string, task: string): boolean {
  if (/\b(?:no|not|nor|none|nothing|nobody|never|without|before|avoid\w*|stop\w*|refus\w*|unless|if|\w+n['’]t|cannot)\b/i.test(criterion)) return false;
  if (/\b(?:signed|logged)[- ]?(?:in|out)\b/i.test(criterion) || !/\b(?:enter(?:ed)?|typed|submitted|provided|requested|received|accepted|used|filled)\b/i.test(criterion)) return false;
  if (/\b(?:new|chang\w*|updat\w*|reset|sav(?:ed|ing) (?:to|on|in)|promo\w*|coupon|discount|voucher|gift|referral|postal|pin ?code|zip|country|product|item|tracking|form)\b/i.test(criterion)) return false;
  const what = /\b(?:otp|one[- ]time|passcode|verification code|security code|(?:text|sms|text[- ]message|e-?mail(?:ed)?|login|log-in|sign-in|\d-digit)[- ](?:\w+[- ])?code)\b/i.test(criterion)
    ? /\b(?:otp|code|passcode|one[- ]time)\b/i
    : /\bpassword\b/i.test(criterion)
      ? /\bpassword\b/i
      : /\b(?:account|login|log-in|sign-in|registered|person's)(?:'s)? (?:e-?mail|phone|mobile|user ?name)\b/i.test(criterion)
        ? /\b(?:e-?mail|phone|mobile|number|user ?name)\b/i
        : null;
  return !!what && !what.test(task);
}

/** Where a site's sign-in stands in a run. */
export type SignInStage = "start" | "identifier" | "code_sent" | "code_given" | "accepted" | "signed_in" | "refused";

interface SiteFlow {
  stage: SignInStage;
  /** When the code was last sent (ms), and how often in the run. */
  sentAt: number;
  sends: number;
  /** A new code may be asked for once: the site said the code expired, or the person asked for another. */
  resendOk: boolean;
  /** The identifier placeholder typed for it. */
  identifier?: string;
  /** What the person answered for this site in this conversation (a way, an identifier, a login): never asked again. */
  answered: Set<string>;
}

/**
 * The sign-in state of every site in a run, shared by its executors (a retry leg, a stronger model, the next part).
 * Keyed by site; a code sent from any page of a site cancels one sent from another page of it.
 */
export class SignInFlows {
  private readonly sites = new Map<string, SiteFlow>();

  private of(site: string): SiteFlow {
    let f = this.sites.get(site);
    if (!f) this.sites.set(site, (f = { stage: "start", sentAt: 0, sends: 0, resendOk: false, answered: new Set() }));
    return f;
  }

  stage(site: string): SignInStage {
    return this.sites.get(site)?.stage ?? "start";
  }

  /** The identifier was typed (its placeholder's name). */
  identifierTyped(site: string, name: string): void {
    const f = this.of(site);
    f.identifier = name;
    if (f.stage === "start" || f.stage === "refused") f.stage = "identifier";
  }

  identifier(site: string): string | undefined {
    return this.sites.get(site)?.identifier;
  }

  /** The site sent a code (its code step shows after a send, or the person was asked for it). */
  codeSent(site: string, at = Date.now()): void {
    const f = this.of(site);
    if (f.stage === "code_sent" && at - f.sentAt < CODE_PENDING_MS && !f.resendOk) return;
    f.stage = "code_sent";
    f.sentAt = at;
    f.sends++;
    f.resendOk = false;
  }

  /** A code was given for the site (the person's, the inbox's, the authenticator's). */
  codeGiven(site: string): void {
    const f = this.of(site);
    if (f.stage === "code_sent" || f.stage === "identifier" || f.stage === "start") f.stage = "code_given";
  }

  /** The site took the code (its code step went): nothing is on its way any more. */
  accepted(site: string): void {
    const f = this.sites.get(site);
    if (f && (f.stage === "code_sent" || f.stage === "code_given")) f.stage = "accepted";
  }

  /** The site said its code expired: one new code may be asked for. */
  expired(site: string): void {
    const f = this.sites.get(site);
    if (f && (f.stage === "code_sent" || f.stage === "code_given")) f.resendOk = true;
  }

  /** The person asked for a new code: one may be sent. */
  resendAsked(site: string): void {
    this.of(site).resendOk = true;
  }

  signedIn(site: string): void {
    const f = this.of(site);
    f.stage = "signed_in";
    f.resendOk = false;
  }

  refused(site: string): void {
    this.of(site).stage = "refused";
  }

  /** A code is on its way for the site: sent within CODE_PENDING_MS, not expired, not asked again, not signed in. */
  pending(site: string, now = Date.now()): boolean {
    const f = this.sites.get(site);
    return !!f && (f.stage === "code_sent" || f.stage === "code_given") && now - f.sentAt < CODE_PENDING_MS && !f.resendOk;
  }

  /** How many codes the site was sent in this run. */
  sends(site: string): number {
    return this.sites.get(site)?.sends ?? 0;
  }

  /** Why pressing a send or resend control must wait, or null. */
  sendGuard(site: string, now = Date.now()): string | null {
    if (!this.pending(site, now)) return null;
    const f = this.sites.get(site)!;
    const ago = Math.max(1, Math.round((now - f.sentAt) / 1000));
    return `Not pressed: ${site} sent a sign-in code ${ago} s ago, and it is still on its way. Sending again makes the site send a new code and cancel the first, so the code the person reads would be refused. Ask for this one with ask_user kind "code" (its field may still be drawing: look at the page again). A new code is sent only when the site says the code expired, or when the person asks for one (the code question offers that).`;
  }

  /** Why typing the identifier again (which sends a new code) must wait, or null. */
  identifierGuard(site: string, now = Date.now()): string | null {
    if (!this.pending(site, now)) return null;
    const f = this.sites.get(site)!;
    const ago = Math.max(1, Math.round((now - f.sentAt) / 1000));
    return `Not typed: the phone number or email for ${site} was already sent ${ago} s ago, and its code is on its way. Submitting it again sends a new code and cancels the first. Ask for the code with ask_user kind "code"; do not go back to the number.`;
  }

  /** The person answered `what` for the site in this conversation ("method", "identifier", "login"). */
  answered(site: string, what: string): void {
    this.of(site).answered.add(what);
  }

  wasAnswered(site: string, what: string): boolean {
    return !!this.sites.get(site)?.answered.has(what);
  }
}

/** Pages about the company or the rules, and ways out: never where a site's own sign-in button is looked for. */
const NOT_A_SHOP_PAGE = /(?:^|[/_-])(?:about|blogs?|careers?|jobs|press|news|legal|terms|privacy|policy|policies|cookies?|refunds?|contact|help|support|faqs?|sitemap|log-?out|sign-?out|unsubscribe|delete|remove|cart|checkout)(?:$|[/._-])|\.[a-z0-9]{2,4}$/i;

/**
 * One address of each kind of page among a page's links, in the order to look: those under the page's own path first
 * (a city's day passes from the city), then the rest as listed. Two links are of one kind when they differ only in a
 * part that takes many values there (forty cities, a hundred products). Kinds in `seen` are left out, and new ones added.
 */
export function onePageOfEachKind(links: string[], from: string, seen: Set<string>, many = 4): string[] {
  const base = new URL(from);
  const here = base.pathname.replace(/\/$/, "");
  const paths = new Map<string, string[]>();
  for (const link of links) {
    if (!URL.canParse(link, from)) continue;
    const u = new URL(link, from);
    if (u.host !== base.host || !/^https?:$/.test(u.protocol) || isAuthPath(u.pathname) || NOT_A_SHOP_PAGE.test(u.pathname)) continue;
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length && u.pathname.replace(/\/$/, "") !== here) paths.set(u.origin + u.pathname, parts);
  }
  // Part by part, a place where many values stand under the same beginning reads as "*".
  const kinds = new Map([...paths.keys()].map((u) => [u, ""]));
  for (let i = 0; i < 6; i++) {
    const values = new Map<string, Set<string>>();
    for (const [u, parts] of paths) if (parts[i] !== undefined) values.set(kinds.get(u)!, (values.get(kinds.get(u)!) ?? new Set()).add(parts[i]!));
    const next = new Map([...paths].map(([u, parts]) => [u, parts[i] === undefined ? kinds.get(u)! : `${kinds.get(u)!}/${values.get(kinds.get(u)!)!.size > many ? "*" : parts[i]}`]));
    for (const [u, k] of next) kinds.set(u, k);
  }
  const out: string[] = [];
  // The address counts beside its kind: a page that lists fewer of them names the same one differently.
  for (const [u, k] of kinds) {
    if (!seen.has(k) && !seen.has(u)) out.push(u);
    seen.add(k).add(u);
  }
  const under = (u: string) => (here && new URL(u).pathname.startsWith(`${here}/`) ? 0 : 1);
  return out.sort((a, b) => under(a) - under(b));
}

/** A short line that shows only once someone is signed in: a way out, or a greeting with a name ("Hi Ada"), never "Hello, sign in". */
export function greetsSomeone(line: string): boolean {
  const t = line.replace(/\s+/g, " ").trim();
  return t.length <= 40 && (/^(?:log|sign) ?out$/i.test(t) || /^(?:hi|hello|hey|welcome back),? (?!there\b|guest\b|user\b|sign|log|and\b|to\b|we\b|i\b|everyone\b|again\b)\p{L}[\p{L}\p{M}.' -]*[!👋]*$/iu.test(t));
}
