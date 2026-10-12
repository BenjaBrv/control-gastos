import { createApp } from './app.js';
const { app } = createApp();
const port = Number(process.env.PORT || 3001);
app.listen(port, '0.0.0.0', (error) => {
  if (error) {
    console.error('No se pudo iniciar el servidor:', error.code);
    process.exitCode = 1;
    return;
  }
  console.log(`Mi bolsillo: servidor listo en puerto ${port}`);
});
