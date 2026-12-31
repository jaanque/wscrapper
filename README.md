# Comparador PrestaShop vs MediaMarkt

Eina interna per comparar preus d'un catàleg de PrestaShop (exportació CSV/JSON) contra MediaMarkt en directe mitjançant Playwright.

## Requisits
- Node.js 20+
- npm

## Instal·lació i posada en marxa

```bash
npm install
npx playwright install chromium
npm run dev
```

Obre [http://localhost:3000](http://localhost:3000) al navegador.

## Com exportar el CSV de PrestaShop (amb EAN13 i MPN)

El botó *Exportar* del llistat de productes de PrestaShop no inclou `EAN13` ni `MPN`. Per obtenir-lo:

1. Ves a **Paràmetres avançats → Base de dades → Gestor SQL**.
2. Crea una consulta nova i enganxa:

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

3. Desa i prem **Exportar**.
4. **Important:** no obris ni desis el `.csv` amb Excel abans de pujar-lo (Excel converteix l'EAN13 a notació científica i perd els últims dígits).

## Ús
- Arrossega o selecciona el `.csv` a la zona superior.
- Fes servir el cercador per filtrar a tot el catàleg per nom, preu, referència, EAN13, ID o categoria.
- Fes clic a qualsevol producte per obrir el popup amb els detalls del CSV, la comparativa amb MediaMarkt i l'historial de preu.
