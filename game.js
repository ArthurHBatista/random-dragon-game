// ============================================================
// METAL DRAGON - Edição 16-Bit Alta Densidade (640x300 -> 1280x600)
// Biomas: Cidadela Rúnica, Fortaleza Dracônica e Monte Vulcânico
// ============================================================

const canvas = document.getElementById("tela-jogo");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const LARGURA_TELA = 640;
const ALTURA_TELA = 300;
const ESCALA_PIXEL = 2;

const vidasTexto = document.getElementById("vidas-texto");
const faseTexto = document.getElementById("fase-texto");
const comboTexto = document.getElementById("combo-texto");
const pontosTexto = document.getElementById("pontos-texto");
const errosRitmoTexto = document.getElementById("erros-ritmo-texto");
const feedbackBanner = document.getElementById("feedback-banner");
const telaInicio = document.getElementById("tela-inicio");
const telaFim = document.getElementById("tela-fim");
const tituloFim = document.getElementById("titulo-fim");
const mensagemFim = document.getElementById("mensagem-fim");
const resumoPontos = document.getElementById("resumo-pontos");
const marcadorRitmo = document.getElementById("marcador-ritmo");
const zonaAlvo = document.getElementById("zona-alvo");

const botaoComecar = document.getElementById("botao-comecar");
const botaoReiniciar = document.getElementById("botao-reiniciar");
const botaoTema = document.getElementById("botao-tema");
const btnEsq = document.getElementById("btn-esq");
const btnDir = document.getElementById("btn-dir");
const btnPular = document.getElementById("btn-pular");
const btnDash = document.getElementById("btn-dash");
const btnAtacar = document.getElementById("btn-atacar");

const prefereMenosAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const TOTAL_FASES = 6;
const PONTOS_MAXIMOS = 4000;
const CHAO_Y = 258;
const GRAVIDADE = 0.38;
const FORCA_PULO = -8.2;

let estadoJogo = "inicio";
let faseAtual = 1;
let vidas = 3;
let pontos = 0;
let combo = 0;
let errosRitmoSeguidos = 0;
let tempoInicioPartida = 0;
let frameContador = 0;
let tremorTela = 0;
let timerFeedback = null;

let cameraX = 0;
let larguraFaseAtual = 2000;

let posicaoRitmo = 0;
let direcaoRitmo = 1;
let velocidadeRitmo = 1.3;

const teclas = { esquerda: false, direita: false };

const dragao = {
  x: 32,
  y: CHAO_Y - 40,
  largura: 44,
  altura: 40,
  vx: 0,
  vy: 0,
  direcao: 1,
  noChao: true,
  invulneravel: 0,
  dashTempo: 0,
  dashRecarga: 0,
  atacandoTempo: 0
};

let plataformas = [];
let guerreiros = [];
let cristais = [];
let projeteisDragao = [];
let projeteisInimigos = [];
let particulas = [];
let bauTesouro = { x: 1800, y: CHAO_Y - 28, largura: 30, altura: 28 };

// ============================================================
// ÁUDIO CHIPTUNE / METAL SINTETIZADO OFFLINE
// ============================================================
let audioCtx = null;

function tocarSom(freq, tipo, duracao, vol = 0.1) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duracao);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duracao);
  } catch (e) {}
}

function somPulo() { tocarSom(290, "square", 0.11); }
function somDash() { tocarSom(440, "sawtooth", 0.12, 0.12); }
function somCristal() { tocarSom(580, "sine", 0.1, 0.11); }
function somFogo() {
  tocarSom(115, "sawtooth", 0.16, 0.15);
  setTimeout(() => tocarSom(230, "square", 0.18, 0.12), 50);
}
function somHitInimigo() { tocarSom(88, "square", 0.15, 0.16); }
function somErro() { tocarSom(72, "triangle", 0.25, 0.18); }
function somVitoria() {
  tocarSom(330, "square", 0.1);
  setTimeout(() => tocarSom(440, "square", 0.1), 100);
  setTimeout(() => tocarSom(660, "square", 0.24), 200);
}

// ============================================================
// FEEDBACK E PAINEL HUD
// ============================================================
function mostrarFeedback(texto, tipo) {
  feedbackBanner.textContent = texto;
  feedbackBanner.className = "feedback-banner " + (tipo === "acerto" ? "feedback-acerto" : "feedback-erro");
  if (timerFeedback) clearTimeout(timerFeedback);
  timerFeedback = setTimeout(() => feedbackBanner.classList.add("oculto"), 2200);
}

function obterNomeBioma(num) {
  if (num <= 2) return "Cidadela Rúnica";
  if (num <= 4) return "Fortaleza Dracônica";
  return "Monte Vulcânico";
}

function atualizarPainel() {
  const progresso = Math.min(100, Math.max(0, Math.round((dragao.x / (larguraFaseAtual - 110)) * 100)));
  vidasTexto.textContent = vidas > 0 ? "❤️".repeat(vidas) : "💀";
  faseTexto.textContent = `${faseAtual}/6 • ${obterNomeBioma(faseAtual)} (${progresso}%)`;
  comboTexto.textContent = `${combo}x`;
  pontosTexto.textContent = pontos;
  errosRitmoTexto.textContent = `Erros seguidos: ${errosRitmoSeguidos}/3`;
}

function criarParticulas(x, y, cor, quantidade = 12) {
  if (prefereMenosAnimacao) return;
  for (let i = 0; i < quantidade; i++) {
    particulas.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 4.2,
      vy: (Math.random() - 0.85) * 3.8,
      vida: 20 + Math.floor(Math.random() * 16),
      cor,
      tamanho: Math.random() > 0.4 ? 2 : 1
    });
  }
}

// ============================================================
// GERADOR DAS 6 FASES LONGAS (1800px A 2800px)
// ============================================================
function carregarFase(num) {
  dragao.x = 32;
  dragao.y = CHAO_Y - dragao.altura;
  dragao.vx = 0;
  dragao.vy = 0;
  dragao.direcao = 1;
  dragao.noChao = true;
  dragao.invulneravel = 45;
  dragao.dashTempo = 0;
  cameraX = 0;

  projeteisDragao = [];
  projeteisInimigos = [];
  particulas = [];
  plataformas = [];
  guerreiros = [];
  cristais = [];

  velocidadeRitmo = 1.2 + num * 0.16;
  const larguraZona = Math.max(18, 28 - num * 1.4);
  zonaAlvo.style.left = (50 - larguraZona / 2) + "%";
  zonaAlvo.style.width = larguraZona + "%";

  const totalTrechos = 6 + num;
  let cursorX = 0;

  plataformas.push({ x: 0, y: CHAO_Y, w: 230, h: ALTURA_TELA - CHAO_Y, baseX: 0, baseY: CHAO_Y, dir: 1 });
  cursorX = 230;

  for (let t = 1; t <= totalTrechos; t++) {
    const buraco = 36 + ((t + num) % 3) * 10;
    cursorX += buraco;

    const ehMovelX = (t % 3 === 0 && num >= 2);
    const ehMovelY = (t % 4 === 0 && num >= 3);
    const larguraPlat = ehMovelX || ehMovelY ? 96 : 155 + ((t * 29) % 85);
    const desnivel = ((t % 3) - 1) * 20;
    const platY = Math.min(CHAO_Y, Math.max(180, CHAO_Y + desnivel));

    const plat = {
      x: cursorX,
      y: platY,
      w: larguraPlat,
      h: ehMovelX || ehMovelY ? 18 : ALTURA_TELA - platY,
      baseX: cursorX,
      baseY: platY,
      dir: t % 2 === 0 ? 1 : -1,
      movelX: ehMovelX ? 38 : 0,
      movelY: ehMovelY ? 24 : 0,
      vel: 0.65 + num * 0.09
    };
    plataformas.push(plat);

    cristais.push({
      x: plat.x + Math.round(plat.w * 0.32),
      y: plat.y - 34,
      coletado: false
    });
    if (plat.w > 165) {
      cristais.push({
        x: plat.x + Math.round(plat.w * 0.68),
        y: plat.y - 42,
        coletado: false
      });
    }

    if (!ehMovelX && !ehMovelY && plat.w >= 145) {
      let tipo = "soldado";
      let vidaInimigo = 1;

      if (num >= 2 && t % 2 === 0) {
        tipo = "arqueiro";
        vidaInimigo = num >= 5 ? 2 : 1;
      }
      if (num >= 3 && t % 3 === 0) {
        tipo = "escudeiro";
        vidaInimigo = num >= 5 ? 3 : 2;
      }

      guerreiros.push({
        tipo,
        x: plat.x + Math.round(plat.w * 0.55),
        y: plat.y - 32,
        w: 24,
        h: 32,
        minX: plat.x + 12,
        maxX: plat.x + plat.w - 36,
        dir: -1,
        vida: vidaInimigo,
        maxVida: vidaInimigo,
        vivo: true,
        recargaTiro: 65 + (t * 15) % 45,
        piscarDano: 0
      });
    }

    cursorX += larguraPlat + (ehMovelX ? 38 : 0);
  }

  cursorX += 36;
  const platFinal = {
    x: cursorX,
    y: CHAO_Y - 12,
    w: 220,
    h: ALTURA_TELA - (CHAO_Y - 12),
    baseX: cursorX,
    baseY: CHAO_Y - 12,
    dir: 1
  };
  plataformas.push(platFinal);

  guerreiros.push({
    tipo: num >= 3 ? "escudeiro" : "soldado",
    x: platFinal.x + 70,
    y: platFinal.y - 32,
    w: 24,
    h: 32,
    minX: platFinal.x + 20,
    maxX: platFinal.x + 130,
    dir: -1,
    vida: num >= 4 ? 3 : 2,
    maxVida: num >= 4 ? 3 : 2,
    vivo: true,
    recargaTiro: 80,
    piscarDano: 0
  });

  bauTesouro = {
    x: platFinal.x + platFinal.w - 46,
    y: platFinal.y - 28,
    largura: 30,
    altura: 28
  };

  larguraFaseAtual = platFinal.x + platFinal.w + 24;
  atualizarPainel();
}

// ============================================================
// AÇÕES DO JOGADOR
// ============================================================
function acionarPulo() {
  if (estadoJogo !== "jogando") return;
  if (dragao.noChao) {
    dragao.vy = FORCA_PULO;
    dragao.noChao = false;
    somPulo();
    criarParticulas(dragao.x + 18, dragao.y + 40, "#4ade80", 9);
  }
}

function acionarDash() {
  if (estadoJogo !== "jogando") return;
  if (dragao.dashRecarga <= 0 && dragao.dashTempo <= 0) {
    dragao.dashTempo = 13;
    dragao.dashRecarga = 42;
    dragao.invulneravel = Math.max(dragao.invulneravel, 18);
    somDash();
    criarParticulas(dragao.x + 18, dragao.y + 20, "#2dd4bf", 14);
  }
}

function acionarAtaqueRitmo() {
  if (estadoJogo !== "jogando") return;

  const larguraZona = Math.max(18, 28 - faseAtual * 1.4);
  const inicioZona = 50 - larguraZona / 2;
  const fimZona = 50 + larguraZona / 2;

  if (posicaoRitmo >= inicioZona && posicaoRitmo <= fimZona) {
    errosRitmoSeguidos = 0;
    combo++;
    dragao.atacandoTempo = 16;
    somFogo();

    const critico = Math.abs(posicaoRitmo - 50) <= 5 || combo >= 3;
    const dano = critico ? 2 : 1;

    projeteisDragao.push({
      x: dragao.direcao === 1 ? dragao.x + dragao.largura : dragao.x - 22,
      y: dragao.y + 11,
      w: critico ? 26 : 17,
      h: critico ? 14 : 9,
      vx: dragao.direcao * (critico ? 6.8 : 5.5),
      dano,
      critico
    });

    pontos += critico ? 80 : 40;
    criarParticulas(dragao.x + 22, dragao.y + 16, critico ? "#2dd4bf" : "#f97316", 11);
    mostrarFeedback(
      critico ? `🔥 SOLO DRACÔNICO (${combo}x)! Rajada crítica!` : `🎸 No ritmo! (${combo}x Combo)`,
      "acerto"
    );
  } else {
    combo = 0;
    errosRitmoSeguidos++;
    somErro();
    if (errosRitmoSeguidos >= 3) {
      errosRitmoSeguidos = 0;
      perderVida("🎸 Errou o ritmo 3 vezes seguidas! Perdeu 1 coração.");
    } else {
      mostrarFeedback(`⚠️ Fora da batida! (${errosRitmoSeguidos}/3 erros seguidos)`, "erro");
    }
  }
  atualizarPainel();
}

function perderVida(motivo) {
  vidas--;
  combo = 0;
  tremorTela = prefereMenosAnimacao ? 0 : 12;
  somErro();
  atualizarPainel();

  if (vidas <= 0) {
    finalizarJogo(false, motivo + " Seus corações acabaram!");
  } else {
    mostrarFeedback(motivo, "erro");
    carregarFase(faseAtual);
  }
}

function iniciarJogo() {
  faseAtual = 1;
  vidas = 3;
  pontos = 0;
  combo = 0;
  errosRitmoSeguidos = 0;
  tempoInicioPartida = Date.now();
  estadoJogo = "jogando";

  telaInicio.classList.add("oculto");
  telaFim.classList.add("oculto");
  feedbackBanner.classList.add("oculto");

  carregarFase(faseAtual);
  notificarAlturaPortal();
}

function finalizarJogo(venceu, texto) {
  estadoJogo = "fim";
  const tempoTotalMs = Date.now() - tempoInicioPartida;

  if (venceu) {
    pontos += vidas * 150;
    somVitoria();
    tituloFim.textContent = "🏆 TESOURO DO DRAGÃO CONQUISTADO! 🤘";
  } else {
    tituloFim.textContent = "💀 FIM DO SHOW!";
  }

  mensagemFim.textContent = texto;
  resumoPontos.textContent = `Pontuação final: ${pontos} / ${PONTOS_MAXIMOS} pts`;
  telaFim.classList.remove("oculto");
  atualizarPainel();

  window.parent.postMessage(
    {
      type: "vrgame:finish",
      score: Math.min(pontos, PONTOS_MAXIMOS),
      maxScore: PONTOS_MAXIMOS,
      timeMs: tempoTotalMs,
      detail: { jogo: "metal-dragon" }
    },
    "*"
  );
  notificarAlturaPortal();
}

// ============================================================
// FÍSICA E ATUALIZAÇÃO
// ============================================================
function colide(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function atualizar() {
  frameContador++;
  if (tremorTela > 0) tremorTela--;
  if (estadoJogo !== "jogando") return;

  const fatorRitmo = prefereMenosAnimacao ? 0.75 : 1;
  posicaoRitmo += direcaoRitmo * velocidadeRitmo * fatorRitmo;
  if (posicaoRitmo >= 97) { posicaoRitmo = 97; direcaoRitmo = -1; }
  if (posicaoRitmo <= 0) { posicaoRitmo = 0; direcaoRitmo = 1; }
  marcadorRitmo.style.left = posicaoRitmo + "%";

  for (const p of plataformas) {
    p.deltaX = 0;
    p.deltaY = 0;
    if (p.movelX) {
      const antX = p.x;
      p.x += p.dir * p.vel;
      if (p.x > p.baseX + p.movelX || p.x < p.baseX - p.movelX) p.dir *= -1;
      p.deltaX = p.x - antX;
    }
    if (p.movelY) {
      const antY = p.y;
      p.y += p.dir * p.vel;
      if (p.y > p.baseY + p.movelY || p.y < p.baseY - p.movelY) p.dir *= -1;
      p.deltaY = p.y - antY;
    }
  }

  if (dragao.invulneravel > 0) dragao.invulneravel--;
  if (dragao.dashRecarga > 0) dragao.dashRecarga--;
  if (dragao.atacandoTempo > 0) dragao.atacandoTempo--;

  if (dragao.dashTempo > 0) {
    dragao.dashTempo--;
    dragao.vx = dragao.direcao * 6.5;
    dragao.vy = 0;
  } else {
    if (teclas.esquerda) {
      dragao.vx = -3.0;
      dragao.direcao = -1;
    } else if (teclas.direita) {
      dragao.vx = 3.0;
      dragao.direcao = 1;
    } else {
      dragao.vx = 0;
    }
    dragao.vy += GRAVIDADE;
  }

  dragao.x += dragao.vx;
  dragao.y += dragao.vy;

  if (dragao.x < 0) dragao.x = 0;
  if (dragao.x + dragao.largura > larguraFaseAtual) dragao.x = larguraFaseAtual - dragao.largura;

  const alvoCam = dragao.x - LARGURA_TELA * 0.32;
  cameraX += (alvoCam - cameraX) * 0.14;
  cameraX = Math.max(0, Math.min(larguraFaseAtual - LARGURA_TELA, cameraX));

  dragao.noChao = false;

  for (const p of plataformas) {
    const pesAntes = dragao.y + dragao.altura - dragao.vy;
    if (
      dragao.x + dragao.largura - 7 > p.x &&
      dragao.x + 7 < p.x + p.w &&
      pesAntes <= p.y + 8 &&
      dragao.y + dragao.altura >= p.y
    ) {
      dragao.y = p.y - dragao.altura;
      dragao.vy = 0;
      dragao.noChao = true;
      dragao.x += p.deltaX || 0;
    }
  }

  if (dragao.y > ALTURA_TELA - 20) {
    perderVida("🌋 Caiu no abismo de lava! Pule com firmeza entre as plataformas.");
    return;
  }

  const caixaDragao = { x: dragao.x + 6, y: dragao.y + 5, w: dragao.largura - 12, h: dragao.altura - 7 };

  for (const c of cristais) {
    if (!c.coletado && colide(caixaDragao, { x: c.x, y: c.y, w: 10, h: 14 })) {
      c.coletado = true;
      pontos += 25;
      somCristal();
      criarParticulas(c.x + 5, c.y + 7, "#2dd4bf", 10);
    }
  }

  for (let i = projeteisDragao.length - 1; i >= 0; i--) {
    const f = projeteisDragao[i];
    f.x += f.vx;
    let atingiu = false;

    for (const g of guerreiros) {
      if (!g.vivo) continue;
      if (colide(f, g)) {
        atingiu = true;
        g.vida -= f.dano;
        g.piscarDano = 8;
        somHitInimigo();
        criarParticulas(g.x + 12, g.y + 16, "#f97316", 14);

        if (g.vida <= 0) {
          g.vivo = false;
          pontos += 120;
          tremorTela = prefereMenosAnimacao ? 0 : 6;
          mostrarFeedback("⚔️ Guardião derrotado! +120 pts", "acerto");
        } else {
          mostrarFeedback("🛡️ Armadura rachada! Acerte mais um fogo no ritmo!", "acerto");
        }
        break;
      }
    }

    if (atingiu || f.x < cameraX - 40 || f.x > cameraX + LARGURA_TELA + 40) {
      projeteisDragao.splice(i, 1);
    }
  }

  for (const g of guerreiros) {
    if (!g.vivo) continue;
    if (g.piscarDano > 0) g.piscarDano--;

    g.x += g.dir * (g.tipo === "escudeiro" ? 0.55 : 0.92);
    if (g.x <= g.minX) { g.x = g.minX; g.dir = 1; }
    if (g.x >= g.maxX) { g.x = g.maxX; g.dir = -1; }

    if (g.tipo === "arqueiro" && Math.abs(g.x - dragao.x) < 330) {
      g.recargaTiro--;
      if (g.recargaTiro <= 0) {
        g.recargaTiro = 110;
        const dirTiro = dragao.x < g.x ? -1 : 1;
        projeteisInimigos.push({
          x: g.x + (dirTiro === 1 ? g.w : -11),
          y: g.y + 14,
          w: 11,
          h: 4,
          vx: dirTiro * 3.1
        });
      }
    }

    if (dragao.invulneravel <= 0 && dragao.dashTempo <= 0 && colide(caixaDragao, g)) {
      perderVida("🛡️ Encostou no guardião! Use fogo no ritmo ou Dash (Shift).");
      return;
    }
  }

  for (let i = projeteisInimigos.length - 1; i >= 0; i--) {
    const fl = projeteisInimigos[i];
    fl.x += fl.vx;

    if (dragao.invulneravel <= 0 && dragao.dashTempo <= 0 && colide(caixaDragao, fl)) {
      projeteisInimigos.splice(i, 1);
      perderVida("🏹 Atingido por flecha sombria! Pule ou use Dash (Shift).");
      return;
    }

    if (fl.x < cameraX - 50 || fl.x > cameraX + LARGURA_TELA + 50) {
      projeteisInimigos.splice(i, 1);
    }
  }

  for (let i = particulas.length - 1; i >= 0; i--) {
    const pt = particulas[i];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.14;
    pt.vida--;
    if (pt.vida <= 0) particulas.splice(i, 1);
  }

  atualizarPainel();

  const caixaBau = { x: bauTesouro.x, y: bauTesouro.y, w: bauTesouro.largura, h: bauTesouro.altura };
  if (colide(caixaDragao, caixaBau)) {
    pontos += 150;
    if (faseAtual < TOTAL_FASES) {
      somVitoria();
      faseAtual++;
      mostrarFeedback(`🎸 ${obterNomeBioma(faseAtual - 1)} concluída! Entrando em: ${obterNomeBioma(faseAtual)}!`, "acerto");
      carregarFase(faseAtual);
    } else {
      finalizarJogo(
        true,
        "Você conquistou a Cidadela Rúnica, a Fortaleza Dracônica e o Monte Vulcânico!"
      );
    }
  }
}

// ============================================================
// RENDERIZAÇÃO 16-BIT DE ALTA DENSIDADE (3 BIOMAS + DRAGÃO DETALHADO)
// ============================================================
function px(x, y, w, h, cor) {
  ctx.fillStyle = cor;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function desenharBiomaCidadelaRunica() {
  px(0, 0, LARGURA_TELA, 95, "#191538");
  px(0, 95, LARGURA_TELA, 95, "#26204f");
  px(0, 190, LARGURA_TELA, 110, "#342c66");

  const offNuvem = Math.round(cameraX * 0.08) % 320;
  for (let n = -320; n < LARGURA_TELA + 320; n += 320) {
    const nx = n - offNuvem;
    px(nx + 20, 26, 90, 14, "#3b3373");
    px(nx + 35, 20, 60, 8, "#4c438f");
    px(nx + 180, 48, 110, 16, "#3b3373");
    px(nx + 200, 42, 70, 8, "#4c438f");
  }

  const offMont = Math.round(cameraX * 0.2) % 320;
  ctx.fillStyle = "#221c47";
  for (let m = -320; m < LARGURA_TELA + 320; m += 320) {
    const mx = m - offMont;
    ctx.beginPath();
    ctx.moveTo(mx, 260);
    ctx.lineTo(mx + 95, 110);
    ctx.lineTo(mx + 190, 260);
    ctx.moveTo(mx + 140, 260);
    ctx.lineTo(mx + 245, 92);
    ctx.lineTo(mx + 340, 260);
    ctx.fill();
  }

  const offCastelo = Math.round(cameraX * 0.45) % 420;
  for (let c = -420; c < LARGURA_TELA + 420; c += 420) {
    const cx = c - offCastelo;
    px(cx + 60, 88, 54, 172, "#1c1836");
    px(cx + 63, 92, 48, 168, "#2b2552");
    ctx.fillStyle = "#16122b";
    ctx.beginPath();
    ctx.moveTo(cx + 56, 88);
    ctx.lineTo(cx + 87, 34);
    ctx.lineTo(cx + 118, 88);
    ctx.fill();

    px(cx + 72, 108, 8, 18, "#f97316");
    px(cx + 94, 108, 8, 18, "#f97316");
    px(cx + 82, 142, 10, 2, "#ef4444");
    px(cx + 86, 138, 2, 14, "#fb923c");
    px(cx + 80, 148, 14, 2, "#ef4444");
    px(cx + 83, 155, 8, 2, "#fb923c");

    px(cx + 230, 132, 42, 128, "#231e42");
    ctx.fillStyle = "#16122b";
    ctx.beginPath();
    ctx.moveTo(cx + 226, 132);
    ctx.lineTo(cx + 251, 86);
    ctx.lineTo(cx + 276, 132);
    ctx.fill();
    px(cx + 247, 152, 8, 16, "#ef4444");
    px(cx + 249, 155, 4, 10, "#fde047");
  }
}

function desenharBiomaFortalezaDraconica() {
  px(0, 0, LARGURA_TELA, 100, "#1c1f26");
  px(0, 100, LARGURA_TELA, 100, "#2b303a");
  px(0, 200, LARGURA_TELA, 100, "#3b4250");

  const offPico = Math.round(cameraX * 0.22) % 360;
  ctx.fillStyle = "#232730";
  for (let p = -360; p < LARGURA_TELA + 360; p += 360) {
    const px0 = p - offPico;
    ctx.beginPath();
    ctx.moveTo(px0, 260);
    ctx.lineTo(px0 + 80, 74);
    ctx.lineTo(px0 + 170, 260);
    ctx.moveTo(px0 + 150, 260);
    ctx.lineTo(px0 + 260, 62);
    ctx.lineTo(px0 + 360, 260);
    ctx.fill();
  }

  const offFort = Math.round(cameraX * 0.45) % 480;
  for (let f = -480; f < LARGURA_TELA + 480; f += 480) {
    const fx = f - offFort;

    px(fx + 50, 110, 160, 150, "#1f232b");
    px(fx + 54, 114, 152, 146, "#2e3440");

    px(fx + 108, 165, 44, 95, "#0f1115");
    px(fx + 114, 172, 32, 88, "#ea580c");
    px(fx + 120, 180, 20, 80, "#facc15");

    px(fx + 102, 122, 56, 36, "#94a3b8");
    px(fx + 106, 126, 48, 28, "#cbd5e1");
    px(fx + 86, 110, 18, 12, "#64748b");
    px(fx + 156, 110, 18, 12, "#64748b");
    px(fx + 112, 136, 10, 8, "#0f1115");
    px(fx + 114, 138, 6, 4, "#f97316");
    px(fx + 138, 136, 10, 8, "#0f1115");
    px(fx + 140, 138, 6, 4, "#f97316");
    px(fx + 110, 158, 6, 10, "#e2e8f0");
    px(fx + 127, 158, 6, 12, "#e2e8f0");
    px(fx + 144, 158, 6, 10, "#e2e8f0");

    px(fx + 66, 130, 18, 48, "#7f1d1d");
    px(fx + 68, 132, 14, 42, "#b91c1c");
    px(fx + 73, 144, 4, 14, "#f97316");

    px(fx + 176, 130, 18, 48, "#7f1d1d");
    px(fx + 178, 132, 14, 42, "#b91c1c");
    px(fx + 183, 144, 4, 14, "#f97316");

    const fluxo = Math.floor(frameContador / 4) % 4;
    px(fx + 260, 145, 28, 115, "#64748b");
    px(fx + 264, 145, 20, 115, "#cbd5e1");
    for (let wy = 148 + fluxo; wy < 255; wy += 12) {
      px(fx + 267, wy, 4, 6, "#f8fafc");
      px(fx + 275, wy + 3, 4, 6, "#94a3b8");
    }
  }
}

function desenharBiomaMonteVulcanico() {
  px(0, 0, LARGURA_TELA, 90, "#240808");
  px(0, 90, LARGURA_TELA, 95, "#45100c");
  px(0, 185, LARGURA_TELA, 115, "#691911");

  const vx = 210 - Math.round(cameraX * 0.06);
  ctx.fillStyle = "#1c0707";
  ctx.beginPath();
  ctx.moveTo(vx - 170, 265);
  ctx.lineTo(vx - 26, 62);
  ctx.lineTo(vx + 26, 62);
  ctx.lineTo(vx + 170, 265);
  ctx.fill();

  px(vx - 24, 56, 48, 10, "#ea580c");
  px(vx - 16, 52, 32, 8, "#facc15");
  const faisca = Math.floor(frameContador / 6) % 6;
  px(vx - 10, 38 - faisca, 4, 6, "#f97316");
  px(vx + 6, 32 - faisca, 4, 8, "#fde047");
  px(vx - 2, 26 - faisca, 5, 7, "#ef4444");

  px(vx - 6, 66, 8, 35, "#f97316");
  px(vx - 14, 101, 10, 40, "#ea580c");
  px(vx - 24, 141, 12, 55, "#f97316");
  px(vx + 4, 72, 6, 45, "#fb923c");
  px(vx + 12, 117, 8, 50, "#ea580c");

  const offRuina = Math.round(cameraX * 0.4) % 440;
  for (let r = -440; r < LARGURA_TELA + 440; r += 440) {
    const rx = r - offRuina;
    px(rx + 60, 128, 32, 132, "#140505");
    px(rx + 98, 102, 40, 158, "#0f0303");
    px(rx + 144, 142, 28, 118, "#140505");
    px(rx + 112, 120, 12, 22, "#ea580c");
    px(rx + 115, 124, 6, 14, "#facc15");
  }
}

function desenharCenarioParallax() {
  if (faseAtual <= 2) desenharBiomaCidadelaRunica();
  else if (faseAtual <= 4) desenharBiomaFortalezaDraconica();
  else desenharBiomaMonteVulcanico();
}

function desenharPlataformas() {
  let corBase = "#2e1a47";
  let corTopo1 = "#34d399";
  let corTopo2 = "#0d9488";
  let corTijolo = "#432566";

  if (faseAtual >= 3 && faseAtual <= 4) {
    corBase = "#272b36";
    corTopo1 = "#94a3b8";
    corTopo2 = "#475569";
    corTijolo = "#363c4a";
  } else if (faseAtual >= 5) {
    corBase = "#1f0909";
    corTopo1 = "#f97316";
    corTopo2 = "#b91c1c";
    corTijolo = "#381010";
  }

  for (const p of plataformas) {
    if (p.x + p.w < cameraX - 24 || p.x > cameraX + LARGURA_TELA + 24) continue;

    px(p.x - 1, p.y - 1, p.w + 2, p.h + 2, "#09040f");
    px(p.x, p.y, p.w, p.h, corBase);
    px(p.x, p.y, p.w, 4, corTopo1);
    px(p.x, p.y + 4, p.w, 3, corTopo2);

    for (let tx = p.x + 6; tx < p.x + p.w - 14; tx += 20) {
      px(tx, p.y + 11, 14, 6, corTijolo);
      px(tx, p.y + 11, 14, 1, corTopo1);
      if (p.h > 26) {
        px(tx + 7, p.y + 21, 14, 6, "#12081c");
      }
    }
  }
}

function desenharDragao() {
  if (dragao.invulneravel > 0 && Math.floor(dragao.invulneravel / 3) % 2 === 0) return;

  ctx.save();
  const cx = Math.round(dragao.x + dragao.largura / 2);
  const cy = Math.round(dragao.y);
  ctx.translate(cx, cy);
  ctx.scale(dragao.direcao, 1);

  if (dragao.dashTempo > 0) {
    px(-30, 4, 20, 30, "rgba(45, 212, 191, 0.45)");
  }

  const onda = Math.floor(frameContador / 5) % 2;

  // Contorno escuro
  px(-30, 14 + onda, 16, 12, "#160b29");
  px(-18, 12, 26, 22, "#160b29");
  px(-4, 0, 23, 17, "#160b29");

  // Cauda serpentina roxa/bronze
  px(-29, 15 + onda, 13, 8, "#581c87");
  px(-28, 17 + onda, 9, 3, "#ea580c");
  px(-27, 17 + onda, 5, 1, "#fde047");
  px(-20, 18, 8, 9, "#2dd4bf");
  px(-19, 19, 5, 5, "#bef264");

  // Corpo com escamas texturizadas (dithering ciano, menta e lima)
  px(-16, 13, 22, 18, "#34d399");
  px(-14, 14, 3, 3, "#bef264");
  px(-9, 15, 3, 3, "#a7f3d0");
  px(-4, 14, 3, 3, "#bef264");
  px(1, 15, 3, 3, "#2dd4bf");
  px(-12, 19, 3, 3, "#2dd4bf");
  px(-7, 20, 3, 3, "#bef264");
  px(-2, 19, 3, 3, "#a7f3d0");

  // Barriga segmentada em roxo e bronze
  px(-14, 24, 18, 8, "#4c1d95");
  px(-13, 25, 4, 6, "#c2410c");
  px(-8, 25, 4, 6, "#ea580c");
  px(-3, 25, 4, 6, "#c2410c");
  px(2, 25, 3, 6, "#ea580c");

  // Espinhos dorsais
  px(-15, 10, 4, 3, "#6d28d9");
  px(-10, 9, 4, 4, "#7c3aed");
  px(-9, 9, 2, 1, "#f472b6");
  px(-5, 10, 4, 3, "#6d28d9");

  // Garras articuladas
  const passo = dragao.vx !== 0 && dragao.noChao ? (Math.floor(frameContador / 5) % 2 === 0 ? -2 : 2) : 0;
  px(-11, 32 + passo, 5, 6, "#34d399");
  px(-13, 37 + passo, 8, 3, "#fde047");
  px(3, 32 - passo, 5, 6, "#34d399");
  px(1, 37 - passo, 8, 3, "#fde047");

  // Cabeça, chifres retorcidos e bigode
  px(-3, 1, 20, 15, "#34d399");
  px(13, 6, 9, 8, "#6ee7b7");
  px(-3, 12, 13, 4, "#5b21b6");
  px(14, 12, 7, 3, "#4c1d95");

  px(-6, -5, 4, 6, "#581c87");
  px(-10, -9, 6, 4, "#6b21a8");
  px(-9, -9, 3, 2, "#fde047");
  px(2, -6, 4, 7, "#581c87");
  px(4, -10, 5, 4, "#ea580c");
  px(5, -10, 3, 2, "#fef08a");

  // Olho âmbar
  px(7, 4, 6, 6, "#1e1b4b");
  px(8, 4, 5, 5, "#f97316");
  px(10, 5, 2, 2, "#fef08a");

  // Bigode oriental dourado
  px(18, 10, 4, 2, "#fde047");
  px(21, 12 + onda, 3, 5, "#facc15");

  // Guitarra Flying V
  px(0, 20, 13, 6, "#db2777");
  px(2, 21, 6, 3, "#f472b6");
  px(12, 19, 11, 3, "#fde047");

  ctx.restore();
}

function desenharGuerreiros() {
  for (const g of guerreiros) {
    if (!g.vivo) continue;
    if (g.x + g.w < cameraX - 24 || g.x > cameraX + LARGURA_TELA + 24) continue;

    const x = Math.round(g.x);
    const y = Math.round(g.y);

    if (g.maxVida > 1) {
      px(x + 1, y - 8, 22, 5, "#09040f");
      px(x + 2, y - 7, Math.round((g.vida / g.maxVida) * 20), 3, "#ef4444");
    }

    px(x + 3, y, 18, 32, "#09040f");

    const corMetal = g.piscarDano > 0 ? "#ffffff" : (g.tipo === "escudeiro" ? "#7e22ce" : "#64748b");
    const corBrilho = g.tipo === "escudeiro" ? "#c084fc" : "#cbd5e1";

    px(x + 4, y + 11, 16, 15, corMetal);
    px(x + 4, y + 11, 16, 3, corBrilho);
    px(x + 6, y + 2, 12, 9, "#94a3b8");
    px(x + 7, y + 6, 10, 3, "#09050f");

    if (g.tipo === "escudeiro") {
      px(x + 10, y - 3, 5, 4, "#38bdf8");
      px(x + (g.dir === -1 ? 0 : 17), y + 8, 7, 18, "#1e1b4b");
      px(x + (g.dir === -1 ? 1 : 18), y + 9, 5, 16, "#2dd4bf");
    } else if (g.tipo === "arqueiro") {
      px(x + 6, y, 12, 4, "#15803d");
      px(x + (g.dir === -1 ? 2 : 20), y + 8, 3, 16, "#fb923c");
    } else {
      px(x + 10, y - 3, 5, 4, "#f43f5e");
      px(x + (g.dir === -1 ? 2 : 20), y + 4, 3, 15, "#f8fafc");
    }

    px(x + 6, y + 26, 5, 6, "#311042");
    px(x + 13, y + 26, 5, 6, "#311042");
  }
}

function desenharCristaisBauProjeteis() {
  const flutuar = Math.floor(frameContador / 12) % 3;
  for (const c of cristais) {
    if (c.coletado) continue;
    if (c.x < cameraX - 24 || c.x > cameraX + LARGURA_TELA + 24) continue;
    px(c.x + 3, c.y + flutuar, 4, 14, "#0d9488");
    px(c.x, c.y + 3 + flutuar, 10, 8, "#2dd4bf");
    px(c.x + 3, c.y + 4 + flutuar, 4, 4, "#fef08a");
  }

  px(bauTesouro.x - 1, bauTesouro.y - 1, 32, 30, "#09040f");
  px(bauTesouro.x, bauTesouro.y + 8, 30, 20, "#7c2d12");
  px(bauTesouro.x + 1, bauTesouro.y, 28, 9, "#c2410c");
  px(bauTesouro.x, bauTesouro.y + 8, 30, 3, "#fde047");
  px(bauTesouro.x + 12, bauTesouro.y + 6, 6, 8, "#fef08a");

  for (const f of projeteisDragao) {
    px(f.x - 1, f.y - 1, f.w + 2, f.h + 2, "#160b29");
    px(f.x, f.y, f.w, f.h, f.critico ? "#2dd4bf" : "#f97316");
    px(f.x + 3, f.y + 2, f.w - 6, f.h - 4, f.critico ? "#fef08a" : "#fde047");
  }

  for (const fl of projeteisInimigos) {
    px(fl.x, fl.y, fl.w, fl.h, "#f8fafc");
    px(fl.vx < 0 ? fl.x : fl.x + fl.w - 3, fl.y - 1, 3, 6, "#f43f5e");
  }

  for (const pt of particulas) {
    px(pt.x, pt.y, pt.tamanho, pt.tamanho, pt.cor);
  }
}

function desenharLavaFrente() {
  const onda = Math.floor(frameContador / 9) % 2;
  px(0, ALTURA_TELA - 20, LARGURA_TELA, 20, "#991b1b");
  px(0, ALTURA_TELA - 20, LARGURA_TELA, 5, "#ea580c");
  for (let lx = onda * 16; lx < LARGURA_TELA; lx += 32) {
    px(lx, ALTURA_TELA - 19, 14, 3, "#fde047");
  }
}

function desenhar() {
  ctx.save();
  ctx.scale(ESCALA_PIXEL, ESCALA_PIXEL);

  if (tremorTela > 0) {
    ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
  }

  desenharCenarioParallax();

  ctx.save();
  ctx.translate(-Math.round(cameraX), 0);
  desenharPlataformas();
  desenharCristaisBauProjeteis();
  desenharGuerreiros();
  desenharDragao();
  ctx.restore();

  desenharLavaFrente();

  ctx.restore();
}

function loopPrincipal() {
  atualizar();
  desenhar();
  requestAnimationFrame(loopPrincipal);
}

// ============================================================
// CONTROLES DE TECLADO, TOQUE E PORTAL
// ============================================================
window.addEventListener("keydown", (e) => {
  if (["ArrowLeft", "KeyA"].includes(e.code)) { e.preventDefault(); teclas.esquerda = true; }
  if (["ArrowRight", "KeyD"].includes(e.code)) { e.preventDefault(); teclas.direita = true; }
  if (["ArrowUp", "Space", "KeyW"].includes(e.code)) { e.preventDefault(); acionarPulo(); }
  if (["ShiftLeft", "ShiftRight", "KeyK"].includes(e.code)) { e.preventDefault(); acionarDash(); }
  if (["Enter", "KeyF", "KeyJ"].includes(e.code)) { e.preventDefault(); acionarAtaqueRitmo(); }
});

window.addEventListener("keyup", (e) => {
  if (["ArrowLeft", "KeyA"].includes(e.code)) teclas.esquerda = false;
  if (["ArrowRight", "KeyD"].includes(e.code)) teclas.direita = false;
});

function vincularBotaoSegurar(botao, direcao) {
  const ativar = (e) => { e.preventDefault(); teclas[direcao] = true; };
  const desativar = (e) => { e.preventDefault(); teclas[direcao] = false; };
  botao.addEventListener("mousedown", ativar);
  botao.addEventListener("mouseup", desativar);
  botao.addEventListener("mouseleave", desativar);
  botao.addEventListener("touchstart", ativar, { passive: false });
  botao.addEventListener("touchend", desativar, { passive: false });
}

vincularBotaoSegurar(btnEsq, "esquerda");
vincularBotaoSegurar(btnDir, "direita");

btnPular.addEventListener("click", acionarPulo);
btnDash.addEventListener("click", acionarDash);
btnAtacar.addEventListener("click", acionarAtaqueRitmo);
botaoComecar.addEventListener("click", iniciarJogo);
botaoReiniciar.addEventListener("click", iniciarJogo);

botaoTema.addEventListener("click", () => {
  document.body.classList.toggle("tema-claro");
  notificarAlturaPortal();
});

function notificarAlturaPortal() {
  window.parent.postMessage({ type: "vrgame:resize", height: document.documentElement.scrollHeight }, "*");
}

window.addEventListener("message", (e) => {
  const dados = e.data;
  if (!dados || typeof dados !== "object") return;
  if (dados.type === "vrgame:theme") {
    document.body.classList.toggle("tema-claro", dados.theme === "light");
    notificarAlturaPortal();
  }
  if (dados.type === "vrgame:fullscreen") {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  }
});

window.addEventListener("resize", notificarAlturaPortal);
window.addEventListener("load", () => {
  desenhar();
  window.parent.postMessage({ type: "vrgame:ready" }, "*");
  notificarAlturaPortal();
});

requestAnimationFrame(loopPrincipal);