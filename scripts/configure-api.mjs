import { writeFileSync } from 'node:fs';
const input=(process.env.REFRIO_API_URL||'').trim().replace(/\/+$/,'');
if(!input)throw new Error('Configura la variable de GitHub Actions REFRIO_API_URL (URL pública HTTPS del backend).');
const url=new URL(input);
if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)
  throw new Error('REFRIO_API_URL debe ser una URL HTTPS sin usuario, query ni fragmento.');
const base=url.href.replace(/\/+$/,'').replace(/\/api$/,'')+'/api';
writeFileSync('src/environments/environment.ts',
  `export const environment = {\n  production: true,\n  serverBasePath: ${JSON.stringify(base)}\n};\n`);
console.log('API de producción configurada:',base);
