import { NextRequest, NextResponse } from "next/server";
import { chromium, type Browser, type Page } from "playwright";
import type {
  ComparisonItem,
  ComparisonResponse,
  ComparisonSummary,
  PrestaShopProduct,
  PriceStatus,
} from "@/lib/types";

export const maxDuration = 60;

function buildMediaMarktSearchUrl(product: PrestaShopProduct): string {
  const query = product.ean13 || product.name;
  return `https://www.mediamarkt.es/es/search.html?query=${encodeURIComponent(query)}`;
}

function buildPcComponentesSearchUrl(product: PrestaShopProduct): string {
  const query = product.ean13 || product.name;
  return `https://www.pccomponentes.com/search/?query=${encodeURIComponent(query)}`;
}

async function lookupPcComponentes(
  page: Page,
  product: PrestaShopProduct
): Promise<{
  price: number | null;
  url: string;
  name?: string;
  note?: string;
}> {
  const url = buildPcComponentesSearchUrl(product);
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 12000 });
    await page.waitForTimeout(1500);

    const extracted = await page.evaluate(() => {
      const title = document.title || "";
      const txt = document.body?.innerText || "";
      if (
        /un momento|just a moment|verificación de seguridad|cloudflare/i.test(title) ||
        /verificación de seguridad en curso/i.test(txt)
      ) {
        return { blocked: true, price: null, noRes: false };
      }
      if (/0 resultados|no hemos encontrado/i.test(txt)) {
        return { blocked: false, price: null, noRes: true };
      }
      const priceText = Array.from(document.querySelectorAll("span, div"))
        .map((el) => (el.textContent || "").replace(/\u00A0/g, " ").trim())
        .find((t) => /^\d{1,6}(?:\.\d{3})*(?:,\d{1,2}|,-)?\s*€$/.test(t));
      return { blocked: false, price: priceText || null, noRes: false };
    });

    if (res?.status() === 403 || extracted.blocked) {
      return { price: null, url, note: "Cloudflare antibot actiu a PcComponentes" };
    }
    if (extracted.noRes) {
      return { price: null, url, note: "No trobat a PcComponentes" };
    }
    const parsed = parseEurPrice(extracted.price);
    if (parsed !== null) {
      return { price: parsed, url, name: product.name };
    }
    return { price: null, url, note: "No s'ha trobat cap preu a PcComponentes" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return {
      price: null,
      url,
      note: msg.includes("Timeout")
        ? "Temps d'espera esgotat a PcComponentes"
        : "Error en consultar PcComponentes",
    };
  }
}

function parseEurPrice(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[€\s\u00A0.–,-]+$/g, "").replace(/[€\s\u00A0]/g, "");
  if (!cleaned) return null;
  let normalized = cleaned;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  if (hasComma && hasDot) {
    normalized =
      cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (hasComma) {
    normalized = cleaned.replace(",", ".");
  }
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : null;
}

function computeStatus(
  prestashopPrice: number,
  mediamarktPrice: number | null
): {
  status: PriceStatus;
  differenceEur: number | null;
  differencePct: number | null;
} {
  if (mediamarktPrice === null || mediamarktPrice <= 0) {
    return { status: "not_found", differenceEur: null, differencePct: null };
  }
  const diffEur = Number((prestashopPrice - mediamarktPrice).toFixed(2));
  const diffPct = Number(((diffEur / mediamarktPrice) * 100).toFixed(2));

  if (Math.abs(diffEur) < 0.01) {
    return { status: "equal", differenceEur: 0, differencePct: 0 };
  }
  return {
    status: diffEur > 0 ? "more_expensive" : "cheaper",
    differenceEur: diffEur,
    differencePct: diffPct,
  };
}

async function lookupWithPlaywright(
  page: Page,
  product: PrestaShopProduct
): Promise<ComparisonItem> {
  const searchUrl = buildMediaMarktSearchUrl(product);

  const notFound = (note: string): ComparisonItem => ({
    product,
    mediamarktPrice: null,
    mediamarktUrl: searchUrl,
    differenceEur: null,
    differencePct: null,
    status: "not_found",
    source: "not_found",
    note,
  });

  try {
    await page.goto(searchUrl, { waitUntil: "domcontentloaded", timeout: 12000 });
    await page
      .waitForFunction(
        () =>
          document.querySelector('[data-test*="cofr-price"]') !== null ||
          /No hemos encontrado ningún resultado/i.test(document.body?.innerText || "") ||
          /captcha|verify you are human|access denied/i.test(document.body?.innerText || ""),
        { timeout: 5000 }
      )
      .catch(() => {});
    await page.waitForTimeout(250);

    const extracted = await page.evaluate(() => {
      const text = document.body?.innerText || "";
      if (/captcha|verify you are human|access denied/i.test(text) && text.length < 3000) {
        return { blocked: true, price: null, name: null, href: null };
      }

      if (/No hemos encontrado ningún resultado/i.test(text)) {
        return { blocked: false, price: null, name: null, href: null };
      }

      // 1) Real MediaMarkt ES search result selector: [data-test*="cofr-price"]
      const priceEl = document.querySelector('[data-test*="cofr-price"]');
      const linkEl = document.querySelector('a[href*="/product/"]') as HTMLAnchorElement | null;
      if (priceEl) {
        const rawText = (priceEl.textContent || "").replace(/\u00A0/g, " ");
        // Match all EUR prices inside the block (including 4+ digits without thousands dot and ",-" decimals)
        const matches = rawText.match(/\d{1,6}(?:\.\d{3})*(?:,\d{1,2}|,-)?\s*€/g);
        if (matches && matches.length > 0) {
          const lastPrice = matches[matches.length - 1];
          const titleEl = Array.from(document.querySelectorAll('a[href*="/product/"]')).find(
            (a) => (a as HTMLElement).innerText.trim().length > 5
          ) as HTMLElement | undefined;
          return {
            blocked: false,
            price: lastPrice,
            name: titleEl?.innerText?.trim() || null,
            href: linkEl?.href || null,
          };
        }
      }

      // 2) Fallback: JSON-LD Offer/Product
      const scripts = Array.from(
        document.querySelectorAll('script[type="application/ld+json"]')
      );
      for (const s of scripts) {
        try {
          const data = JSON.parse(s.textContent || "");
          const list = Array.isArray(data) ? data : [data];
          for (const entry of list) {
            const offer = entry?.offers;
            const rawPrice = offer?.price ?? (Array.isArray(offer) ? offer[0]?.price : null);
            if (rawPrice !== null && rawPrice !== undefined) {
              return {
                blocked: false,
                price: String(rawPrice),
                name: typeof entry?.name === "string" ? entry.name : null,
                href: typeof entry?.url === "string" ? entry.url : null,
              };
            }
          }
        } catch {
          // ignore invalid JSON-LD
        }
      }

      return { blocked: false, price: null, name: null, href: null };
    });

    if (extracted.blocked) {
      return notFound("MediaMarkt ha mostrat una verificació antibot (CAPTCHA)");
    }

    const parsedPrice = parseEurPrice(extracted.price);
    if (parsedPrice !== null) {
      const { status, differenceEur, differencePct } = computeStatus(
        product.price,
        parsedPrice
      );
      return {
        product,
        mediamarktName: extracted.name || product.name,
        mediamarktPrice: parsedPrice,
        mediamarktUrl: extracted.href || searchUrl,
        mediamarktInStock: true,
        differenceEur,
        differencePct,
        status,
        source: "live",
      };
    }

    return notFound("No s'ha trobat cap preu a MediaMarkt");
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error de xarxa en consultar MediaMarkt";
    return notFound(
      message.includes("Timeout")
        ? "Temps d'espera esgotat en consultar MediaMarkt"
        : `Error Playwright: ${message.slice(0, 120)}`
    );
  }
}

export async function POST(request: NextRequest) {
  let browser: Browser | null = null;
  try {
    const body = await request.json();
    const products: PrestaShopProduct[] = Array.isArray(body?.products)
      ? body.products
      : [];

    if (products.length === 0) {
      return NextResponse.json(
        { error: "No s'han rebut productes per comparar." },
        { status: 400 }
      );
    }

    // Cap batch size per request to avoid timeouts with headless browser
    const batch = products.slice(0, 250);

    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      return NextResponse.json(
        {
          error:
            "No s'ha pogut iniciar Chromium. Executa 'npx playwright install chromium' al terminal." +
            (msg ? ` (${msg.slice(0, 120)})` : ""),
        },
        { status: 500 }
      );
    }

    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      locale: "es-ES",
    });

    // Run up to 3 tabs in parallel so batches finish ~3x faster
    const CONCURRENCY = Math.min(3, batch.length);
    const items: ComparisonItem[] = new Array(batch.length);
    let nextIndex = 0;

    const worker = async () => {
      const page = await context.newPage();
      await page.route("**/*", (route) => {
        const type = route.request().resourceType();
        if (type === "image" || type === "font" || type === "media") {
          void route.abort();
        } else {
          void route.continue();
        }
      });

      while (true) {
        const current = nextIndex++;
        if (current >= batch.length) break;
        const product = batch[current];
        const mm = await lookupWithPlaywright(page, product);
        const pcc = await lookupPcComponentes(page, product);
        items[current] = {
          ...mm,
          pccomponentesPrice: pcc.price,
          pccomponentesUrl: pcc.url,
          pccomponentesName: pcc.name,
          pccomponentesNote: pcc.note,
        };
      }
      await page.close();
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    await context.close();

    const comparedItems = items.filter((i) => i.mediamarktPrice !== null);
    const avgDiffPct =
      comparedItems.length > 0
        ? Number(
            (
              comparedItems.reduce(
                (acc, cur) => acc + (cur.differencePct ?? 0),
                0
              ) / comparedItems.length
            ).toFixed(2)
          )
        : null;

    const summary: ComparisonSummary = {
      total: items.length,
      compared: comparedItems.length,
      cheaper: items.filter((i) => i.status === "cheaper").length,
      moreExpensive: items.filter((i) => i.status === "more_expensive").length,
      equal: items.filter((i) => i.status === "equal").length,
      notFound: items.filter((i) => i.status === "not_found").length,
      avgDifferencePct: avgDiffPct,
      liveCount: items.filter((i) => i.source === "live").length,
    };

    const payload: ComparisonResponse = {
      items,
      summary,
      checkedAt: new Date().toISOString(),
    };

    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(
      { error: "Error processant la sol·licitud de comparació." },
      { status: 500 }
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
