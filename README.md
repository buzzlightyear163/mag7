# MAG7

Sajten: **https://buymag7.fun** (Porkbun-domän, kopplad till Vercel-projektet `mag7`; www skickas vidare till buymag7.fun).

"The meme that buys the Magnificent 7." En tax-token på Flap (BNB Chain) vars skatt på 3 % går till 100 % till en Flap Stocks-vault. Vaulten köper tokeniserade Apple, Microsoft, Alphabet, NVIDIA, Tesla och QQQ (för Amazon och Meta), och holders claimar korgen.

## Delar

- **Sajten** (statisk, Vercel): `index.html`, `docs.html`, `assets/`, `fonts/`. All data läses direkt från BNB Chain i besökarens webbläsare.
- **`api/rpc.js`**: ett relä som bara läser, och som används om en webbläsare inte når de publika RPC-noderna.
- **`grafik/`**: tre pfp-förslag (A guld på svart, B svart på BNB-guld, C guld på papper), banner och launch-bild.

## Lägen

- **Före launch**: `assets/config.js` är tom, så sajten visar "Before launch" och nollor.
- **Live**: fyll i `token` och `vault` i `assets/config.js` och pusha. Sajten går över till live av sig själv.
- **Demo**: `/?demo` visar exempeldata, märkt "Example data".
- **Test**: `/?vault=0x…&token=0x…` läser en annan Flap Stocks-vault. Det fungerar bara så länge config är tom.

## Launch på Flap

1. Create token → **Tax Token V3**, skatt **3 % köp och 3 % sälj**.
2. Vault: **Stocks**. Flap visar en bStocks-ruta där du intygar att du inte bor i ett spärrat land. Den kryssar du i själv.
3. Välj exakt de här sex, alltså inte de som heter "(Ondo Tokenized)":
   - Apple (`AAPLB`)
   - Microsoft (`MSFTB`)
   - Alphabet (`GOOGLB`)
   - NVIDIA Corp (`NVDAB`)
   - Tesla, Inc. (`TSLAB`)
   - Invesqo QQQ (`QQQB`). Flap stavar den så.
4. Symbol: **MAG7**, så heter korgen `IB-MAG7`. **Instant dividend: på**, så att holders kan claima direkt efter varje köp.
5. Låt hela skatten gå till vaulten.
6. Skicka CA:n till Claude. Vaulten läggs in i config och pushas, och sajten går live.

Korgen låses vid launch och kan inte ändras efteråt, så dubbelkolla de sex innan du trycker.
