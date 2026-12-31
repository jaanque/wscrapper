# Zona Blava Informàtica — Comparador de preus

Compara preus del catàleg PrestaShop (CSV/JSON) contra MediaMarkt i PcComponentes en local amb Playwright.

## Arrencada

```bash
npm install
npx playwright install chromium
npm run dev
```

Obre `http://localhost:3000`.

> Execució estrictament local (Playwright + Chromium no són compatibles amb Vercel serverless).

## Exportació CSV des de PrestaShop

**Paràmetres avançats → Base de dades → Gestor SQL** (`zo2jw_`):

```sql
SELECT
  p.id_product AS `Product ID`,
  IF(
    i.id_image IS NOT NULL,
    CONCAT(
      'https://botiga.zblleida.com/img/p/',
      CONCAT_WS('/',
        NULLIF(SUBSTRING(i.id_image, 1, 1), ''),
        NULLIF(SUBSTRING(i.id_image, 2, 1), ''),
        NULLIF(SUBSTRING(i.id_image, 3, 1), ''),
        NULLIF(SUBSTRING(i.id_image, 4, 1), ''),
        NULLIF(SUBSTRING(i.id_image, 5, 1), ''),
        NULLIF(SUBSTRING(i.id_image, 6, 1), '')
      ),
      '/',
      i.id_image,
      '-small_default.jpg'
    ),
    ''
  ) AS `Imatge`,
  pl.name AS `Nom`,
  p.reference AS `Referència`,
  p.ean13 AS `EAN13`,
  p.mpn AS `MPN`,
  cl.name AS `Categoria`,
  ROUND(p.price, 6) AS `Preu (IVA excl.)`,
  ROUND(p.price * 1.21, 2) AS `Preu (IVA incl.)`,
  COALESCE(sa.quantity, 0) AS `Quantitat`
FROM zo2jw_product p
LEFT JOIN zo2jw_image i
  ON i.id_product = p.id_product AND i.cover = 1
LEFT JOIN zo2jw_product_lang pl
  ON pl.id_product = p.id_product AND pl.id_lang = 1
LEFT JOIN zo2jw_category_lang cl
  ON cl.id_category = p.id_category_default AND cl.id_lang = 1
LEFT JOIN zo2jw_stock_available sa
  ON sa.id_product = p.id_product AND sa.id_product_attribute = 0
WHERE p.active = 1
ORDER BY p.id_product ASC;
```

No desis el `.csv` amb Excel abans de pujar-lo (trunca l'`EAN13` en notació científica).

## Notes
- El cercador filtra sobre tot el CSV; prem `Enter` o **Comparar (X)** per consultar MediaMarkt i PcComponentes.
- PcComponentes pot retornar `403` (Cloudflare) després de diverses peticions seguides; es mostra com `No trobat`.
- Clic a qualsevol fila per veure els detalls i l'historial de preu (`localStorage`).
