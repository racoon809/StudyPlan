import 'dotenv/config';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);
createApp().listen(PORT, () => {
  console.log(`studyplan server http://localhost:${PORT}  (LLM_MODE=${process.env.LLM_MODE ?? 'mock'})`);
});
