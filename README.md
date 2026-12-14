# Na Rynku

Mobilní web podle artboardu **web hotvo** z otevřeného dokumentu **untitled.af**. Fotky, kresby a půdorys najdete v `assets/web-hotvo/`; byly vytažené přímo z Affinity. Viditelný text stránky je v HTML.

## Náhled v Google Chrome

- Pro náhled na počítači spusťte `npm run dev -- --local` a v Google Chrome otevřete `http://127.0.0.1:4173/`.
- Pro náhled na telefonu ve stejné Wi-Fi spusťte `START_SERVER.bat` z nadřazené složky. V Google Chrome na telefonu otevřete adresu vypsanou pod **Open on your phone**. Server zpřístupňuje jen sestavený web.
- Pro otevření bez serveru spusťte `npm run build` a v Google Chrome otevřete `dist/index.html`.

Po úpravách restartujte náhledový server nebo znovu spusťte `npm run build`. Kontroly spustíte příkazem `npm run check`.

Artboard obsahuje názvy obou menu a půdorys, ale žádné položky jídelního lístku ani rezervační formulář. Půdorys se dá otevřít v plné velikosti.
