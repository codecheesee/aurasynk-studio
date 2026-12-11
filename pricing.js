(() => {
  "use strict";

  const DEFAULT_EDGE_BASE = "https://aura-edge-ingest-prod.n-gorai098.workers.dev";

  const EU_COUNTRIES = new Set([
    "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR",
    "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
  ]);

  const PPP_COUNTRIES = new Set([
    "AR", "BD", "BR", "CL", "CO", "EG", "ID", "KE", "LK", "MX",
    "MY", "NG", "NP", "PE", "PH", "PK", "PL", "RO", "TH", "TR",
    "UA", "VN", "ZA",
  ]);

  const TIMEZONE_TO_COUNTRY = {
    "Asia/Kolkata": "IN",
    "Asia/Calcutta": "IN",
    "Europe/London": "GB",
    "Europe/Berlin": "DE",
    "Europe/Paris": "FR",
    "Europe/Madrid": "ES",
    "Europe/Rome": "IT",
    "Europe/Amsterdam": "NL",
    "Europe/Vienna": "AT",
    "Europe/Brussels": "BE",
    "Europe/Dublin": "IE",
    "Europe/Lisbon": "PT",
    "Europe/Athens": "GR",
    "Europe/Helsinki": "FI",
    "Europe/Luxembourg": "LU",
    "Europe/Riga": "LV",
    "Europe/Vilnius": "LT",
    "Europe/Tallinn": "EE",
    "Europe/Bratislava": "SK",
    "Europe/Ljubljana": "SI",
    "Europe/Zagreb": "HR",
    "Europe/Nicosia": "CY",
    "Europe/Malta": "MT",
    "Atlantic/Canary": "ES",
    "Australia/Sydney": "AU",
    "Australia/Melbourne": "AU",
    "Asia/Tokyo": "JP",
    "Asia/Singapore": "SG",
    "America/Toronto": "CA",
    "America/Vancouver": "CA",
    "America/Sao_Paulo": "BR",
    "America/Mexico_City": "MX",
    "America/Argentina/Buenos_Aires": "AR",
    "America/Bogota": "CO",
    "America/Lima": "PE",
    "America/Santiago": "CL",
    "Asia/Dhaka": "BD",
    "Asia/Karachi": "PK",
    "Asia/Jakarta": "ID",
    "Asia/Manila": "PH",
    "Asia/Bangkok": "TH",
    "Asia/Ho_Chi_Minh": "VN",
    "Asia/Kuala_Lumpur": "MY",
    "Asia/Colombo": "LK",
    "Asia/Kathmandu": "NP",
    "Africa/Lagos": "NG",
    "Africa/Cairo": "EG",
    "Africa/Nairobi": "KE",
    "Africa/Johannesburg": "ZA",
    "Europe/Warsaw": "PL",
    "Europe/Bucharest": "RO",
    "Europe/Istanbul": "TR",
    "Europe/Kyiv": "UA",
  };

  const PRICING_TABLES = {
    IN: {
      region_tier: "IN",
      label: "India",
      currency: "INR",
      symbol: "₹",
      is_ppp: false,
      provider: "razorpay",
      selectCode: "IN",
      taxNote: "incl. GST",
      offers: {
        pro: { id: "pro", name: "AuraSynk Pro", max_devices: 3, amount_minor: 29900, amount: 299, display: "₹299", currency: "INR", tax_inclusive: true, tax_label: "incl. GST" },
      },
    },
    GB: {
      region_tier: "GB",
      label: "United Kingdom",
      currency: "GBP",
      symbol: "£",
      is_ppp: false,
      provider: "dodo",
      selectCode: "GB",
      taxNote: "incl. VAT",
      offers: {
        pro: { id: "pro", name: "AuraSynk Pro", max_devices: 3, amount_minor: 549, amount: 5.49, display: "£5.49", currency: "GBP", tax_inclusive: true, tax_label: "incl. VAT" },
      },
    },
    EU: {
      region_tier: "EU",
      label: "Europe / Eurozone",
      currency: "EUR",
      symbol: "€",
      is_ppp: false,
      provider: "dodo",
      selectCode: "DE",
      taxNote: "incl. VAT",
      offers: {
        pro: { id: "pro", name: "AuraSynk Pro", max_devices: 3, amount_minor: 599, amount: 5.99, display: "€5.99", currency: "EUR", tax_inclusive: true, tax_label: "incl. VAT" },
      },
    },
    PPP: {
      region_tier: "PPP",
      label: "Emerging / PPP Markets",
      currency: "USD",
      symbol: "$",
      is_ppp: true,
      provider: "dodo",
      selectCode: "BR",
      taxNote: "incl. tax",
      offers: {
        pro: { id: "pro", name: "AuraSynk Pro", max_devices: 3, amount_minor: 349, amount: 3.49, display: "$3.49", currency: "USD", tax_inclusive: true, tax_label: "incl. tax" },
      },
    },
    GLOBAL: {
      region_tier: "GLOBAL",
      label: "United States / Global",
      currency: "USD",
      symbol: "$",
      is_ppp: false,
      provider: "dodo",
      selectCode: "US",
      taxNote: "tax-excl. in US/CA · tax-incl. in AU/JP/SG",
      offers: {
        pro: { id: "pro", name: "AuraSynk Pro", max_devices: 3, amount_minor: 699, amount: 6.99, display: "$6.99", currency: "USD", tax_inclusive: false, tax_label: "tax-excl. in US/CA · tax-incl. in AU/JP/SG" },
      },
    },
  };

  const CURRENCY_SYMBOLS = {
    INR: "₹",
    USD: "$",
    GBP: "£",
    EUR: "€",
  };

  const PROVIDER_LABELS = {
    razorpay: "Razorpay (UPI, Cards & NetBanking)",
    dodo: "Dodo Payments (Global Card & Local Checkout)",
    paddle: "Paddle Billing (Global Card & PayPal)",
  };

  function normalizeBaseUrl(candidate) {
    if (!candidate || typeof candidate !== "string") return "";
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.username || parsed.password || !parsed.hostname) return "";
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
      return parsed.toString().replace(/\/+$/, "");
    } catch {
      return "";
    }
  }

  function isSafeNavigationUrl(candidate, allowHttpLoopback) {
    if (!candidate || typeof candidate !== "string") return false;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.username || parsed.password || !parsed.hostname) return false;
      if (parsed.protocol === "https:") return true;
      if (allowHttpLoopback && parsed.protocol === "http:") {
        return ["127.0.0.1", "localhost", "::1", "[::1]"].includes(parsed.hostname);
      }
      return false;
    } catch {
      return false;
    }
  }

  function resolveEdgeConfig() {
    const params = new URLSearchParams(window.location.search);
    const globalBase = normalizeBaseUrl(window.AURASYNK_EDGE_BASE);
    const paramBase = normalizeBaseUrl(params.get("edge_base"));
    const bodyBase = normalizeBaseUrl(document.body?.dataset?.edgeBase);
    const edgeBase = globalBase || paramBase || bodyBase || DEFAULT_EDGE_BASE;
    const hasExplicitEdgeOverride = Boolean(globalBase || paramBase);
    const isLoopback = ["127.0.0.1", "localhost", "::1", "[::1]"].includes(window.location.hostname);
    return { edgeBase, hasExplicitEdgeOverride, isLoopback, params };
  }

  function sanitizeCountry(value) {
    const code = String(value || "").trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1") return code;
    return "";
  }

  function sanitizeCurrency(value) {
    const code = String(value || "").trim().toUpperCase();
    if (["INR", "USD", "EUR", "GBP"].includes(code)) return code;
    return "";
  }

  function detectOfflineCountry() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && TIMEZONE_TO_COUNTRY[tz]) {
        return TIMEZONE_TO_COUNTRY[tz];
      }
    } catch {
      // Ignore Intl errors in restricted environments.
    }

    const langs = [navigator.language, ...(Array.isArray(navigator.languages) ? navigator.languages : [])];
    for (const lang of langs) {
      if (typeof lang !== "string") continue;
      const parts = lang.split(/[-_]/);
      if (parts.length >= 2) {
        const region = sanitizeCountry(parts[parts.length - 1]);
        if (region) return region;
      }
    }
    return "US";
  }

  const TRACE_CACHE_KEY = "aurasynk_cf_trace_country";
  const REGION_PREF_KEY = "aurasynk_region_pref";

  function isCloudflarePagesHost(hostname) {
    const host = String(hostname || "").trim().toLowerCase();
    return host === "aurasynk.pages.dev" || host.endsWith(".pages.dev");
  }

  function parseTraceCountry(traceText) {
    if (typeof traceText !== "string") return "";
    const match = traceText.match(/(?:^|\r?\n)loc=([A-Za-z]{2})(?:\r?\n|$)/);
    return match ? sanitizeCountry(match[1]) : "";
  }

  function buildOfflinePricing(countryInput, currencyInput, edgeBase) {
    const country = sanitizeCountry(countryInput) || detectOfflineCountry();
    const currency = sanitizeCurrency(currencyInput);
    const resolvedEdgeBase = edgeBase || DEFAULT_EDGE_BASE;

    let key = "GLOBAL";
    if (currency === "INR" || (!currency && country === "IN")) {
      key = "IN";
    } else if (currency === "GBP" || (!currency && country === "GB")) {
      key = "GB";
    } else if (currency === "EUR" || (!currency && EU_COUNTRIES.has(country))) {
      key = "EU";
    } else if (currency === "USD") {
      key = PPP_COUNTRIES.has(country) ? "PPP" : "GLOBAL";
    } else if (PPP_COUNTRIES.has(country)) {
      key = "PPP";
    }

    const table = PRICING_TABLES[key];
    return {
      status: "ok",
      country,
      detected_country: country,
      region_tier: table.region_tier,
      currency: table.currency,
      symbol: table.symbol,
      is_ppp: table.is_ppp,
      provider: table.provider,
      offers: table.offers,
      claim_url: `${resolvedEdgeBase}/claim`,
      source: "offline",
    };
  }

  function selectCodeForPricing(data) {
    const tier = String(data?.region_tier || "").toUpperCase();
    if (tier === "IN" || data?.currency === "INR") return "IN";
    if (tier === "GB" || data?.currency === "GBP") return "GB";
    if (tier === "EU" || data?.currency === "EUR") return "DE";
    if (tier === "PPP" || data?.is_ppp) return "BR";
    return "US";
  }

  function regionLabelForPricing(data) {
    const tier = String(data?.region_tier || "").toUpperCase();
    return PRICING_TABLES[tier]?.label || "United States / Global";
  }

  function taxNoteForPricing(data) {
    const tier = String(data?.region_tier || "").toUpperCase();
    const country = sanitizeCountry(data?.country);
    if (tier === "IN") return "incl. GST";
    if (tier === "GB" || tier === "EU") return "incl. VAT";
    if (tier === "PPP") return "incl. tax";
    if (["AU", "JP", "SG"].includes(country)) return "incl. tax";
    if (["US", "CA"].includes(country)) return "excl. tax";
    return PRICING_TABLES[tier]?.taxNote || "tax-excl. in US/CA · tax-incl. in AU/JP/SG";
  }

  function applyPricingToDom(pricing, edgeBase) {
    if (!pricing || !pricing.offers) return;

    for (const offerId of ["pro"]) {
      const offer = pricing.offers[offerId];
      if (!offer) continue;
      document.querySelectorAll(`[data-price-offer="${offerId}"]`).forEach((el) => {
        el.textContent = offer.display;
      });
    }

    const proDisplay = pricing.offers.pro?.display || "$6.99";
    const symbol = pricing.symbol || CURRENCY_SYMBOLS[pricing.currency] || "$";
    const freeDisplay = `${symbol}0`;
    const taxNote = taxNoteForPricing(pricing);

    document.querySelectorAll("[data-free-price]").forEach((el) => {
      el.textContent = freeDisplay;
    });

    document.querySelectorAll("[data-trial-step-copy]").forEach((el) => {
      el.textContent =
        `Keep 1-bulb Basic Music Sync free forever — or unlock AuraSynk Pro (${proDisplay} once, 3 household PCs).`;
    });

    document.querySelectorAll("[data-starting-price], [data-price-starting]").forEach((el) => {
      el.textContent = proDisplay;
    });

    document.querySelectorAll("[data-tax-note]").forEach((el) => {
      el.textContent = taxNote;
    });

    document.querySelectorAll("[data-checkout-offer]").forEach((el) => {
      const offerId = el.getAttribute("data-checkout-offer");
      if (!offerId || offerId !== "pro") return;
      const url = new URL(`${edgeBase}/api/checkout/session`);
      url.searchParams.set("offer", offerId);
      if (pricing.country) url.searchParams.set("country", pricing.country);
      if (pricing.currency) url.searchParams.set("currency", pricing.currency);
      url.searchParams.set("redirect", "1");
      el.setAttribute("href", url.toString());
    });

    const selectEl = document.getElementById("countryCurrencySelect");
    if (selectEl) {
      const targetCode = selectCodeForPricing(pricing);
      if (selectEl.value !== targetCode) {
        selectEl.value = targetCode;
      }
    }

    const noteEl = document.getElementById("pricingGeoNote");
    if (noteEl) {
      const providerLabel = PROVIDER_LABELS[pricing.provider] || "Secure Checkout";
      const regionLabel = regionLabelForPricing(pricing);
      noteEl.textContent = `Showing ${regionLabel} pricing (${pricing.currency}, ${taxNote}) · ${providerLabel}`;
    }
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 5500) {
    if (typeof AbortController === "undefined") {
      return fetch(url, options);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function detectCloudflareTraceCountry() {
    try {
      const cached = window.sessionStorage?.getItem(TRACE_CACHE_KEY);
      const cleanCached = sanitizeCountry(cached);
      if (cleanCached) return cleanCached;
    } catch {
      // Ignore storage errors in restricted environments.
    }

    const response = await fetchWithTimeout(
      "/cdn-cgi/trace",
      {
        method: "GET",
        cache: "no-store",
      },
      2500
    );
    if (!response.ok) return "";
    const traceText = await response.text();
    const country = parseTraceCountry(traceText);
    if (country) {
      try {
        window.sessionStorage?.setItem(TRACE_CACHE_KEY, country);
      } catch {
        // Ignore storage errors in restricted environments.
      }
    }
    return country;
  }

  async function fetchEdgeGeoPricing(edgeBase, country, currency) {
    const url = new URL(`${edgeBase}/api/geo-pricing`);
    if (country) url.searchParams.set("country", country);
    if (currency) url.searchParams.set("currency", currency);

    const response = await fetchWithTimeout(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error("geo_pricing_unavailable");
    }
    const payload = await response.json();
    if (!payload || payload.status !== "ok" || !payload.offers) {
      throw new Error("geo_pricing_malformed");
    }
    return payload;
  }

  function showCheckoutDialog(details) {
    const dialog = document.getElementById("checkoutStatusDialog");
    if (!dialog) return;

    const titleEl = document.getElementById("checkoutDialogTitle");
    const summaryEl = document.getElementById("checkoutDialogSummary");
    const messageEl = document.getElementById("checkoutDialogMessage");
    const claimEl = document.getElementById("checkoutClaimLink");

    if (titleEl) titleEl.textContent = details.title || "Checkout status";
    if (summaryEl) summaryEl.textContent = details.summary || "";
    if (messageEl) messageEl.textContent = details.message || "";
    if (claimEl && isSafeNavigationUrl(details.claimUrl, true)) {
      claimEl.setAttribute("href", details.claimUrl);
    }

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function closeCheckoutDialog() {
    const dialog = document.getElementById("checkoutStatusDialog");
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }

  async function initPricing() {
    const { edgeBase, hasExplicitEdgeOverride, isLoopback, params } = resolveEdgeConfig();
    const initialCountry = sanitizeCountry(params.get("country"));
    const initialCurrency = sanitizeCurrency(params.get("currency"));

    let savedPref = null;
    if (!initialCountry && !initialCurrency) {
      try {
        const raw = window.sessionStorage?.getItem(REGION_PREF_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const sc = sanitizeCountry(parsed?.country);
          const scu = sanitizeCurrency(parsed?.currency);
          if (sc || scu) savedPref = { country: sc, currency: scu };
        }
      } catch {
        // Ignore storage errors in restricted environments.
      }
    }

    let userSelectedRegion = Boolean(savedPref);
    let edgeMorProvider = "";
    let activePricing = buildOfflinePricing(
      initialCountry || savedPref?.country || "",
      initialCurrency || savedPref?.currency || "",
      edgeBase
    );
    applyPricingToDom(activePricing, edgeBase);

    const shouldCallCheckout = !isLoopback || hasExplicitEdgeOverride;
    const isPagesHost = isCloudflarePagesHost(window.location.hostname);

    const selectEl = document.getElementById("countryCurrencySelect");
    if (selectEl) {
      selectEl.addEventListener("change", () => {
        userSelectedRegion = true;
        const selectedOption = selectEl.selectedOptions && selectEl.selectedOptions[0];
        const country = sanitizeCountry(selectEl.value) || "US";
        const currency = sanitizeCurrency(selectedOption?.dataset?.currency);

        try {
          window.sessionStorage?.setItem(REGION_PREF_KEY, JSON.stringify({ country, currency }));
        } catch {
          // Ignore storage errors in restricted environments.
        }

        activePricing = buildOfflinePricing(country, currency, edgeBase);
        if (edgeMorProvider && activePricing.currency !== "INR") {
          activePricing.provider = edgeMorProvider;
        }
        applyPricingToDom(activePricing, edgeBase);
      });
    }

    if (hasExplicitEdgeOverride) {
      try {
        const edgePricing = await fetchEdgeGeoPricing(edgeBase, initialCountry, initialCurrency);
        if (edgePricing.currency !== "INR" && edgePricing.provider) {
          edgeMorProvider = edgePricing.provider;
        }
        if (!userSelectedRegion) {
          activePricing = edgePricing;
          applyPricingToDom(activePricing, edgeBase);
        }
      } catch {
        // Keep offline deterministic fallback silently with zero console errors.
      }
    } else if (!isLoopback && isPagesHost && !initialCountry) {
      try {
        const traceCountry = await detectCloudflareTraceCountry();
        if (traceCountry && !userSelectedRegion) {
          activePricing = buildOfflinePricing(traceCountry, initialCurrency, edgeBase);
          applyPricingToDom(activePricing, edgeBase);
        }
      } catch {
        // Keep offline deterministic fallback silently with zero console errors.
      }
    }

    const closeBtn = document.getElementById("checkoutDialogClose");
    if (closeBtn) {
      closeBtn.addEventListener("click", closeCheckoutDialog);
    }

    const dialog = document.getElementById("checkoutStatusDialog");
    if (dialog) {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
          closeCheckoutDialog();
        }
      });
    }

    document.querySelectorAll("[data-checkout-offer]").forEach((el) => {
      el.addEventListener("click", async (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
          return;
        }
        event.preventDefault();
        if (el.getAttribute("aria-busy") === "true") {
          return;
        }

        const offerId = el.getAttribute("data-checkout-offer");
        if (!offerId || offerId !== "pro") return;

        const offerInfo = activePricing.offers?.[offerId];
        const offerName = offerInfo?.name || offerId;
        const displayPrice = offerInfo?.display || "";
        const currency = activePricing.currency || "USD";
        const country = activePricing.country || "US";
        const provider = activePricing.provider || "auto";
        const fallbackClaim = activePricing.claim_url || `${edgeBase}/claim`;

        if (!shouldCallCheckout) {
          showCheckoutDialog({
            title: `${offerName} checkout`,
            summary: `${offerName} — ${displayPrice} (${currency}) · ${PROVIDER_LABELS[provider] || provider}`,
            message:
              "One-time household purchase (no monthly fees, 7-day technical refund guarantee). Live payment links are active on the published AuraSynk checkout service. If you already completed payment, open the License Claim Portal below with your Order ID or Transaction ID.",
            claimUrl: fallbackClaim,
          });
          return;
        }

        el.setAttribute("aria-busy", "true");
        try {
          const response = await fetchWithTimeout(`${edgeBase}/api/checkout/session`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({ offer: offerId, country, currency, provider }),
          });

          const payload = await response.json().catch(() => null);
          if (response.ok && payload && payload.configured && isSafeNavigationUrl(payload.checkout_url, isLoopback)) {
            window.location.assign(payload.checkout_url);
            return;
          }

          const resolvedProvider = payload?.provider || provider;
          const resolvedDisplay = payload?.pricing?.display || displayPrice;
          const resolvedCurrency = payload?.pricing?.currency || currency;
          const resolvedClaim = payload?.claim_url || fallbackClaim;
          const serverMessage =
            payload?.message ||
            (payload?.error
              ? `Checkout could not start (${payload.error}). Try again or claim an existing purchase below.`
              : !response.ok
                ? `Checkout service returned status ${response.status}. Try again in a moment or claim an existing purchase below.`
                : "Checkout link for this region is not configured on this environment yet. If you already completed payment, claim your license key below.");

          showCheckoutDialog({
            title: `${offerName} checkout`,
            summary: `${offerName} — ${resolvedDisplay} (${resolvedCurrency}) · ${PROVIDER_LABELS[resolvedProvider] || resolvedProvider}`,
            message: serverMessage,
            claimUrl: resolvedClaim,
          });
        } catch {
          showCheckoutDialog({
            title: `${offerName} checkout`,
            summary: `${offerName} — ${displayPrice} (${currency})`,
            message:
              "Unable to reach the checkout service right now. You can retry in a moment or claim an existing purchase below.",
            claimUrl: fallbackClaim,
          });
        } finally {
          el.removeAttribute("aria-busy");
        }
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPricing, { once: true });
  } else {
    initPricing();
  }
})();
