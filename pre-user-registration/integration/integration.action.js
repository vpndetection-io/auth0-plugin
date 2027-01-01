// VPNDetection's sign-up check for Auth0: before Auth0 creates a user, the address the sign-up comes from
// is looked up, and the sign-up is refused when it comes through something the tenant refuses. A lookup that
// fails or takes longer than LOOKUP_TIMEOUT_MS lets the sign-up through.

const VERSION = "1.2.1";
const USER_AGENT = `vpndetection-auth0/${VERSION}`;
const API_URL = "https://api.vpndetection.io";
const LOOKUP_TIMEOUT_MS = 3000;

// What a phone network's address is marked as by a proxy app on one phone behind it, or by one public proxy. A
// datacenter or ISP proxy is a server on whatever network.
const PHONE_FLAGS = ["is_resproxy", "is_mobproxy", "is_pubproxy"];

// Each signal a tenant can refuse: its setting, the answer's flags that raise it, and how a refusal names it.
const SIGNALS = [
  { setting: "VPN", flags: ["is_vpn"], label: "a VPN" },
  { setting: "TOR", flags: ["is_tor"], label: "Tor" },
  {
    setting: "PROXY",
    flags: ["is_dcproxy", "is_ispproxy", ...PHONE_FLAGS],
    label: "a proxy",
  },
  {
    setting: "PHONE_PROXY",
    flags: [...PHONE_FLAGS, "is_carrier"],
    label: "a proxy on a phone network",
  },
  { setting: "RELAY", flags: ["is_relay"], label: "a privacy relay" },
  { setting: "HOSTING", flags: ["is_hosting"], label: "a hosting network" },
];

// A relay (iCloud Private Relay, a browser's own) is a privacy feature rather than a way round a ban, and
// offices and cloud desktops sign up from hosting networks, so both go through unless a tenant refuses them.
const DEFAULTS = {
  VPN: "refuse",
  TOR: "refuse",
  PROXY: "refuse",
  PHONE_PROXY: "allow",
  RELAY: "allow",
  HOSTING: "allow",
};

// The login check says deny for the same thing, so either word refuses here.
const WORDS = { refuse: "refuse", deny: "refuse", allow: "allow" };

// Many addresses of iCloud Private Relay and company gateways are on hosting networks or seen in proxy pools as
// well, so neither counts against a relay: RELAY alone says what becomes of its people.
const NOT_FOR_RELAYS = ["PROXY", "PHONE_PROXY", "HOSTING"];

const spared = (answer, setting) => answer.is_relay === true && NOT_FOR_RELAYS.includes(setting);

// A phone network puts thousands of people behind one address, and one of them can mark it for all, so there PROXY
// leaves PHONE_FLAGS to PHONE_PROXY.
const raises = (answer, signal) => {
  if (spared(answer, signal.setting)) {
    return false;
  }
  const phone = answer.is_carrier === true;
  if (signal.setting === "PHONE_PROXY") {
    return phone && PHONE_FLAGS.some((flag) => answer[flag] === true);
  }
  return signal.flags.some(
    (flag) => answer[flag] === true && !(phone && PHONE_FLAGS.includes(flag))
  );
};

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
    log(`${setting} takes refuse or allow, so its default, ${DEFAULTS[setting]}, is used`);
    return DEFAULTS[setting];
  }
  return WORDS[word];
};

// The answer for one address, or null on any failure, which lets the sign-up through.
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
    log(`the lookup failed (${error.name}), so the sign-up goes through`);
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
    log(`the API answered ${response.status}${reason}, so the sign-up goes through`);
    return null;
  }
  if (typeof answer !== "object" || answer === null || Array.isArray(answer)) {
    log("the API's answer was not an object, so the sign-up goes through");
    return null;
  }
  return answer;
};

// The first refused signal the answer raises, and the refused signals it can't answer for this key: a flag the
// key's plan doesn't answer is missing, never false, and refuses nothing. A private address is never refused.
const judge = (answer, refused) => {
  if (answer.is_bogon === true) {
    return { matched: null, unknown: [] };
  }
  const matched = refused.find((signal) => raises(answer, signal)) || null;
  const unknown = refused
    .filter((signal) => !spared(answer, signal.setting))
    .filter((signal) => signal.flags.some((flag) => answer[flag] === undefined))
    .map((signal) => signal.setting);
  return { matched, unknown };
};

exports.onExecutePreUserRegistration = async (event, api) => {
  // A custom Action has secrets alone, so a setting may be either.
  const {
    VPNDETECTION_API_KEY,
    VPN,
    TOR,
    PROXY,
    PHONE_PROXY,
    RELAY,
    HOSTING,
    NEVER_CHECK,
    DEBUG_LOGGING,
  } = {
    ...event.secrets,
    ...event.configuration,
  };
  const settings = { VPN, TOR, PROXY, PHONE_PROXY, RELAY, HOSTING };
  const debug = DEBUG_LOGGING === "on";

  const ip = (event.request && event.request.ip) || "";
  if (ip === "" || neverChecked(NEVER_CHECK).has(ip)) {
    return;
  }
  const apiKey = (VPNDETECTION_API_KEY || "").trim();
  if (apiKey === "") {
    log("no API key is set, so sign-ups go through unchecked");
    return;
  }
  const refused = SIGNALS.filter((signal) => actionOf(settings, signal.setting) === "refuse");
  if (refused.length === 0) {
    return;
  }

  const answer = await lookup(ip, apiKey);
  if (answer === null) {
    return;
  }
  const { matched, unknown } = judge(answer, refused);
  if (debug && unknown.length > 0) {
    const names = unknown.join(", ");
    log(`this key's answers don't say whether an address is ${names}, so those refuse nothing`);
  }
  if (matched === null) {
    if (debug) {
      const allowed = SIGNALS.filter(
        (signal) => !refused.includes(signal) && raises(answer, signal)
      );
      const through = allowed.map((signal) => signal.label).join(" and ");
      log(`the sign-up goes through${through && `, through ${through}, which is allowed`}`);
    }
    return;
  }
  if (debug) {
    log(`the sign-up is refused: it comes through ${matched.label}`);
  }
  api.access.deny(
    `vpndetection_${matched.setting.toLowerCase()}`,
    `Sign-ups through ${matched.label} aren't accepted here. Try again without it.`
  );
};
