# Ultima in vista

Gioco di carte illustrato per 2-6 giocatori. Si gioca contro il computer oppure in gruppo sullo stesso dispositivo, con una schermata di passaggio che tiene private le mani. Il tavolo funziona con tocco, mouse e tastiera.

Dal menu iniziale, «Piccoli · 3 e 4 anni» apre una partita individuale di cinque coppie. [Apri Piccoli in locale](http://127.0.0.1:8765/ultima-in-vista/piccoli.html). La volpe mostra l’indizio. Per sentire i suoni e le istruzioni tocca l’altoparlante. La voce richiede una voce italiana locale disponibile nel browser.

Il gioco è statico e si serve via HTTP. Dalla radice del repository:

```powershell
node --test games/ultima-in-vista/game.test.mjs
node games/ultima-in-vista/build.mjs
python -m http.server 8765 --bind 127.0.0.1
```

Apri [Ultima in vista](http://127.0.0.1:8765/ultima-in-vista/) o cercalo nei due selettori BrowserGames. Il libretto si apre anche dal tavolo. L’opzione Riduci le animazioni in Regole si aggiunge alla preferenza di movimento del sistema. La partita resta nella scheda finché non viene ricaricata. La build non richiede librerie, servizi esterni o un backend.

Il codice e gli asset di origine sono qui. Il comando di build copia la versione statica nella cartella pubblica `ultima-in-vista/`. I file pubblici sono pronti per un hosting statico che conserva i tipi MIME JavaScript.

- [Requisiti e regolamento](docs/requisiti.md)

## Verifiche

Per Piccoli, un test aggiuntivo controlla che per ogni carta di partenza e in tutti e cinque i turni esista una sola risposta coerente con l’indizio. Prove in Edge a sette dimensioni da 320 × 568 a 1440 × 900. Verificati tocco emulato, tastiera, aiuto, riavvio, movimento ridotto, ritorno al gioco classico e fine partita. Le prove tecniche sono state svolte senza bambini.

Dodici test del motore, comprese 400 partite simulate da 2 a 6 giocatori con controllo di tutte le 76 carte dopo ogni mossa. In Edge desktop e con emulazione mobile sono state completate una partita contro il computer e una sullo stesso dispositivo. Verificati anche la privacy al cambio di posto e alla ripresa, il focus da tastiera durante il turno del computer, il riavvio a volo iniziato, il movimento ridotto, i collegamenti da entrambi i cataloghi e il caricamento da un percorso con prefisso. La sessione del browser si è conclusa senza errori di console. La revisione del codice con Claude Opus ha dato esito READY.
