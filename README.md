# Mi bolsillo

Aplicación de control de gastos en euros, adaptable al iPhone. Incluye cuenta personal, saldo inicial, ingresos y gastos por categoría, resúmenes mensuales, gráficos y reportes semanales de lunes a domingo. Los datos se guardan en SQLite en el servidor y se consultan desde cualquier dispositivo con la misma cuenta; el botón ↻ actualiza los cambios de otros dispositivos. El guardado detecta conflictos para evitar sobrescribirlos.

## Desarrollo

Requiere Node.js 24 (SQLite integrado) y npm.

```sh
npm ci
npm run server
# En otra terminal:
npm run dev
```

Vite sirve la interfaz y dirige `/api` al servidor del puerto 3001. Los datos locales se guardan en `data/bolsillo.sqlite` (ignorado por Git). Puedes cambiar `DATA_DIR` y `PORT` en el servidor.

```sh
npm test
npm run build
# Con el servidor iniciado y Chromium instalado:
npm run test:e2e
```

## Publicación para usar desde iPhone

```sh
npm ci
npm run build
DATA_DIR=/ruta/persistente npm start
```

Publicar en un servidor Node.js 24 con disco persistente y HTTPS mediante proxy inverso que preserve la cabecera Host. `npm start` activa cookies Secure: las sesiones de producción requieren HTTPS. No usar un alojamiento exclusivamente estático ni disco efímero. Respaldar periódicamente la base de datos con una herramienta compatible con SQLite/WAL; no copiar únicamente el archivo SQLite mientras está en uso.

En Safari abre la URL HTTPS publicada y usa Compartir → Añadir a pantalla de inicio. Esta versión requiere conexión, no tiene funcionamiento sin conexión ni recuperación de contraseñas por correo. La creación de cuenta y el inicio de sesión usan contraseñas derivadas con scrypt y cookies HttpOnly. Nunca incluir bases de datos ni credenciales en Git.

## Reportes y copias

En Reportes selecciona un día para obtener la semana completa. La descarga incluye un Excel con resumen, movimientos, categorías y un gráfico incluido en una hoja propia. En Ajustes puedes descargar/restaurar una copia JSON; restaurar reemplaza los datos actuales previa confirmación. Los reportes se generan bajo demanda; no hay envío programado.

Las pruebas de navegador usan Chromium del sistema cuando existe `/usr/bin/chromium`. Para otro ejecutable define `CHROMIUM_PATH`; si no existe Chromium del sistema, usa `npx playwright install chromium`. La URL de prueba puede configurarse con `APP_URL`.
