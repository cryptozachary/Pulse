const { port } = require('./config');
const { createApp } = require('./app');
const { initDb } = require('./db');

initDb()
  .then(() => {
    const app = createApp();
    app.listen(port, () => console.log(`Pulse backend running on ${port}`));
  })
  .catch((err) => {
    console.error('Failed to init DB', err);
    process.exit(1);
  });
