# Ultima in vista

Gioco di carte illustrato per 2-6 giocatori. Si gioca contro il computer oppure in gruppo sullo stesso dispositivo, con una schermata di passaggio che tiene private le mani. Il tavolo funziona con tocco, mouse e tastiera.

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

Dodici test del motore, comprese 400 partite simulate da 2 a 6 giocatori con controllo di tutte le 76 carte dopo ogni mossa. In Edge desktop e con emulazione mobile sono state completate una partita contro il computer e una sullo stesso dispositivo. Verificati anche la privacy al cambio di posto e alla ripresa, il focus da tastiera durante il turno del computer, il riavvio a volo iniziato, il movimento ridotto, i collegamenti da entrambi i cataloghi e il caricamento da un percorso con prefisso. La sessione del browser si è conclusa senza errori di console. La revisione del codice con Claude Opus ha dato esito READY.
