import { describe, expect, it } from "vitest";
import {
  chooseSignInMethod,
  CODE_EXPIRED,
  CODE_PENDING_MS,
  fieldTakes,
  identifierFits,
  idRefusal,
  identifierKindOf,
  identifierMismatch,
  OTHER_WAYS,
  sendsCode,
  signInFirstAsked,
  signInOpener,
  SignInFlows,
  unresolvedPlaceholders,
  wayControl,
  wordsIdentifier,
  greetsSomeone,
  onePageOfEachKind,
} from "./sign-in-flow.js";

const input = (attrs: Record<string, string>, name = "") => ({ tag: "input", attrs, name });

describe("the control that opens a site's sign-in", () => {
  const pick = (...names: string[]) => names[signInOpener(names)] ?? null;
  it("is its own Sign in button, whatever else names an account", () => {
    expect(pick("Hello, sign in Account & Lists", "Expand Account and Lists", "Login & security Edit login, name, and mobile number", "Your seller account", "Close your account")).toBe("Hello, sign in Account & Lists");
    expect(pick("Shop", "Partner login", "Login / Sign Up")).toBe("Login / Sign Up");
    expect(pick("Sign in for sellers", "Sign in")).toBe("Sign in");
    expect(pick("Account Login", "Cart")).toBe("Account Login");
  });
  it("is none where the page has none, or only other people's, or several to choose from", () => {
    for (const names of [["Partner login", "Employee login"], ["Login & security", "Sign out"], ["Region 1 login", "Region 2 login"], ["Why sign in?", "Forgot login?"], ["Shop", "Cart"], []]) expect(pick(...names), names.join()).toBeNull();
  });
});

describe("a site's words that it did not take the number, email or username", () => {
  it("reads the line that is new after it was sent, whatever the kind", () => {
    const form = "Sign in\nMobile number or email\nContinue\nNew here? Create an account";
    for (const line of [
      "Invalid mobile number",
      "Incorrect phone number. Please correct it and try again.",
      "Please enter a valid email address",
      "We cannot find an account with that email address",
      "No account found with this username",
      "Sorry, we don't recognise this username. This user does not exist.",
      "This number is not registered with us",
      "That email isn't valid",
      "Couldn’t find your account",
      "The country code is incorrect",
    ])
      expect(idRefusal(form, `${form}\n${line}`), line).toBe(line);
  });

  it("is no refusal of the number: words there before, a code's, a password's or a check's error, a plain page", () => {
    const hint = "Sign in\nPlease enter a valid mobile number to get offers\nContinue";
    expect(idRefusal(hint, hint)).toBeNull();
    for (const line of ["Incorrect password", "Invalid code. Try again", "The OTP is not valid", "Wrong captcha", "Enter your password", "Welcome back", "Something went wrong", "This is not valid right now, try again later", "Your account is linked", "We sent a text to your number"]) expect(idRefusal("Sign in", `Sign in\n${line}`), line).toBeNull();
    // Not known what was there before: the words alone decide.
    expect(idRefusal(null, "Sign in\nInvalid mobile number")).toBe("Invalid mobile number");
  });
});

describe("what a sign-in field takes", () => {
  it("reads the browser's own type, keyboard and autofill first, then the field's words and pattern", () => {
    expect(fieldTakes(input({ type: "tel" }))).toBe("phone");
    expect(fieldTakes(input({ type: "text", inputmode: "tel" }))).toBe("phone");
    expect(fieldTakes(input({ type: "text", autocomplete: "tel-national" }))).toBe("phone");
    expect(fieldTakes(input({ type: "email" }))).toBe("email");
    expect(fieldTakes(input({ type: "text", inputmode: "email" }))).toBe("email");
    expect(fieldTakes(input({ type: "text", autocomplete: "email" }))).toBe("email");
    expect(fieldTakes(input({ type: "text" }, "Mobile number"))).toBe("phone");
    expect(fieldTakes(input({ type: "text", placeholder: "Work email" }))).toBe("email");
    expect(fieldTakes(input({ type: "text", placeholder: "Email or mobile number" }))).toBe("either");
    expect(fieldTakes(input({ type: "email" }, "Email or phone"))).toBe("either");
    expect(fieldTakes(input({ type: "text", autocomplete: "username" }))).toBe("user");
    expect(fieldTakes(input({ type: "text" }, "Username"))).toBe("user");
    expect(fieldTakes(input({ type: "password" }))).toBe("password");
    expect(fieldTakes(input({ type: "text", autocomplete: "one-time-code" }))).toBe("code");
    expect(fieldTakes(input({ type: "text", maxlength: "1" }))).toBe("code");
    expect(fieldTakes({ tag: "button", attrs: {} })).toBe("other");
    expect(fieldTakes(input({ type: "checkbox" }))).toBe("other");
  });

  it("a pattern of seven or more digits is a phone field; a one-digit code box's pattern is not", () => {
    expect(fieldTakes(input({ type: "text", pattern: "[0-9]{10}" }))).toBe("phone");
    expect(fieldTakes(input({ type: "text", pattern: "\\d{7,15}" }))).toBe("phone");
    expect(fieldTakes(input({ type: "text", pattern: "[0-9]{1}" }))).not.toBe("phone");
    expect(fieldTakes(input({ type: "text", pattern: "[0-9]{6}" }, "Verification code"))).toBe("code");
    expect(fieldTakes(input({ type: "text", pattern: ".+@.+" }))).toBe("email");
  });
});

describe("an identifier goes only into a field of its kind", () => {
  it("knows a phone number from an email from a username", () => {
    expect(identifierKindOf("+91 98765 43210")).toBe("phone");
    expect(identifierKindOf("(415) 555-0134")).toBe("phone");
    expect(identifierKindOf("ada@example.com")).toBe("email");
    expect(identifierKindOf("ada_l")).toBeNull();
  });

  it("never a phone into an email-only field, nor an email into a phone field; a field for both or a username takes either", () => {
    expect(identifierFits("phone", "phone")).toBe(true);
    expect(identifierFits("phone", "email")).toBe(false);
    expect(identifierFits("email", "phone")).toBe(false);
    expect(identifierFits("phone", "either")).toBe(true);
    expect(identifierFits("email", "user")).toBe(true);
    expect(identifierMismatch("+91 98765 43210", "email")).toMatchObject({ kind: "phone", takes: "email", words: "an email address" });
    expect(identifierMismatch("ada@example.com", "phone")).toMatchObject({ kind: "email", takes: "phone" });
    expect(identifierMismatch("+91 98765 43210", "either")).toBeNull();
    expect(identifierMismatch("+91 98765 43210", "phone")).toBeNull();
    // A username is no identifier of a kind: nothing to refuse.
    expect(identifierMismatch("ada_l", "email")).toBeNull();
  });
});

describe("placeholders that stand for nothing", () => {
  it("lists the {{…}} names left after substitution, each once", () => {
    expect(unresolvedPlaceholders("{{shop.test.username}}")).toEqual(["shop.test.username"]);
    expect(unresolvedPlaceholders("hi {{ a.b }} and {{a.b}} and {{c}}")).toEqual(["a.b", "c"]);
    expect(unresolvedPlaceholders("+91 98765 43210")).toEqual([]);
  });
});

describe("controls that send a code", () => {
  it("are told from the form's other buttons", () => {
    for (const name of ["Send OTP", "Get OTP", "Resend code", "Resend OTP", "Send One Time Password", "Send code", "Send me a code", "Email me a link", "Text me a code", "Didn't get it?", "Send it again", "Request a new code"]) expect(sendsCode(name), name).toBe(true);
    for (const name of ["Continue", "Send", "Sign in", "Verify", "Send reset link", "Login with OTP", "Forgot password?"]) expect(sendsCode(name), name).toBe(false);
  });

  it("the page's own switch to a phone or an email way", () => {
    expect(wayControl("Use phone number", "phone")).toBe(true);
    expect(wayControl("Login with OTP", "phone")).toBe(true);
    expect(wayControl("Continue with email", "email")).toBe(true);
    expect(wayControl("Continue with Google", "email")).toBe(false);
    expect(wayControl("Continue with email", "phone")).toBe(false);
  });

  it("the site's own word that its code expired, and a passkey page's other ways", () => {
    expect(CODE_EXPIRED.test("This code has expired. Request a new one.")).toBe(true);
    expect(CODE_EXPIRED.test("OTP expired")).toBe(true);
    expect(CODE_EXPIRED.test("Enter the code we sent")).toBe(false);
    for (const name of ["Other ways to sign in", "Sign in another way", "Use your password instead", "Can't use your passkey?", "Try another way", "More sign-in options"]) expect(OTHER_WAYS.test(name), name).toBe(true);
    expect(OTHER_WAYS.test("Sign in with a passkey")).toBe(false);
  });
});

describe("the way to sign in", () => {
  it("an answer the person already gave wins, then their words, then a saved login, then the one way the page offers", () => {
    expect(chooseSignInMethod({ words: ["use my password"], answered: "phone_code", offered: ["password", "phone_code"] })).toEqual({ method: "phone_code", from: "answered" });
    expect(chooseSignInMethod({ words: ["order lunch, log in with my phone number and OTP"], offered: ["password", "phone_code"] })).toEqual({ method: "phone_code", from: "task" });
    expect(chooseSignInMethod({ words: ["order lunch"], saved: { password: true }, offered: ["password", "phone_code"] })).toEqual({ method: "password", from: "saved" });
    expect(chooseSignInMethod({ words: ["order lunch"], saved: { password: false, otp: "sms" }, offered: ["identifier_first"] })).toEqual({ method: "phone_code", from: "saved" });
    expect(chooseSignInMethod({ words: ["order lunch"], offered: ["phone_code"] })).toEqual({ method: "phone_code", from: "page" });
  });

  it("two or more ways and nothing to go on: one choice question listing them; nothing readable: none", () => {
    expect(chooseSignInMethod({ words: ["order lunch"], offered: ["password", "phone_code", "passkey"] })).toEqual({ ask: ["password", "phone_code", "passkey"] });
    expect(chooseSignInMethod({ words: ["order lunch"], offered: [] })).toBeNull();
  });

  it("a phone number or email the person wrote to sign in with is theirs to use; a date or a delivery number is not", () => {
    expect(wordsIdentifier("log in with 98765 43210 and the OTP, then add milk")).toEqual({ value: "98765 43210", kind: "phone" });
    expect(wordsIdentifier("sign in as ada@example.com and check my orders")).toEqual({ value: "ada@example.com", kind: "email" });
    expect(wordsIdentifier("book a table for 2026-11-29 at 8")).toBeNull();
    expect(wordsIdentifier("deliver to the door, call 98765 43210")).toBeNull();
    expect(wordsIdentifier("log in and book for 2026-11-29")).toBeNull();
  });

  it("signs in first only when the task says so", () => {
    expect(signInFirstAsked("Sign in first, then book my desk for tomorrow")).toBe(true);
    expect(signInFirstAsked("log in before searching, and find my last order")).toBe(true);
    expect(signInFirstAsked("Log in to the shop and then add bread to the cart")).toBe(true);
    expect(signInFirstAsked("Add bread to my cart on shop.test")).toBe(false);
    expect(signInFirstAsked("Book my desk every weekday morning")).toBe(false);
  });
});

describe("a site's sign-in state (SignInFlows)", () => {
  it("start → identifier → code sent: while it is on its way, no send or resend press and no second submit of the identifier", () => {
    const f = new SignInFlows();
    const t0 = 1_000_000;
    expect(f.stage("shop.test")).toBe("start");
    expect(f.pending("shop.test", t0)).toBe(false);
    expect(f.sendGuard("shop.test", t0)).toBeNull();
    f.identifierTyped("shop.test", "shop.test.entered_phone");
    expect(f.stage("shop.test")).toBe("identifier");
    expect(f.identifier("shop.test")).toBe("shop.test.entered_phone");
    f.codeSent("shop.test", t0);
    expect(f.stage("shop.test")).toBe("code_sent");
    expect(f.pending("shop.test", t0 + 5_000)).toBe(true);
    expect(f.sendGuard("shop.test", t0 + 5_000)).toMatch(/^Not pressed: shop\.test sent a sign-in code 5 s ago/);
    expect(f.identifierGuard("shop.test", t0 + 5_000)).toMatch(/^Not typed:/);
    // Seen again (the code step still showing): the same code, not a second send.
    f.codeSent("shop.test", t0 + 6_000);
    expect(f.sends("shop.test")).toBe(1);
    // Another site is not held by it.
    expect(f.pending("other.test", t0 + 5_000)).toBe(false);
  });

  it("the site's own expiry, or the person's request, lets one new code through; then it is on its way again", () => {
    const f = new SignInFlows();
    f.codeSent("shop.test", 0);
    f.expired("shop.test");
    expect(f.pending("shop.test", 1_000)).toBe(false);
    expect(f.sendGuard("shop.test", 1_000)).toBeNull();
    f.codeSent("shop.test", 2_000);
    expect(f.sends("shop.test")).toBe(2);
    expect(f.pending("shop.test", 3_000)).toBe(true);
    f.resendAsked("shop.test");
    expect(f.pending("shop.test", 3_000)).toBe(false);
  });

  it("a code accepted, a sign-in finished, or the code's time gone: nothing is on its way", () => {
    const f = new SignInFlows();
    f.codeSent("a.test", 0);
    f.accepted("a.test");
    expect(f.pending("a.test", 10)).toBe(false);
    f.codeSent("b.test", 0);
    f.signedIn("b.test");
    expect(f.stage("b.test")).toBe("signed_in");
    expect(f.pending("b.test", 10)).toBe(false);
    f.codeSent("c.test", 0);
    expect(f.pending("c.test", CODE_PENDING_MS - 1)).toBe(true);
    expect(f.pending("c.test", CODE_PENDING_MS + 1)).toBe(false);
  });

  it("what the person answered for a site is remembered: never asked again in the run", () => {
    const f = new SignInFlows();
    expect(f.wasAnswered("shop.test", "identifier")).toBe(false);
    f.answered("shop.test", "identifier");
    expect(f.wasAnswered("shop.test", "identifier")).toBe(true);
    expect(f.wasAnswered("other.test", "identifier")).toBe(false);
  });
});

describe("asksSignIn", () => {
  it("knows a question about what signing in asks, and leaves other codes alone", async () => {
    const { asksSignIn } = await import("./sign-in-flow.js");
    for (const q of ["What is the one-time code the site texted to your mobile number?", "What is your password?", "Which OTP did you get?", "What is the verification code?", "What are your login details for the site?", "What code was sent to your email?", "Your 2FA code?", "Which email do you sign in with?", "Which account should I log in with?"]) expect(asksSignIn(q), q).toBe(true);
    for (const q of ["What is your delivery PIN code?", "Do you have a promo code?", "Which zip code should I search?", "Which dates is the stay for?", "What coupon code should I apply?", "What email should the receipt go to?", "Should I sign up for the newsletter with your email?", "What phone number should the delivery partner call?"]) expect(asksSignIn(q), q).toBe(false);
  });
});

it("a question for the email or phone the person's account already has is the sign-in's", async () => {
  const { asksAccountIdentifier: a } = await import("./sign-in-flow.js");
  for (const q of ["What email address is your Deskly account registered with?", "Which mobile number is linked to your account?", "What is the email on your Deskly account?", "What is your Greenbasket account's phone number?", "Which phone number do you use for your account on shop.example?", "What's your account email?", "What email is associated with the account?", "Which email address should I use for your Deskly account?"]) expect(a(q), q).toBe(true);
  for (const q of ["What new email should your account have?", "Which phone number should I change your account to?", "Which mobile number is registered with your bank account?", "What phone number is on the electricity account you want to pay?", "What email should the account statement be sent to?", "Which account should I pay from?", "What is your account number?", "Which email should the receipt go to?", "What email address should I use to create the account?", "Which of your accounts is this for?", "What phone number should the delivery partner call?", "What is the recipient's email for the account transfer?", "Which mobile number do you want to recharge?"]) expect(a(q), q).toBe(false);
});

it("a criterion about how the sign-in is done, not that it is", async () => {
  const { signInStepOnly: s } = await import("./sign-in-flow.js");
  const task = "Open https://shop.example/login and sign in to my account, then stop.";
  for (const c of ["The account email was entered on https://shop.example/login", "The 4-digit text-message code was entered and accepted", "The one-time code was entered", "The person's phone number was typed into the login field", "An OTP was requested and received", "The account password was submitted"]) expect(s(c, task), c).toBe(true);
  for (const c of ["The page shows the person signed in to their account", "The person is signed in after the OTP was accepted", "No other action was taken after signing in", "The promo code SAVE10 was entered and accepted", "The new phone number was entered and saved", "The delivery PIN code was entered", "The email address on the contact form was filled with ada@example.com", "The order total is reported", "The new password was accepted", "No password or verification code is entered, and registration is not submitted", "No password, code or account creation was typed or submitted", "The run stops before the one-time code is entered", "A verification code isn't requested", "If a security code is requested, the run reports it"]) expect(s(c, task), c).toBe(false);
  // What the task itself is about stays.
  expect(s("The password hunter2 was entered", "try the password hunter2 on shop.example and tell me the error")).toBe(false);
  expect(s("The verification code was entered", "sign in and enter the code 123456")).toBe(false);
});

describe("onePageOfEachKind", () => {
  const at = (from: string, links: string[], seen = new Set<string>()) => onePageOfEachKind(links.map((l) => new URL(l, from).href), from, seen).map((u) => new URL(u).pathname);

  it("many pages of one kind give one; the kinds under the page itself come first", () => {
    const cities = ["/north", "/south", "/east", "/west", "/hill", "/lake"];
    const seen = new Set<string>();
    expect(at("https://desks.example/", [...cities, "/plans"], seen)).toEqual(["/north"]);
    expect(at("https://desks.example/north", [...cities, "/brands/a", "/north/day-pass/north", "/north/rooms/north"], seen)).toEqual(["/north/day-pass/north", "/north/rooms/north", "/brands/a"]);
    // The same kinds again: nothing new to look at.
    expect(at("https://desks.example/north", ["/north/day-pass/north", "/brands/a"], seen)).toEqual([]);
  });

  it("few siblings are each a kind of their own", () => {
    expect(at("https://shop.example/", ["/women", "/men", "/kids"])).toEqual(["/women", "/men", "/kids"]);
  });

  it("other hosts, sign-in addresses, ways out, rules and files are left out", () => {
    expect(at("https://shop.example/", ["https://other.example/a", "/login", "/account/sign-in", "/logout", "/user/sign-out", "/terms", "/privacy-policy", "/blog/new", "/cart", "/list.pdf", "mailto:ada@example.com", "/", "#x", "/sale"])).toEqual(["/sale"]);
  });
});

it("a line only someone signed in sees", () => {
  for (const t of ["Hi Ada", "Hello, Ada Lovelace", "Welcome back, Ada!", "Log out", "Sign out", "Hi Zoë"]) expect(greetsSomeone(t), t).toBe(true);
  for (const t of ["Hello, sign in", "Hi there", "Hello guest", "Welcome back", "Welcome to Desks", "Log in", "Hi, we are a small team that builds desks for everyone", "Hire a desk", "History"]) expect(greetsSomeone(t), t).toBe(false);
});
