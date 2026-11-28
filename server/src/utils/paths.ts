import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const rootDir = path.resolve(__dirname, '../../..');
export const lessonsDir = path.join(rootDir, 'lessons');
export const dataDir = path.join(rootDir, 'data');
export const assetsDir = path.join(rootDir, 'assets');
export const modelsDir = path.join(rootDir, 'models');
export const piperVoicesDir = path.join(rootDir, 'piper-voices');
export const tempDir = path.join(rootDir, '.tmp');
