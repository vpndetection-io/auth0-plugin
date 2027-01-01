// VPNDetection's login check for Auth0: after a user logs in, the address the login comes from is looked
// up, and for each signal it raises the tenant lets the login through, requires MFA or denies it. The answer is
// added to the ID token, the access token or the user's app_metadata as the tenant chooses. A lookup that fails
// or takes longer than LOOKUP_TIMEOUT_MS lets the login through.

const VERSION = "1.2.1";
const USER_AGENT = `vpndetection-auth0/${VERSION}`;
const API_URL = "https://api.vpndetection.io";
const LOOKUP_TIMEOUT_MS = 3000;

// Each signal a tenant can act on: its setting, the answer's flags that raise it, and how a denial names it.
const SIGNALS = [
  { setting: "VPN", key: "vpn", flags: ["is_vpn"], label: "a VPN" },
  { setting: "TOR", key: "tor", flags: ["is_tor"], label: "Tor" },
  {
    setting: "PROXY",
    key: "proxy",
    flags: ["is_resproxy", "is_dcproxy", "is_ispproxy", "is_mobproxy", "is_pubproxy"],
    label: "a proxy",
  },
  { setting: "RELAY", key: "relay", flags: ["is_relay"], label: "a privacy relay" },
  { setting: "HOSTING", key: "hosting", flags: ["is_hosting"], label: "a hosting network" },
];

// Require MFA works only on a tenant with MFA turned on, so no signal asks for it until the tenant chooses.
const DEFAULTS = { VPN: "allow", TOR: "deny", PROXY: "allow", RELAY: "allow", HOSTING: "allow" };

// The sign-up check says refuse for the same thing, so either word denies here.
const WORDS = { deny: "deny", refuse: "deny", mfa: "mfa", allow: "allow" };

// Many addresses of iCloud Private Relay and company gateways are on hosting networks or seen in proxy pools as
// well, so neither counts against a relay: RELAY alone says what becomes of its people.
const NOT_FOR_RELAYS = ["PROXY", "HOSTING"];

// "none" is the field's default, since Auth0's install form wants a value in every field.
const neverChecked = (list) => {
  const items = (list || "").split(/[\s,]+/);
  return new Set(items.filter((item) => item !== "" && item !== "none"));
};

const log = (message) => console.log(`VPNDetection: ${message}`.slice(0, 250));

// A custom Action's settings are typed by hand, so a word this doesn't know is said and its default used.
const actionOf = (settings, setting) => {
  const word = (settings[setting] || "").trim().toLowerCase();
  if (word === "") {
    return DEFAULTS[setting];
  }
  if (!Object.hasOwn(WORDS, word)) {
    log(`${setting} takes allow, mfa or deny, so its default, ${DEFAULTS[setting]}, is used`);
    return DEFAULTS[setting];
  }
  return WORDS[word];
};

// The answer for one address, or null on any failure, which lets the login through.
const lookup = async (ip, apiKey) => {
  let response;
  try {
    response = await globalThis.fetch(`${API_URL}/${encodeURIComponent(ip)}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
  } catch (error) {
    log(`the lookup failed (${error.name}), so the login goes through`);
    return null;
  }
  let answer = null;
  try {
    answer = await response.json();
  } catch (error) {
    answer = null;
  }
  if (!response.ok) {
    const reason = answer && typeof answer.error === "string" ? `: ${answer.error}` : "";
    log(`the API answered ${response.status}${reason}, so the login goes through`);
    return null;
  }
  if (typeof answer !== "object" || answer === null || Array.isArray(answer)) {
    log("the API's answer was not an object, so the login goes through");
    return null;
  }
  return answer;
};

// Each signal as true or false, or left out where this key's answers don't say: a flag the key's plan doesn't
// answer is missing, never false. A private address raises nothing.
const signalsOf = (answer) => {
  const signals = {};
  SIGNALS.forEach((signal) => {
    const values = signal.flags.map((flag) => answer[flag]);
    if (answer.is_bogon === true) {
      signals[signal.key] = false;
    } else if (values.includes(true)) {
      signals[signal.key] = true;
    } else if (values.every((value) => value === false)) {
      signals[signal.key] = false;
    }
  });
  if (signals.vpn === true && answer.vpn && typeof answer.vpn.provider_name === "string") {
    signals.vpn_provider = answer.vpn.provider_name;
  }
  return signals;
};

const addClaim = (api, where, signals) => {
  if (where === "id_token" || where === "both") {
    api.idToken.setCustomClaim("https://vpndetection.io/signals", signals);
  }
  if (where === "access_token" || where === "both") {
    api.accessToken.setCustomClaim("https://vpndetection.io/signals", signals);
  }
};

// The signals the user's last checked login left on their profile, or null where none were saved.
const savedSignals = (user) => {
  const saved = user && user.app_metadata && user.app_metadata.vpndetection;
  if (typeof saved !== "object" || saved === null) {
    return null;
  }
  const { checked_at: checkedAt, ...signals } = saved;
  return signals;
};

exports.onExecutePostLogin = async (event, api) => {
  // A custom Action has secrets alone, so a setting may be either.
  const {
    VPNDETECTION_API_KEY,
    VPN,
    TOR,
    PROXY,
    RELAY,
    HOSTING,
    ADD_CLAIM,
    SAVE_TO_PROFILE,
    NEVER_CHECK,
    DEBUG_LOGGING,
  } = { ...event.secrets, ...event.configuration };
  const settings = { VPN, TOR, PROXY, RELAY, HOSTING };
  const debug = DEBUG_LOGGING === "on";

  const claim = ADD_CLAIM || "id_token";

  // A refresh token exchange has no one to ask for MFA, and was preceded by a login this check judged. The address
  // it comes from can be an app's own server, so its tokens carry what that login found, where the profile kept it.
  const protocol = (event.transaction && event.transaction.protocol) || "";
  if (protocol === "oauth2-refresh-token") {
    const saved = SAVE_TO_PROFILE === "on" ? savedSignals(event.user) : null;
    if (saved !== null) {
      addClaim(api, claim, saved);
    }
    return;
  }
  const ip = (event.request && event.request.ip) || "";
  if (ip === "" || neverChecked(NEVER_CHECK).has(ip)) {
    return;
  }
  const apiKey = (VPNDETECTION_API_KEY || "").trim();
  if (apiKey === "") {
    log("no API key is set, so logins go through unchecked");
    return;
  }

  const answer = await lookup(ip, apiKey);
  if (answer === null) {
    return;
  }
  const signals = signalsOf(answer);
  addClaim(api, claim, signals);
  if (SAVE_TO_PROFILE === "on") {
    api.user.setAppMetadata("vpndetection", { ...signals, checked_at: new Date().toISOString() });
  }

  const counts = (signal) => signals.relay !== true || !NOT_FOR_RELAYS.includes(signal.setting);
  const raised = SIGNALS.filter((signal) => signals[signal.key] === true && counts(signal));
  const actions = Object.fromEntries(
    SIGNALS.map((signal) => [signal.setting, actionOf(settings, signal.setting)])
  );
  const denied = raised.find((signal) => actions[signal.setting] === "deny");
  if (denied) {
    if (debug) {
      log(`the login is denied: it comes through ${denied.label}`);
    }
    api.access.deny(`Logins through ${denied.label} aren't allowed here. Try again without it.`);
    return;
  }
  const challenged = raised.find((signal) => actions[signal.setting] === "mfa");
  const methods = (event.authentication && event.authentication.methods) || [];
  if (challenged && !methods.some((method) => method.name === "mfa")) {
    if (debug) {
      log(`MFA is required: the login comes through ${challenged.label}`);
    }
    api.multifactor.enable("any", { allowRememberBrowser: false });
    return;
  }
  if (debug) {
    const unknown = SIGNALS.filter((signal) => !(signal.key in signals));
    const names = unknown.map((signal) => signal.setting).join(", ");
    log(`the login goes through${names === "" ? "" : `; this key doesn't answer ${names}`}`);
  }
};
