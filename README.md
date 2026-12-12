# Nido

App personale (PWA) per la casa, ospitata in Home Assistant in `/config/www/casa/`
e aperta da `/local/casa/index.html`.

## Pubblicare una modifica
1. Modificare `app.js` / `style.css` e aumentare il numero in `ver.js`.
2. Commit e push su `main`.
3. `tools/publish.sh <file...>`: Home Assistant scarica i file del commit con
   l'integrazione Downloader (cartella `www`) in `/config/www/casa/`.

Nessun token o password è contenuto in questo repository.
