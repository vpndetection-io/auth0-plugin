const { makeEventMock } = require("../__mocks__/event-pre-user-registration");
const { apiMock } = require("../__mocks__/api-pre-user-registration");

const { onExecutePreUserRegistration } = require("./integration.action");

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
  is_carrier: false,
};

const answering = (fields) => ({
  ok: true,
  status: 200,
  json: async () => ({ ...CLEAN, ...fields }),
});

describe("VPNDetection sign-up check", () => {
  let consoleLogMock;
  let eventMock;
  const realFetch = global.fetch;

  beforeEach(() => {
    consoleLogMock = jest.spyOn(console, "log").mockImplementation();
    eventMock = makeEventMock();
    eventMock.request.ip = "203.0.113.7";
    eventMock.secrets.VPNDETECTION_API_KEY = "test-key";
    global.fetch = jest.fn().mockResolvedValue(answering({}));
  });

  afterEach(() => {
    consoleLogMock.mockRestore();
    global.fetch = realFetch;
    jest.clearAllMocks();
  });

  describe("success", () => {
    it("looks up the sign-up's address with the key, naming the Action first in the User-Agent", async () => {
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      const [url, init] = global.fetch.mock.calls[0];
      expect(url).toBe("https://api.vpndetection.io/203.0.113.7");
      expect(init.headers.Authorization).toBe("Bearer test-key");
      expect(init.headers["User-Agent"]).toBe("vpndetection-auth0/1.2.1");
      expect(init.signal).toBeDefined();
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });

    it("refuses a VPN, Tor and any kind of proxy by default, with a message the visitor sees", async () => {
      global.fetch.mockResolvedValue(answering({ is_vpn: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenLastCalledWith(
        "vpndetection_vpn",
        "Sign-ups through a VPN aren't accepted here. Try again without it."
      );
      global.fetch.mockResolvedValue(answering({ is_tor: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenLastCalledWith(
        "vpndetection_tor",
        "Sign-ups through Tor aren't accepted here. Try again without it."
      );
      global.fetch.mockResolvedValue(answering({ is_ispproxy: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenLastCalledWith(
        "vpndetection_proxy",
        "Sign-ups through a proxy aren't accepted here. Try again without it."
      );
    });

    it("lets a relay and a hosting network through unless the tenant refuses them", async () => {
      global.fetch.mockResolvedValue(answering({ is_relay: true, is_hosting: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      global.fetch.mockResolvedValue(answering({ is_hosting: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      eventMock.configuration.HOSTING = "refuse";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenCalledWith(
        "vpndetection_hosting",
        "Sign-ups through a hosting network aren't accepted here. Try again without it."
      );
    });

    it("refuses a relay as a relay alone, never as a proxy or hosting", async () => {
      const relay = { is_relay: true, is_hosting: true, is_resproxy: true };
      global.fetch.mockResolvedValue(answering(relay));
      await onExecutePreUserRegistration(eventMock, apiMock);
      eventMock.configuration.HOSTING = "refuse";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      eventMock.configuration.RELAY = "refuse";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny.mock.calls.map(([code]) => code)).toEqual(["vpndetection_relay"]);
    });

    it("lets a proxy on a phone network through unless PHONE_PROXY refuses it", async () => {
      global.fetch.mockResolvedValue(answering({ is_carrier: true, is_mobproxy: true }));
      eventMock.configuration.DEBUG_LOGGING = "on";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(consoleLogMock.mock.calls[0][0]).toContain(
        "goes through, through a proxy on a phone network, which is allowed"
      );
      eventMock.configuration.PHONE_PROXY = "refuse";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenCalledWith(
        "vpndetection_phone_proxy",
        "Sign-ups through a proxy on a phone network aren't accepted here. Try again without it."
      );
    });

    it("treats a public proxy on a phone network as a proxy on a phone network", async () => {
      global.fetch.mockResolvedValue(answering({ is_carrier: true, is_pubproxy: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      eventMock.configuration.PHONE_PROXY = "refuse";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny.mock.calls.map(([code]) => code)).toEqual([
        "vpndetection_phone_proxy",
      ]);
    });

    it("refuses a VPN or a proxy server on a phone network, and any proxy elsewhere", async () => {
      global.fetch.mockResolvedValue(answering({ is_carrier: true, is_vpn: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      global.fetch.mockResolvedValue(answering({ is_mobproxy: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      global.fetch.mockResolvedValue(answering({ is_carrier: true, is_dcproxy: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny.mock.calls.map(([code]) => code)).toEqual([
        "vpndetection_vpn",
        "vpndetection_proxy",
        "vpndetection_proxy",
      ]);
    });

    it("reads deny as refuse, in any letter case", async () => {
      global.fetch.mockResolvedValue(answering({ is_relay: true }));
      eventMock.secrets.RELAY = " Deny ";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenCalledTimes(1);
    });

    it("uses a setting's default for a word it doesn't know, and says so", async () => {
      global.fetch.mockResolvedValue(answering({ is_tor: true }));
      eventMock.secrets.TOR = "block";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).toHaveBeenCalledTimes(1);
      expect(consoleLogMock.mock.calls[0][0]).toContain(
        "TOR takes refuse or allow, so its default, refuse, is used"
      );
    });

    it("reads its settings from secrets in a custom Action, which has no configuration", async () => {
      delete eventMock.configuration;
      eventMock.secrets.VPN = "allow";
      global.fetch.mockResolvedValue(answering({ is_vpn: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });

    it("lets a signal the tenant allows through", async () => {
      eventMock.configuration.VPN = "allow";
      global.fetch.mockResolvedValue(answering({ is_vpn: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });

    it("never refuses a private or reserved address", async () => {
      global.fetch.mockResolvedValue(answering({ is_bogon: true, is_vpn: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });

    it("refuses nothing on a signal the key doesn't answer, and says so only when debugging", async () => {
      eventMock.configuration.HOSTING = "refuse";
      const { is_hosting: omitted, ...withoutHosting } = CLEAN;
      global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => withoutHosting });
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(consoleLogMock).not.toHaveBeenCalled();
      eventMock.configuration.DEBUG_LOGGING = "on";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(consoleLogMock.mock.calls[0][0]).toContain("HOSTING");
    });

    it("never logs the address, even when debugging", async () => {
      eventMock.configuration.DEBUG_LOGGING = "on";
      global.fetch.mockResolvedValue(answering({ is_vpn: true }));
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(consoleLogMock).toHaveBeenCalled();
      consoleLogMock.mock.calls.forEach(([line]) => {
        expect(line).not.toContain("203.0.113.7");
        expect(line.length).toBeLessThan(256);
      });
    });
  });

  describe("silent failure: the sign-up goes through", () => {
    it("on an HTTP error, logging the API's reason", async () => {
      global.fetch.mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ error: "invalid API key" }),
      });
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(consoleLogMock.mock.calls[0][0]).toContain("401: invalid API key");
    });

    it("on a server error with no JSON body", async () => {
      global.fetch.mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => JSON.parse("<html>"),
      });
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(consoleLogMock.mock.calls[0][0]).toContain("502");
    });

    it("on a timeout or a failed connection", async () => {
      const timeout = new Error("The operation was aborted due to timeout");
      timeout.name = "TimeoutError";
      global.fetch.mockRejectedValue(timeout);
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
      expect(consoleLogMock.mock.calls[0][0]).toContain("TimeoutError");
    });

    it("on an answer that isn't an object", async () => {
      global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ["is_vpn"] });
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(apiMock.access.deny).not.toHaveBeenCalled();
    });
  });

  describe("bypass", () => {
    it("skips the lookup without a key, saying so", async () => {
      delete eventMock.secrets.VPNDETECTION_API_KEY;
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(global.fetch).not.toHaveBeenCalled();
      expect(consoleLogMock.mock.calls[0][0]).toContain("no API key");
    });

    it("checks every address while the list is its default, none", async () => {
      eventMock.configuration.NEVER_CHECK = "none";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it("never checks an address the tenant lists, such as its own servers'", async () => {
      eventMock.configuration.NEVER_CHECK = "198.51.100.1, 203.0.113.7";
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("looks nothing up when the tenant refuses nothing", async () => {
      ["VPN", "TOR", "PROXY", "PHONE_PROXY", "RELAY", "HOSTING"].forEach((setting) => {
        eventMock.configuration[setting] = "allow";
      });
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("logs nothing on a sign-up it lets through", async () => {
      await onExecutePreUserRegistration(eventMock, apiMock);
      expect(consoleLogMock).not.toHaveBeenCalled();
    });
  });
});
