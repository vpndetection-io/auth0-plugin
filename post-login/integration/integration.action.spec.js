const { makeEventMock } = require("../__mocks__/event-post-login");
const { apiMock } = require("../__mocks__/api-post-login");

const { onExecutePostLogin } = require("./integration.action");

const CLAIM = "https://vpndetection.io/signals";

const CLEAN = {
  is_bogon: false,
  is_vpn: false,
  is_tor: false,
  is_relay: false,
  is_hosting: false,
  is_resproxy: false,
  is_dcproxy: false,
  is_ispproxy: false,
  is_mobproxy: false,
  is_pubproxy: false,
};

const NOTHING = { vpn: false, tor: false, proxy: false, relay: false, hosting: false };

const answering = (fields) => ({
  ok: true,
  status: 200,
  json: async () => ({ ...CLEAN, ...fields }),
});

describe("VPNDetection login check", () => {
  let consoleLogMock;
  let eventMock;
  const realFetch = global.fetch;

  beforeEach(() => {
    consoleLogMock = jest.spyOn(console, "log").mockImplementation();
    eventMock = makeEventMock();
    eventMock.request.ip = "203.0.113.7";
    eventMock.transaction.protocol = "oidc-basic-profile";
    eventMock.authentication = { methods: [{ name: "pwd", timestamp: new Date().toISOString() }] };
    eventMock.secrets.VPNDETECTION_API_KEY = "test-key";
    global.fetch = jest.fn().mockResolvedValue(answering({}));
  });

  afterEach(() => {
    consoleLogMock.mockRestore();
    global.fetch = realFetch;
    jest.clearAllMocks();
  });

  describe("success", () => {
    it("looks up the login's address with the key, naming the Action first in the User-Agent", async () => {
      await onExecutePostLogin(eventMock, apiMock);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      const [url, init] = global.fetch.mock.calls[0];
      expect(url).toBe("https://api.vpndetection.io/203.0.113.7");
      expect(init.headers.Authorization).toBe("Bearer test-key");
      expect(init.headers["User-Agent"]).toBe("vpndetection-auth0/1.2.1");
      expect(init.signal).toBeDefined();
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(apiMock.multifactor.enable).not.toHaveBeenCalled();
    });

    it("adds the signals to the ID token by default", async () => {
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.idToken.setCustomClaim).toHaveBeenCalledWith(CLAIM, NOTHING);
      expect(apiMock.accessToken.setCustomClaim).not.toHaveBeenCalled();
      expect(apiMock.user.setAppMetadata).not.toHaveBeenCalled();
    });

    it("names the VPN provider when the answer does", async () => {
      eventMock.configuration.VPN = "allow";
      global.fetch.mockResolvedValue(
        answering({ is_vpn: true, vpn: { provider_name: "Mullvad" } })
      );
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.idToken.setCustomClaim).toHaveBeenCalledWith(CLAIM, {
        ...NOTHING,
        vpn: true,
        vpn_provider: "Mullvad",
      });
    });

    it("adds the signals where the tenant chooses", async () => {
      eventMock.configuration.ADD_CLAIM = "both";
      eventMock.configuration.SAVE_TO_PROFILE = "on";
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.idToken.setCustomClaim).toHaveBeenCalledWith(CLAIM, NOTHING);
      expect(apiMock.accessToken.setCustomClaim).toHaveBeenCalledWith(CLAIM, NOTHING);
      const [key, saved] = apiMock.user.setAppMetadata.mock.calls[0];
      expect(key).toBe("vpndetection");
      expect(saved).toMatchObject(NOTHING);
      expect(Date.parse(saved.checked_at)).not.toBeNaN();
      jest.clearAllMocks();
      eventMock.configuration.ADD_CLAIM = "none";
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.idToken.setCustomClaim).not.toHaveBeenCalled();
      expect(apiMock.accessToken.setCustomClaim).not.toHaveBeenCalled();
    });

    it("leaves out a signal the key doesn't answer", async () => {
      const { is_hosting: omitted, ...withoutHosting } = CLEAN;
      global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => withoutHosting });
      await onExecutePostLogin(eventMock, apiMock);
      const { hosting, ...answered } = NOTHING;
      expect(apiMock.idToken.setCustomClaim).toHaveBeenCalledWith(CLAIM, answered);
    });

    it("lets a VPN or a proxy through by default, and requires MFA where the tenant chooses", async () => {
      global.fetch.mockResolvedValue(answering({ is_vpn: true, is_resproxy: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.multifactor.enable).not.toHaveBeenCalled();
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      eventMock.configuration.VPN = "mfa";
      eventMock.configuration.PROXY = "mfa";
      global.fetch.mockResolvedValue(answering({ is_vpn: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.multifactor.enable).toHaveBeenLastCalledWith("any", {
        allowRememberBrowser: false,
      });
      global.fetch.mockResolvedValue(answering({ is_resproxy: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.multifactor.enable).toHaveBeenCalledTimes(2);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });

    it("asks for MFA once per session", async () => {
      eventMock.configuration.VPN = "mfa";
      eventMock.authentication.methods.push({ name: "mfa", timestamp: new Date().toISOString() });
      global.fetch.mockResolvedValue(answering({ is_vpn: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.multifactor.enable).not.toHaveBeenCalled();
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });

    it("denies Tor by default, and a denial outranks MFA", async () => {
      eventMock.configuration.VPN = "mfa";
      global.fetch.mockResolvedValue(answering({ is_tor: true, is_vpn: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenCalledWith(
        "Logins through Tor aren't allowed here. Try again without it."
      );
      expect(apiMock.multifactor.enable).not.toHaveBeenCalled();
    });

    it("judges a relay as a relay alone, never as a proxy or hosting, and still says what it is", async () => {
      global.fetch.mockResolvedValue(
        answering({ is_relay: true, is_hosting: true, is_resproxy: true })
      );
      eventMock.configuration.PROXY = "mfa";
      eventMock.configuration.HOSTING = "deny";
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(apiMock.multifactor.enable).not.toHaveBeenCalled();
      expect(apiMock.idToken.setCustomClaim).toHaveBeenLastCalledWith(CLAIM, {
        ...NOTHING,
        relay: true,
        hosting: true,
        proxy: true,
      });
      eventMock.configuration.RELAY = "mfa";
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.multifactor.enable).toHaveBeenCalledTimes(1);
    });

    it("reads refuse as deny, in any letter case", async () => {
      global.fetch.mockResolvedValue(answering({ is_vpn: true }));
      eventMock.secrets.VPN = " Refuse ";
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenCalledTimes(1);
    });

    it("uses a setting's default for a word it doesn't know, and says so", async () => {
      global.fetch.mockResolvedValue(answering({ is_tor: true }));
      eventMock.secrets.TOR = "block";
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenCalledTimes(1);
      expect(consoleLogMock.mock.calls[0][0]).toContain(
        "TOR takes allow, mfa or deny, so its default, deny, is used"
      );
    });

    it("reads its settings from secrets in a custom Action, which has no configuration", async () => {
      delete eventMock.configuration;
      eventMock.secrets.TOR = "allow";
      global.fetch.mockResolvedValue(answering({ is_tor: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(apiMock.idToken.setCustomClaim).toHaveBeenCalled();
    });

    it("does what the tenant chose for each signal", async () => {
      eventMock.configuration.HOSTING = "deny";
      eventMock.configuration.TOR = "allow";
      global.fetch.mockResolvedValue(answering({ is_tor: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      global.fetch.mockResolvedValue(answering({ is_hosting: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenCalledWith(
        "Logins through a hosting network aren't allowed here. Try again without it."
      );
    });

    it("never acts on a private or reserved address", async () => {
      global.fetch.mockResolvedValue(answering({ is_bogon: true, is_tor: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(apiMock.idToken.setCustomClaim).toHaveBeenCalledWith(CLAIM, NOTHING);
    });

    it("never logs the address, even when debugging", async () => {
      eventMock.configuration.DEBUG_LOGGING = "on";
      global.fetch.mockResolvedValue(answering({ is_tor: true }));
      await onExecutePostLogin(eventMock, apiMock);
      expect(consoleLogMock).toHaveBeenCalled();
      consoleLogMock.mock.calls.forEach(([line]) => {
        expect(line).not.toContain("203.0.113.7");
        expect(line.length).toBeLessThan(256);
      });
    });
  });

  describe("silent failure: the login goes through", () => {
    it("on an HTTP error, logging the API's reason", async () => {
      global.fetch.mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ error: "invalid API key" }),
      });
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(apiMock.multifactor.enable).not.toHaveBeenCalled();
      expect(apiMock.idToken.setCustomClaim).not.toHaveBeenCalled();
      expect(consoleLogMock.mock.calls[0][0]).toContain("401: invalid API key");
    });

    it("on a timeout or a failed connection", async () => {
      const timeout = new Error("The operation was aborted due to timeout");
      timeout.name = "TimeoutError";
      global.fetch.mockRejectedValue(timeout);
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(consoleLogMock.mock.calls[0][0]).toContain("TimeoutError");
    });

    it("on an answer that isn't an object", async () => {
      global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => "is_tor" });
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });
  });

  describe("bypass", () => {
    it("skips the lookup without a key, saying so", async () => {
      delete eventMock.secrets.VPNDETECTION_API_KEY;
      await onExecutePostLogin(eventMock, apiMock);
      expect(global.fetch).not.toHaveBeenCalled();
      expect(consoleLogMock.mock.calls[0][0]).toContain("no API key");
    });

    it("skips a refresh token exchange, which has no one to ask for MFA", async () => {
      eventMock.transaction.protocol = "oauth2-refresh-token";
      await onExecutePostLogin(eventMock, apiMock);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("gives a refreshed token the signals the login saved, and denies no one", async () => {
      eventMock.transaction.protocol = "oauth2-refresh-token";
      eventMock.configuration.ADD_CLAIM = "access_token";
      eventMock.user.app_metadata = {
        vpndetection: { ...NOTHING, tor: true, checked_at: "2026-12-24T00:00:00.000Z" },
      };
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.accessToken.setCustomClaim).not.toHaveBeenCalled();
      eventMock.configuration.SAVE_TO_PROFILE = "on";
      await onExecutePostLogin(eventMock, apiMock);
      expect(apiMock.accessToken.setCustomClaim).toHaveBeenCalledWith(CLAIM, {
        ...NOTHING,
        tor: true,
      });
      expect(apiMock.idToken.setCustomClaim).not.toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });

    it("checks every address while the list is its default, none", async () => {
      eventMock.configuration.NEVER_CHECK = "none";
      await onExecutePostLogin(eventMock, apiMock);
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it("never checks an address the tenant lists, such as its own servers'", async () => {
      eventMock.configuration.NEVER_CHECK = "203.0.113.7 198.51.100.1";
      await onExecutePostLogin(eventMock, apiMock);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("logs nothing on a login it lets through", async () => {
      await onExecutePostLogin(eventMock, apiMock);
      expect(consoleLogMock).not.toHaveBeenCalled();
    });
  });
});
