import { NextRequest, NextResponse } from "next/server";
import type {
  ComparisonItem,
  ComparisonResponse,
  ComparisonSummary,
  PrestaShopProduct,
  PriceStatus,
} from "@/lib/types";

function buildMediaMarktSearchUrl(product: PrestaShopProduct): string {
  const query = product.ean13 || product.name;
  return `https://www.mediamarkt.es/es/search.html?query=${encodeURIComponent(query)}`;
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

async function tryLiveLookup(product: PrestaShopProduct): Promise<ComparisonItem> {
  const url = buildMediaMarktSearchUrl(product);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  const notFound = (note: string): ComparisonItem => ({
    product,
    mediamarktPrice: null,
    mediamarktUrl: url,
    differenceEur: null,
    differencePct: null,
    status: "not_found",
    source: "not_found",
    note,
  });

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-ES,es;q=0.9",
      },
      cache: "no-store",
    });

    if (res.status === 403 || res.status === 429 || res.status === 503) {
      return notFound(`MediaMarkt ha retornat HTTP ${res.status} (protecció antibot activa)`);
    }

    if (!res.ok) {
      return notFound(`Error HTTP ${res.status} en consultar MediaMarkt`);
    }

    const html = await res.text();
    if (
      /captcha|cf-challenge|datadome|access denied|robot/i.test(html) &&
      html.length < 25000
    ) {
      return notFound("MediaMarkt ha mostrat una verificació antibot (CAPTCHA)");
    }

    // Attempt to extract JSON-LD Offer price from the HTML
    const priceMatch = html.match(/"price"\s*:\s*"?(\d+(?:\.\d{1,2})?)"?/);
    if (priceMatch) {
      const parsedPrice = Number(priceMatch[1]);
      if (Number.isFinite(parsedPrice) && parsedPrice > 0) {
        const { status, differenceEur, differencePct } = computeStatus(
          product.price,
          parsedPrice
        );
        return {
          product,
          mediamarktName: product.name,
          mediamarktPrice: parsedPrice,
          mediamarktUrl: url,
          mediamarktInStock: true,
          differenceEur,
          differencePct,
          status,
          source: "live",
        };
      }
    }

    return notFound("No s'ha trobat cap preu a l'HTML de MediaMarkt");
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error de xarxa en consultar MediaMarkt";
    return notFound(
      message.includes("abort")
        ? "Temps d'espera esgotat en consultar MediaMarkt"
        : `Connexió no disponible (${message})`
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: NextRequest) {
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

    // Cap batch size per request to avoid timeouts
    const batch = products.slice(0, 250);
    const items: ComparisonItem[] = [];
    for (const product of batch) {
      items.push(await tryLiveLookup(product));
    }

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
      { error: "Error procesando la solicitud de comparación." },
      { status: 500 }
    );
  }
}
