# Instalar y probar Launch Alerts en tu Android (jueves 10)

Tiempo: unos 15 minutos. No necesitas computadora ni dinero.

## Antes de empezar
- **Wallet:** instala **Phantom** o **Solflare** desde Google Play (cualquiera de las dos sirve).
  Crea una wallet **nueva y vacía** solo para esta prueba. **No le pongas fondos.** La app solo te pide **firmar un mensaje de texto**: no es una transacción, no cuesta nada y no mueve dinero.
  - Si alguna vez la wallet te muestra una **transacción** o un **monto**, **recházala**: la app nunca pide eso.
  - Nunca escribas tu frase semilla (seed phrase) en ningún sitio que no sea la propia wallet.
- **Datos o WiFi** encendidos.

## 1. Descargar e instalar el APK
1. En el móvil abre el enlace del APK que te pasé (la "Release" del repo en GitHub) y toca `launch-alerts-v0.2.0.apk` para bajarlo.
2. Ábrelo desde la notificación de descarga o desde **Archivos → Descargas**.
3. Android te dirá que no permite instalar apps de este origen: toca **Configuración**, activa **Permitir de esta fuente** y vuelve atrás.
4. Toca **Instalar**. Si sale **Play Protect** diciendo que es una app desconocida, toca **Más detalles → Instalar de todas formas**. Es normal: la app no viene de Google Play.
5. Toca **Abrir**.

## 2. La prueba que decide si seguimos (GO / NO-GO)
Marca cada paso. Si algo falla, haz una **captura de pantalla** y anota en qué paso fue.

| # | Haz esto | Debe pasar | ✔ |
|---|---|---|---|
| 1 | Abre la app | Ves la pestaña **Migrated** con tokens que migraron hace poco (o el texto "No migrations…") | ☐ |
| 2 | Toca un token de la lista | Se abre su pantalla con el texto del **bloque 0** y los datos de **CoinGecko** (liquidez, volumen, gráfico) | ☐ |
| 3 | Toca **Follow & alert me** y elige **$10k** | El botón cambia a "Stop following" | ☐ |
| 4 | Ve a la pestaña **Wallet** y toca **Connect wallet** | Se abre Phantom/Solflare y te pide **conectar** | ☐ |
| 5 | Acepta en la wallet | Vuelves a la app y dice **Connected: …** | ☐ |
| 6 | Toca **Sign & save watchlist** | La wallet te muestra un **mensaje de texto** que empieza por "Launch Alerts: save my watchlist". Acepta | ☐ |
| 7 | — | La app dice **Saved 1 token to …** | ☐ |
| 8 | Toca **Sign & load watchlist** y acepta en la wallet | La app dice **Loaded 1 token from your wallet** | ☐ |
| 9 | Toca **Turn on alerts** y permite las notificaciones | Dice **Background alerts are on** | ☐ |
| 10 | Toca **Check now** | Sale "Last check … · 0 alert(s)" (o alguna alerta) | ☐ |

**GO** = los pasos 4 a 8 funcionan (conectar y firmar). Es lo que miran los jueces.
**NO-GO** = no conecta o no firma ni después de reinstalar y probar la otra wallet. En ese caso dejamos la app y no ponemos en riesgo la otra entrada.

## Si algo falla
- **La wallet no se abre al tocar Connect:** comprueba que Phantom o Solflare están instalados y abiertos al menos una vez. Si tienes las dos, Android te deja elegir.
- **La wallet se abre y vuelve sola ("association cancelled"):** apaga el **ahorro de energía** del teléfono (en Samsung bloquea la conexión). Si la wallet pide desbloquear, desbloquéala y toca Connect otra vez. Con Solflare funcionó a la primera en un Galaxy S23.
- **"Could not load" en las pestañas:** la ruta `/v1/alerts` aún no está instalada en el servidor o no hay internet. Los pasos 4 a 8 (wallet) se pueden probar igual.
- **La firma falla con "signature does not match":** captura de pantalla y me la pasas.
- **Desinstalar:** mantén pulsado el icono → **Desinstalar**.
