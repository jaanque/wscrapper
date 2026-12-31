import type { ComparisonItem, PrestaShopProduct } from "./types";

function parsePrice(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw !== "string") return null;

  // Strip currency symbols and spaces (including non-breaking spaces)
  const cleaned = raw.replace(/[€$\s\u00A0]/g, "").trim();
  if (!cleaned) return null;

  // Handle Spanish format "1.299,99" vs US format "1,299.99" vs "199,99"
  let normalized = cleaned;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = cleaned.replace(",", ".");
  }

  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function detectDelimiter(firstLine: string): string {
  const semicolons = (firstLine.match(/;/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  const tabs = (firstLine.match(/\t/g) || []).length;
  if (semicolons >= commas && semicolons >= tabs && semicolons > 0) return ";";
  if (tabs >= commas && tabs > 0) return "\t";
  return ",";
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function mapRecordToProduct(
  record: Record<string, unknown>,
  index: number
): PrestaShopProduct | null {
  const normalized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    normalized[normalizeHeader(k)] = v;
  }

  const name = String(
    normalized.name ??
      normalized.nombre ??
      normalized.nom ??
      normalized.producto ??
      normalized.product ??
      normalized.title ??
      normalized.titulo ??
      ""
  ).trim();

  const priceExclTax = parsePrice(
    normalized.preuivaexcl ??
      normalized.pricetaxexcl ??
      normalized.pricesiniva
  );

  const price = parsePrice(
    normalized.preuivaincl ??
      normalized.pricetaxincl ??
      normalized.precioiva ??
      normalized.precioconiva ??
      normalized.price ??
      normalized.precio ??
      normalized.preu ??
      normalized.pvp ??
      normalized.precioventafinal ??
      priceExclTax
  );

  if (!name || price === null) return null;

  const id = String(
    normalized.productid ??
      normalized.id ??
      normalized.idproduct ??
      normalized.idproducto ??
      index + 1
  ).trim();

  const reference = String(
    normalized.reference ?? normalized.referencia ?? normalized.ref ?? normalized.sku ?? ""
  ).trim();

  const ean13 = String(
    normalized.ean13 ??
      normalized.ean ??
      normalized.codigobarras ??
      normalized.barcode ??
      normalized.gtin ??
      ""
  ).trim();

  const rawStock =
    normalized.quantitat ??
    normalized.stock ??
    normalized.quantity ??
    normalized.cantidad ??
    normalized.qty;
  const stock =
    rawStock !== undefined && rawStock !== ""
      ? Number.parseInt(String(rawStock), 10)
      : undefined;

  const category = String(
    normalized.category ?? normalized.categoria ?? normalized.defaultcategory ?? ""
  ).trim();

  const rawImage = String(
    normalized.imatge ??
      normalized.imagen ??
      normalized.image ??
      normalized.img ??
      ""
  ).trim();

  // Repair PrestaShop SQL URLs where REGEXP_REPLACE emitted literal "$1/" segments
  let image = rawImage;
  if (image.includes("$1")) {
    const m = image.match(/\/(\d+)-([a-z_]+\.jpg)$/i);
    if (m) {
      const idImg = m[1];
      const suffix = m[2];
      const path = idImg.split("").join("/");
      image = `https://botiga.zblleida.com/img/p/${path}/${idImg}-${suffix}`;
    }
  }

  return {
    id,
    name,
    reference: reference || undefined,
    ean13: ean13 || undefined,
    price,
    priceExclTax: priceExclTax ?? undefined,
    stock: Number.isFinite(stock) ? stock : undefined,
    category: category || undefined,
    image: image || undefined,
  };
}

export function parseProductsFile(
  content: string,
  filename: string
): PrestaShopProduct[] {
  const trimmed = content.replace(/^\uFEFF/, "").trim();
  if (!trimmed) return [];

  const isJson = filename.toLowerCase().endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{");

  if (isJson) {
    const parsed = JSON.parse(trimmed);
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.products)
        ? parsed.products
        : Array.isArray(parsed?.data)
          ? parsed.data
          : [];

    return list
      .map((item, idx) =>
        item && typeof item === "object"
          ? mapRecordToProduct(item as Record<string, unknown>, idx)
          : null
      )
      .filter((p): p is PrestaShopProduct => p !== null);
  }

  // CSV parsing
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const delimiter = detectDelimiter(lines[0]);
  const headers = splitCsvLine(lines[0], delimiter);

  const products: PrestaShopProduct[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = splitCsvLine(lines[i], delimiter);
    const record: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      record[h] = values[idx] ?? "";
    });
    const product = mapRecordToProduct(record, i - 1);
    if (product) products.push(product);
  }

  return products;
}

export function exportComparisonCsv(items: ComparisonItem[]): string {
  const headers = [
    "ID",
    "Producte PrestaShop",
    "Referència",
    "EAN13",
    "Preu PrestaShop (€)",
    "Preu MediaMarkt (€)",
    "Diferència (€)",
    "Diferència (%)",
    "Estat",
    "Font",
    "Enllaç MediaMarkt",
  ];

  const statusLabel: Record<ComparisonItem["status"], string> = {
    cheaper: "Més barat",
    more_expensive: "Més car",
    equal: "Mateix preu",
    not_found: "Sense coincidència",
  };

  const sourceLabel: Record<ComparisonItem["source"], string> = {
    live: "En directe",
    not_found: "No trobat",
  };

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;

  const rows = items.map((item) => [
    esc(item.product.id),
    esc(item.product.name),
    esc(item.product.reference ?? ""),
    esc(item.product.ean13 ?? ""),
    item.product.price.toFixed(2).replace(".", ","),
    item.mediamarktPrice !== null
      ? item.mediamarktPrice.toFixed(2).replace(".", ",")
      : "",
    item.differenceEur !== null
      ? item.differenceEur.toFixed(2).replace(".", ",")
      : "",
    item.differencePct !== null
      ? item.differencePct.toFixed(1).replace(".", ",")
      : "",
    esc(statusLabel[item.status]),
    esc(sourceLabel[item.source]),
    esc(item.mediamarktUrl),
  ]);

  return "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
}
