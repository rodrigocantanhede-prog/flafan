// Cartão de compartilhamento de cada jogo (a "prévia" que aparece no WhatsApp, iMessage, Telegram etc.).
// Para cada jogo, cria j/<id>/index.html (com as etiquetas og:… que esses apps leem) e j/<id>/cartao.jpg (1200x630).
// Quem toca no link é levado na hora para o app, com a ficha do jogo aberta (?jogo=<id>).
// Só redesenha a imagem quando algo do jogo muda (placar, horário, canal…). Precisa do Chrome (no GitHub já vem instalado).
//   node scripts/cartoes.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const SITE = 'https://rubronegroplus.com';
const FUSO = 'America/Sao_Paulo';
const VERSAO_DESENHO = 3; // suba quando mudar o desenho, para redesenhar todos
const JANELA = { antes: 30, depois: 90 }; // dias: só jogos nessa faixa ganham cartão (o resto usa o link antigo)
const RAIZ = resolve('.');
const MOD = { 'futebol-masculino': 'Futebol', 'futebol-feminino': 'Futebol feminino', base: 'Base', basquete: 'Basquete', 'volei-feminino': 'Vôlei feminino', 'volei-masculino': 'Vôlei masculino', futsal: 'Futsal' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fDia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: FUSO });
const fHora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: FUSO });
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const pastaDoJogo = (id) => String(id).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
const sigla = (n) => String(n ?? '').replace(/\(.*?\)/g, '').trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-Z]/.test(p)).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';

export function infoDoJogo(j) {
  const flaCasa = j.mandante !== false;
  const jaDiz = { 'futebol-masculino': /./, base: /./, basquete: /nbb|basquete/i, 'volei-feminino': /superliga|v[oô]lei/i, 'volei-masculino': /superliga|v[oô]lei/i, 'futebol-feminino': /femin/i, futsal: /futsal/i }[j.modalidade];
  const comp = [MOD[j.modalidade] && !(jaDiz && jaDiz.test(j.competicao)) ? MOD[j.modalidade] : '', j.competicao, j.categoria && !String(j.competicao).includes(j.categoria) ? j.categoria : ''].filter(Boolean).join(' · ');
  const d = new Date(j.inicio);
  const dia = j.dias ? `Dia ${j.dias}` : maiuscula(fDia.format(d)).replace('-feira', '');
  const hora = j.semHora ? 'horário a definir' : fHora.format(d).replace(':00', 'h').replace(':', 'h');
  const placar = j.placar ? (flaCasa ? [j.placar.flamengo, j.placar.adversario] : [j.placar.adversario, j.placar.flamengo]) : null;
  const encerrado = j.status === 'encerrado';
  const casa = flaCasa ? 'Flamengo' : j.adversario, fora = flaCasa ? j.adversario : 'Flamengo';
  const titulo = placar ? `${casa} ${placar[0]} x ${placar[1]} ${fora}` : `${casa} x ${fora}`;
  const canal = j.transmissao?.length ? j.transmissao.join(', ') : '';
  const descr = placar
    ? `${encerrado ? 'Final' : 'Ao vivo'} · ${comp}${j.observacao ? ` · ${j.observacao}` : ''}`
    : `${dia}, ${j.semHora ? 'horário a definir' : `às ${hora}`} · ${comp}${canal ? ` · Onde assistir: ${canal}` : ''}`;
  return { flaCasa, comp, dia, hora, placar, encerrado, casa, fora, titulo, canal, descr };
}

function htmlCartao(j, escudoFla) {
  const i = infoDoJogo(j);
  const img = (url, nome) => url && existsSync(resolve(RAIZ, url))
    ? `<img src="${pathToFileURL(resolve(RAIZ, url)).href}">`
    : `<span class="sig">${esc(sigla(nome))}</span>`;
  const lado = (nome, fla) => `<div class="time"><div class="esc">${img(fla ? escudoFla : j.escudoAdv, nome)}</div><div class="nome">${esc(fla ? 'Flamengo' : nome)}</div></div>`;
  const meio = i.placar
    ? `<div class="placar">${i.placar[0]}<span>x</span>${i.placar[1]}</div><div class="sit ${i.encerrado ? '' : 'vivo'}">${i.encerrado ? 'Final' : 'Ao vivo'}</div>`
    : `<div class="hora">${esc(j.semHora ? 'A definir' : i.hora)}</div><div class="sit">${esc(i.dia)}</div>`;
  const rodape = [j.local ? `📍 ${j.local}` : '', !i.placar ? (i.canal ? `📺 ${i.canal}` : '📺 Onde assistir: no app') : (j.observacao ?? '')].filter(Boolean).map(esc).join('<i>·</i>');
  const fonte = (f, peso, estilo, nome) => `@font-face{font-family:${nome};src:url(${pathToFileURL(resolve(RAIZ, 'fonts', f)).href});font-weight:${peso};font-style:${estilo}}`;
  return `<!doctype html><meta charset="utf-8"><style>
${fonte('barlow-condensed-latin-800-italic.woff2', 800, 'italic', 'BC')}${fonte('barlow-condensed-latin-700-normal.woff2', 700, 'normal', 'BCN')}
${fonte('barlow-latin-500-normal.woff2', 500, 'normal', 'B')}${fonte('barlow-latin-600-normal.woff2', 600, 'normal', 'B')}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;color:#fff;font-family:B;font-weight:500;background:radial-gradient(90% 120% at 50% -10%,#8E0A0F 0%,#3a0608 40%,#0B0B0D 85%);display:flex;flex-direction:column;align-items:center;padding:44px 60px 0}
.comp{font-family:BCN;font-weight:700;font-size:34px;letter-spacing:1px;text-transform:uppercase;color:rgba(255,255,255,.78);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.jogo{flex:1;width:100%;display:grid;grid-template-columns:1fr 360px 1fr;align-items:center}
.time{display:flex;flex-direction:column;align-items:center;gap:18px}
.esc{width:190px;height:190px;border-radius:50%;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);display:grid;place-items:center}
.esc img{width:128px;height:128px;object-fit:contain}
.sig{font-family:BC;font-style:italic;font-weight:800;font-size:72px}
.nome{font-family:BC;font-style:italic;font-weight:800;font-size:46px;text-transform:uppercase;text-align:center;line-height:1;max-width:340px}
.meio{text-align:center}
.hora,.placar{font-family:BC;font-style:italic;font-weight:800;font-size:120px;line-height:1}
.placar span{font-size:64px;margin:0 22px;color:rgba(255,255,255,.55);vertical-align:middle}
.sit{font-family:B;font-weight:600;font-size:32px;color:rgba(255,255,255,.85);margin-top:8px}
.sit.vivo{color:#ff5a5f}
.rod{width:calc(100% + 120px);background:rgba(0,0,0,.45);border-top:1px solid rgba(255,255,255,.12);display:flex;align-items:center;justify-content:space-between;gap:24px;padding:22px 60px;font-size:28px}
.info{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:rgba(255,255,255,.9)}
.info i{font-style:normal;margin:0 14px;color:rgba(255,255,255,.4)}
.marca{display:flex;align-items:center;gap:12px;flex:none;font-family:BC;font-style:italic;font-weight:800;font-size:34px;text-transform:uppercase}
.marca img{width:52px;height:52px;border-radius:12px}
</style><body>
<div class="comp">${esc(i.comp)}</div>
<div class="jogo">${lado(i.casa, i.flaCasa)}<div class="meio">${meio}</div>${lado(i.fora, !i.flaCasa)}</div>
<div class="rod"><div class="info">${rodape}</div><div class="marca"><img src="${pathToFileURL(resolve(RAIZ, 'marca/rubronegro-icone-1024.png')).href}">RubroNegro+</div></div>`;
}

function paginaDoJogo(j, pasta, hash) {
  const i = infoDoJogo(j);
  const destino = `/?jogo=${encodeURIComponent(j.id)}`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="rn-hash" content="${hash}">
  <title>${esc(i.titulo)} | RubroNegro+</title>
  <meta name="description" content="${esc(i.descr)}">
  <meta name="robots" content="noindex">
  <link rel="canonical" href="${SITE}${destino}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="RubroNegro+">
  <meta property="og:title" content="${esc(i.titulo)}">
  <meta property="og:description" content="${esc(i.descr)}">
  <meta property="og:url" content="${SITE}/j/${pasta}/">
  <meta property="og:image" content="${SITE}/j/${pasta}/cartao.jpg?v=${hash.slice(0, 8)}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:locale" content="pt_BR">
  <meta name="twitter:card" content="summary_large_image">
  <meta http-equiv="refresh" content="0; url=${destino}">
  <script>location.replace(${JSON.stringify(destino)});</script>
</head>
<body style="background:#0B0B0D;color:#fff;font-family:system-ui,sans-serif;padding:24px">
  <p><a href="${destino}" style="color:#fff">${esc(i.titulo)} — abrir no RubroNegro+</a></p>
</body>
</html>
`;
}

async function abrirNavegador() {
  const caminhos = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/opt/pw-browsers/chromium'].filter(Boolean);
  let pw;
  try { pw = await import('playwright-core'); } catch { pw = createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: [process.env.NODE_PATH ?? '', '/usr/local/lib/node_modules', '/usr/lib/node_modules'] })); }
  const chromium = pw.chromium ?? pw.default.chromium;
  for (const c of caminhos) {
    if (!existsSync(c)) continue;
    try { return await chromium.launch({ executablePath: c, args: ['--no-sandbox'] }); } catch {}
  }
  return chromium.launch();
}

export async function montarCartoes(dados, agora = Date.now(), log = console.log) {
  const jogos = (dados.jogos ?? []).filter((j) => j.tipo !== 'evento' && j.adversario && j.status !== 'cancelado'
    && new Date(j.inicio).getTime() > agora - JANELA.antes * 86400e3 && new Date(j.inicio).getTime() < agora + JANELA.depois * 86400e3);
  mkdirSync('j', { recursive: true });
  const ficam = new Set();
  let nav, pagina, feitos = 0;
  for (const j of jogos) {
    const pasta = pastaDoJogo(j.id);
    if (!pasta) continue;
    ficam.add(pasta);
    const html = htmlCartao(j, dados.escudoFlamengo ?? 'escudos/flamengo.png');
    const hash = createHash('sha1').update(`${VERSAO_DESENHO}|${html.replaceAll(pathToFileURL(RAIZ).href, '')}|${paginaDoJogo(j, pasta, '')}`).digest('hex');
    const arqPag = `j/${pasta}/index.html`;
    if (existsSync(arqPag) && existsSync(`j/${pasta}/cartao.jpg`) && readFileSync(arqPag, 'utf8').includes(`content="${hash}"`)) continue;
    if (!nav) { nav = await abrirNavegador(); pagina = await nav.newPage({ viewport: { width: 1200, height: 630 } }); }
    mkdirSync(`j/${pasta}`, { recursive: true });
    writeFileSync('j/.desenho.html', html);
    await pagina.goto(pathToFileURL(resolve('j/.desenho.html')).href);
    await pagina.evaluate(() => document.fonts.ready);
    await pagina.waitForTimeout(150);
    await pagina.screenshot({ path: `j/${pasta}/cartao.jpg`, type: 'jpeg', quality: 86 });
    writeFileSync(arqPag, paginaDoJogo(j, pasta, hash));
    feitos++;
  }
  if (nav) await nav.close();
  rmSync('j/.desenho.html', { force: true });
  // apaga cartões de jogos que saíram da janela
  let apagados = 0;
  for (const p of readdirSync('j', { withFileTypes: true })) if (p.isDirectory() && !ficam.has(p.name)) { rmSync(`j/${p.name}`, { recursive: true, force: true }); apagados++; }
  log(`[cartoes] ${ficam.size} jogos com cartão; ${feitos} redesenhados; ${apagados} apagados.`);
  return ficam;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arq = 'data/jogos.json';
  const dados = JSON.parse(readFileSync(arq, 'utf8'));
  const ficam = await montarCartoes(dados);
  // marca no jogos.json quais jogos têm cartão (o app usa o link /j/<id>/ ao compartilhar)
  let mudou = false;
  for (const j of dados.jogos ?? []) {
    const c = ficam.has(pastaDoJogo(j.id)) ? `j/${pastaDoJogo(j.id)}/` : undefined;
    if (j.cartao !== c) { if (c) j.cartao = c; else delete j.cartao; mudou = true; }
  }
  if (mudou) writeFileSync(arq, JSON.stringify(dados, null, 1) + '\n');
}
