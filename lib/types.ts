export interface PrestaShopProduct {
  id: string;
  name: string;
  reference?: string;
  ean13?: string;
  price: number;
  priceExclTax?: number;
  stock?: number;
  category?: string;
  image?: string;
}

export type MatchSource = "live" | "not_found";

export type PriceStatus = "cheaper" | "more_expensive" | "equal" | "not_found";

export interface ComparisonItem {
  product: PrestaShopProduct;
  mediamarktName?: string;
  mediamarktPrice: number | null;
  mediamarktUrl: string;
  mediamarktInStock?: boolean;
  pccomponentesPrice?: number | null;
  pccomponentesUrl?: string;
  pccomponentesName?: string;
  pccomponentesNote?: string;
  differenceEur: number | null; // prestashop - mediamarkt (positive = we are more expensive)
  differencePct: number | null;
  status: PriceStatus;
  source: MatchSource;
  note?: string;
}

export interface ComparisonSummary {
  total: number;
  compared: number;
  cheaper: number;
  moreExpensive: number;
  equal: number;
  notFound: number;
  avgDifferencePct: number | null;
  liveCount: number;
}

export interface ComparisonResponse {
  items: ComparisonItem[];
  summary: ComparisonSummary;
  checkedAt: string;
}

export interface HistorySnapshot {
  id: string;
  createdAt: string;
  label: string;
  summary: ComparisonSummary;
  items: Array<{
    key: string;
    name: string;
    prestashopPrice: number;
    mediamarktPrice: number | null;
    status: PriceStatus;
  }>;
}
