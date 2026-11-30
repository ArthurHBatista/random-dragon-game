// ============================================================
// METAL DRAGON - Jogo de Plataforma 2D 16-Bit Alta Densidade
// Resolução interna: 640x300 (ampliada 2x -> 1280x600 sem borrão)
// Biomas: Cidadela Rúnica, Fortaleza Dracônica e Monte Vulcânico
// Mecânicas: Pulo Duplo, Planar, Sopro de Fogo, Golpe de Cauda e Dash
// ============================================================

const canvas = document.getElementById("tela-jogo");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const LARGURA_TELA = 640;
const ALTURA_TELA = 300;
const ESCALA_PIXEL = 2;

// Elementos HUD
const vidasTexto = document.getElementById("vidas-texto");
const faseTexto = document.getElementById("fase-texto");
const energiaTexto = document.getElementById("energia-texto");
const pontosTexto = document.getElementById("pontos-texto");
const feedbackBanner = document.getElementById("feedback-banner");
const telaInicio = document.getElementById("tela-inicio");
const telaFim = document.getElementById("tela-fim");
const tituloFim = document.getElementById("titulo-fim");
const mensagemFim = document.getElementById("mensagem-fim");
const resumoPontos = document.getElementById("resumo-pontos");

// Botões
const botaoComecar = document.getElementById("botao-comecar");
const botaoReiniciar = document.getElementById("botao-reiniciar");
const botaoTema = document.getElementById("botao-tema");
const btnEsq = document.getElementById("btn-esq");
const btnDir = document.getElementById("btn-dir");
const btnPular = document.getElementById("btn-pular");
const btnDash = document.getElementById("btn-dash");
const btnCauda = document.getElementById("btn-cauda");
const btnAtacar = document.getElementById("btn-atacar");

const prefereMenosAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Constantes do jogo
const TOTAL_FASES = 6;
const PONTOS_MAXIMOS = 4500;
const CHAO_Y = 258;
const GRAVIDADE = 0.38;
const FORCA_PULO = -8.0;

// Estado principal
let estadoJogo = "inicio";
let faseAtual = 1;
let vidas = 3;
let pontos = 0;
let energiaFogo = 100;
let tempoInicioPartida = 0;
let frameContador = 0;
let tremorTela = 0;
let timerFeedback = null;

// Câmera e mapa
let cameraX = 0;
let larguraFaseAtual = 2200;

// Controles ativos
const teclas = {
  esquerda: false,
  direita: false,
  pulandoSegurado: false
};

// Dragão Serpentino 16-Bit
const dragao = {
  x: 32,
  y: CHAO_Y - 40,
  largura: 44,
  altura: 40,
  vx: 0,
  vy: 0,
  direcao: 1,
  noChao: true,
  pulosRestantes: 2,
  planando: false,
  invulneravel: 0,
  dashTempo: 0,
  dashRecarga: 0,
  caudaTempo: 0,
  caudaRecarga: 0,
  tiroRecarga: 0
};

// Entidades
let plataformas = [];
let inimigos = [];
let cristais = [];
let projeteisDragao = [];
let projeteisInimigos = [];
let particulas = [];
let bauTesouro = { x: 2000, y: CHAO_Y - 28, largura: 30, altura: 28 };

// ============================================================
// ÁUDIO CHIPTUNE SINTETIZADO (Web Audio API)
// ============================================================
let audioCtx = null;

function tocarSom(freq, tipo, duracao, vol = 0.09) {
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

function somPulo(segundo = false) { tocarSom(segundo ? 390 : 280, "square", 0.11); }
function somDash() { tocarSom(460, "sawtooth", 0.12, 0.11); }
function somCauda() { tocarSom(180, "triangle", 0.14, 0.14); }
function somCristal() { tocarSom(620, "sine", 0.09, 0.1); }
function somFogo(critico = false) {
  tocarSom(critico ? 150 : 120, "sawtooth", 0.15, 0.13);
  setTimeout(() => tocarSom(critico ? 310 : 230, "square", 0.15, 0.1), 40);
}
function somHitInimigo() { tocarSom(92, "square", 0.14, 0.15); }
function somErro() { tocarSom(72, "triangle", 0.25, 0.17); }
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
  timerFeedback = setTimeout(() => feedbackBanner.classList.add("oculto"), 2000);
}

function obterNomeBioma(num) {
  if (num <= 2) return "Cidadela Rúnica";
  if (num <= 4) return "Fortaleza Dracônica";
  return "Monte Vulcânico";
}

function atualizarPainel() {
  const progresso = Math.min(100, Math.max(0, Math.round((dragao.x / (larguraFaseAtual - 120)) * 100)));
  vidasTexto.textContent = vidas > 0 ? "❤️".repeat(vidas) : "💀";
  faseTexto.textContent = `${faseAtual}/6 • ${obterNomeBioma(faseAtual)} (${progresso}%)`;
  energiaTexto.textContent = `⚡ ${Math.round(energiaFogo)}%`;
  pontosTexto.textContent = pontos;
}

function criarParticulas(x, y, cor, quantidade = 12) {
  if (prefereMenosAnimacao) return;
  for (let i = 0; i < quantidade; i++) {
    particulas.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 4.4,
      vy: (Math.random() - 0.85) * 3.8,
      vida: 18 + Math.floor(Math.random() * 16),
      cor,
      tamanho: Math.random() > 0.4 ? 2 : 1
    });
  }
}

// ============================================================
// GERADOR DAS 6 FASES LONGAS COM 4 TIPOS DE INIMIGOS
// ============================================================
function carregarFase(num) {
  dragao.x = 32;
  dragao.y = CHAO_Y - dragao.altura;
  dragao.vx = 0;
  dragao.vy = 0;
  dragao.direcao = 1;
  dragao.noChao = true;
  dragao.pulosRestantes = 2;
  dragao.planando = false;
  dragao.invulneravel = 45;
  dragao.dashTempo = 0;
  dragao.caudaTempo = 0;
  energiaFogo = 100;
  cameraX = 0;

  projeteisDragao = [];
  projeteisInimigos = [];
  particulas = [];
  plataformas = [];
  inimigos = [];
  cristais = [];

  const totalTrechos = 6 + num;
  let cursorX = 0;

  // Plataforma inicial
  plataformas.push({ x: 0, y: CHAO_Y, w: 230, h: ALTURA_TELA - CHAO_Y, baseX: 0, baseY: CHAO_Y, dir: 1 });
  cursorX = 230;

  for (let t = 1; t <= totalTrechos; t++) {
    const buraco = 42 + ((t + num) % 3) * 12;
    cursorX += buraco;

    const ehMovelX = (t % 3 === 0 && num >= 2);
    const ehMovelY = (t % 4 === 0 && num >= 3);
    const larguraPlat = ehMovelX || ehMovelY ? 98 : 160 + ((t * 31) % 85);
    const desnivel = ((t % 3) - 1) * 22;
    const platY = Math.min(CHAO_Y, Math.max(175, CHAO_Y + desnivel));

    const plat = {
      x: cursorX,
      y: platY,
      w: larguraPlat,
      h: ehMovelX || ehMovelY ? 18 : ALTURA_TELA - platY,
      baseX: cursorX,
      baseY: platY,
      dir: t % 2 === 0 ? 1 : -1,
      movelX: ehMovelX ? 42 : 0,
      movelY: ehMovelY ? 26 : 0,
      vel: 0.65 + num * 0.09
    };
    plataformas.push(plat);

    // Cristais rúnicos para pontos e energia
    cristais.push({
      x: plat.x + Math.round(plat.w * 0.32),
      y: plat.y - 36,
      coletado: false
    });
    if (plat.w > 165) {
      cristais.push({
        x: plat.x + Math.round(plat.w * 0.68),
        y: plat.y - 46,
        coletado: false
      });
    }

    // Morcego Voador acima dos abismos e plataformas
    if (t % 2 === 1) {
      inimigos.push({
        tipo: "morcego",
        x: plat.x + Math.round(plat.w * 0.5),
        y: plat.y - 68,
        baseY: plat.y - 68,
        w: 24,
        h: 18,
        minX: plat.x - 15,
        maxX: plat.x + plat.w + 15,
        dir: -1,
        vida: 1,
        maxVida: 1,
        vivo: true,
        piscarDano: 0,
        escudoAtivo: false
      });
    }

    // Inimigos terrestres variados nas plataformas firmes
    if (!ehMovelX && !ehMovelY && plat.w >= 145) {
      let tipo = "soldado";
      let vidaInimigo = 2;
      let escudoAtivo = false;

      if (num >= 2 && t % 2 === 0) {
        tipo = "arqueiro";
        vidaInimigo = 2;
      }
      if (num >= 2 && t % 3 === 0) {
        tipo = "escudeiro";
        vidaInimigo = num >= 4 ? 4 : 3;
        escudoAtivo = true;
      }

      inimigos.push({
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
        piscarDano: 0,
        escudoAtivo
      });
    }

    cursorX += larguraPlat + (ehMovelX ? 42 : 0);
  }

  // Arena final com Guardião Chefe e Baú
  cursorX += 38;
  const platFinal = {
    x: cursorX,
    y: CHAO_Y - 12,
    w: 230,
    h: ALTURA_TELA - (CHAO_Y - 12),
    baseX: cursorX,
    baseY: CHAO_Y - 12,
    dir: 1
  };
  plataformas.push(platFinal);

  inimigos.push({
    tipo: "escudeiro",
    x: platFinal.x + 75,
    y: platFinal.y - 32,
    w: 24,
    h: 32,
    minX: platFinal.x + 20,
    maxX: platFinal.x + 135,
    dir: -1,
    vida: 3 + num,
    maxVida: 3 + num,
    vivo: true,
    recargaTiro: 80,
    piscarDano: 0,
    escudoAtivo: true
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
// MECÂNICAS NOVAS DE MOVIMENTAÇÃO E COMBATE
// ============================================================
function acionarPulo() {
  if (estadoJogo !== "jogando") return;
  if (dragao.pulosRestantes > 0) {
    const ehSegundoPulo = !dragao.noChao;
    dragao.vy = ehSegundoPulo ? FORCA_PULO * 0.92 : FORCA_PULO;
    dragao.noChao = false;
    dragao.pulosRestantes--;
    somPulo(ehSegundoPulo);
    criarParticulas(
      dragao.x + 20,
      dragao.y + 38,
      ehSegundoPulo ? "#2dd4bf" : "#4ade80",
      ehSegundoPulo ? 12 : 8
    );
  }
}

function acionarDash() {
  if (estadoJogo !== "jogando") return;
  if (dragao.dashRecarga <= 0 && dragao.dashTempo <= 0) {
    dragao.dashTempo = 14;
    dragao.dashRecarga = 38;
    dragao.invulneravel = Math.max(dragao.invulneravel, 18);
    somDash();
    criarParticulas(dragao.x + 20, dragao.y + 20, "#2dd4bf", 15);
  }
}

function acionarGolpeCauda() {
  if (estadoJogo !== "jogando") return;
  if (dragao.caudaRecarga <= 0 && dragao.caudaTempo <= 0) {
    dragao.caudaTempo = 14;
    dragao.caudaRecarga = 26;
    somCauda();
    criarParticulas(dragao.x + 22 + dragao.direcao * 18, dragao.y + 20, "#f472b6", 12);

    const alcance = {
      x: dragao.direcao === 1 ? dragao.x + 18 : dragao.x - 26,
      y: dragao.y - 4,
      w: 50,
      h: 48
    };

    // Rebate flechas inimigas de volta!
    for (let i = projeteisInimigos.length - 1; i >= 0; i--) {
      const fl = projeteisInimigos[i];
      if (colide(alcance, fl)) {
        projeteisInimigos.splice(i, 1);
        projeteisDragao.push({
          x: fl.x,
          y: fl.y,
          w: 18,
          h: 8,
          vx: dragao.direcao * 7.5,
          dano: 2,
          critico: true
        });
        pontos += 50;
        mostrarFeedback("🌀 Flecha rebatida com a cauda! +50 pts", "acerto");
      }
    }

    // Quebra escudos e causa dano corpo a corpo
    for (const ini of inimigos) {
      if (!ini.vivo) continue;
      if (colide(alcance, ini)) {
        if (ini.escudoAtivo) {
          ini.escudoAtivo = false;
          mostrarFeedback("💥 Escudo quebrado pelo golpe de cauda!", "acerto");
        }
        atingirInimigo(ini, 2);
      }
    }
  }
}

function acionarSoproFogo() {
  if (estadoJogo !== "jogando") return;
  if (dragao.tiroRecarga > 0) return;

  const superChama = energiaFogo >= 100;
  if (superChama) {
    energiaFogo = 0;
  } else if (energiaFogo >= 20) {
    energiaFogo -= 20;
  } else {
    mostrarFeedback("⚠️ Sem energia! Use o Golpe de Cauda (G/X) ou aguarde recarregar.", "erro");
    return;
  }

  dragao.tiroRecarga = 14;
  somFogo(superChama);

  projeteisDragao.push({
    x: dragao.direcao === 1 ? dragao.x + dragao.largura : dragao.x - 22,
    y: dragao.y + 11,
    w: superChama ? 28 : 16,
    h: superChama ? 14 : 9,
    vx: dragao.direcao * (superChama ? 7.2 : 5.8),
    dano: superChama ? 3 : 1,
    critico: superChama
  });

  criarParticulas(dragao.x + 22, dragao.y + 16, superChama ? "#2dd4bf" : "#f97316", 10);
  atualizarPainel();
}

function atingirInimigo(ini, dano) {
  ini.vida -= dano;
  ini.piscarDano = 8;
  somHitInimigo();
  criarParticulas(ini.x + 12, ini.y + 14, "#f97316", 12);

  if (ini.vida <= 0) {
    ini.vivo = false;
    pontos += ini.tipo === "escudeiro" ? 180 : 120;
    energiaFogo = Math.min(100, energiaFogo + 35);
    tremorTela = prefereMenosAnimacao ? 0 : 6;
    mostrarFeedback(`⚔️ ${ini.tipo.toUpperCase()} derrotado! +Energia Dracônica`, "acerto");
  }
  atualizarPainel();
}

function perderVida(motivo) {
  vidas--;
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
  energiaFogo = 100;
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
    pontos += vidas * 200;
    somVitoria();
    tituloFim.textContent = "🏆 TESOURO DO DRAGÃO CONQUISTADO! 🤘";
  } else {
    tituloFim.textContent = "💀 FIM DA JORNADA!";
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
// FÍSICA, CÂMERA E COLISÕES
// ============================================================
function colide(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function atualizar() {
  frameContador++;
  if (tremorTela > 0) tremorTela--;
  if (estadoJogo !== "jogando") return;

  // Regeneração contínua de energia de fogo
  if (energiaFogo < 100) {
    energiaFogo = Math.min(100, energiaFogo + 0.28);
  }

  // Plataformas móveis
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
  if (dragao.caudaTempo > 0) dragao.caudaTempo--;
  if (dragao.caudaRecarga > 0) dragao.caudaRecarga--;
  if (dragao.tiroRecarga > 0) dragao.tiroRecarga--;

  // Movimento horizontal e planar
  if (dragao.dashTempo > 0) {
    dragao.dashTempo--;
    dragao.vx = dragao.direcao * 6.8;
    dragao.vy = 0;
  } else {
    if (teclas.esquerda) {
      dragao.vx = -3.2;
      dragao.direcao = -1;
    } else if (teclas.direita) {
      dragao.vx = 3.2;
      dragao.direcao = 1;
    } else {
      dragao.vx = 0;
    }

    dragao.vy += GRAVIDADE;
    if (teclas.pulandoSegurado && dragao.vy > 1.2 && !dragao.noChao) {
      dragao.vy = 1.2;
      dragao.planando = true;
    } else {
      dragao.planando = false;
    }
  }

  dragao.x += dragao.vx;
  dragao.y += dragao.vy;

  if (dragao.x < 0) dragao.x = 0;
  if (dragao.x + dragao.largura > larguraFaseAtual) dragao.x = larguraFaseAtual - dragao.largura;

  // Câmera suave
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
      dragao.pulosRestantes = 2;
      dragao.planando = false;
      dragao.x += p.deltaX || 0;
    }
  }

  if (dragao.y > ALTURA_TELA - 20) {
    perderVida("🌋 Caiu no abismo de lava! Use o Pulo Duplo e Planar.");
    return;
  }

  const caixaDragao = { x: dragao.x + 6, y: dragao.y + 5, w: dragao.largura - 12, h: dragao.altura - 7 };

  // Cristais
  for (const c of cristais) {
    if (!c.coletado && colide(caixaDragao, { x: c.x, y: c.y, w: 10, h: 14 })) {
      c.coletado = true;
      pontos += 30;
      energiaFogo = Math.min(100, energiaFogo + 25);
      somCristal();
      criarParticulas(c.x + 5, c.y + 7, "#2dd4bf", 10);
    }
  }

  // Bolas de fogo do dragão
  for (let i = projeteisDragao.length - 1; i >= 0; i--) {
    const f = projeteisDragao[i];
    f.x += f.vx;
    let atingiu = false;

    for (const ini of inimigos) {
      if (!ini.vivo) continue;
      if (colide(f, ini)) {
        atingiu = true;
        const tiroDeFrente = (f.vx > 0 && ini.dir === -1) || (f.vx < 0 && ini.dir === 1);
        if (ini.escudoAtivo && tiroDeFrente && !f.critico) {
          somCauda();
          criarParticulas(ini.x + 12, ini.y + 14, "#38bdf8", 8);
          mostrarFeedback("🛡️ Escudo bloqueou o fogo! Use Golpe de Cauda (G/X) ou Super Chama!", "erro");
        } else {
          if (ini.escudoAtivo && f.critico) ini.escudoAtivo = false;
          atingirInimigo(ini, f.dano);
        }
        break;
      }
    }

    if (atingiu || f.x < cameraX - 40 || f.x > cameraX + LARGURA_TELA + 40) {
      projeteisDragao.splice(i, 1);
    }
  }

  // Atualização dos 4 tipos de inimigos
  for (const ini of inimigos) {
    if (!ini.vivo) continue;
    if (ini.piscarDano > 0) ini.piscarDano--;

    if (ini.tipo === "morcego") {
      ini.x += ini.dir * 1.15;
      ini.y = ini.baseY + Math.sin(frameContador * 0.08 + ini.x * 0.05) * 14;
      if (ini.x <= ini.minX) { ini.x = ini.minX; ini.dir = 1; }
      if (ini.x >= ini.maxX) { ini.x = ini.maxX; ini.dir = -1; }
    } else {
      const vel = ini.tipo === "soldado" ? 1.1 : 0.6;
      ini.x += ini.dir * vel;
      if (ini.x <= ini.minX) { ini.x = ini.minX; ini.dir = 1; }
      if (ini.x >= ini.maxX) { ini.x = ini.maxX; ini.dir = -1; }

      if (ini.tipo === "arqueiro" && Math.abs(ini.x - dragao.x) < 340) {
        ini.recargaTiro--;
        if (ini.recargaTiro <= 0) {
          ini.recargaTiro = 105;
          const dirTiro = dragao.x < ini.x ? -1 : 1;
          ini.dir = dirTiro;
          projeteisInimigos.push({
            x: ini.x + (dirTiro === 1 ? ini.w : -11),
            y: ini.y + 14,
            w: 11,
            h: 4,
            vx: dirTiro * 3.2
          });
        }
      }
    }

    // Pisar em cima do inimigo durante queda causa dano nele!
    const pisouEmCima = dragao.vy > 0 && (dragao.y + dragao.altura - dragao.vy) <= ini.y + 10;
    if (colide(caixaDragao, ini)) {
      if (pisouEmCima) {
        dragao.vy = FORCA_PULO * 0.75;
        dragao.pulosRestantes = 1;
        atingirInimigo(ini, 1);
      } else if (dragao.invulneravel <= 0 && dragao.dashTempo <= 0 && dragao.caudaTempo <= 0) {
        perderVida(`⚔️ Atingido pelo ${ini.tipo}! Pule por cima, use Cauda (G) ou Dash (Shift).`);
        return;
      }
    }
  }

  // Flechas inimigas
  for (let i = projeteisInimigos.length - 1; i >= 0; i--) {
    const fl = projeteisInimigos[i];
    fl.x += fl.vx;

    if (dragao.invulneravel <= 0 && dragao.dashTempo <= 0 && dragao.caudaTempo <= 0 && colide(caixaDragao, fl)) {
      projeteisInimigos.splice(i, 1);
      perderVida("🏹 Atingido por flecha! Rebata com a Cauda (G) ou use Dash (Shift).");
      return;
    }

    if (fl.x < cameraX - 50 || fl.x > cameraX + LARGURA_TELA + 50) {
      projeteisInimigos.splice(i, 1);
    }
  }

  // Partículas
  for (let i = particulas.length - 1; i >= 0; i--) {
    const pt = particulas[i];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.14;
    pt.vida--;
    if (pt.vida <= 0) particulas.splice(i, 1);
  }

  atualizarPainel();

  // Vitória da fase
  const caixaBau = { x: bauTesouro.x, y: bauTesouro.y, w: bauTesouro.largura, h: bauTesouro.altura };
  if (colide(caixaDragao, caixaBau)) {
    pontos += 200;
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
// RENDERIZAÇÃO 16-BIT DE ALTA DENSIDADE (3 BIOMAS + DRAGÃO + INIMIGOS)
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

  // Aura rosa do golpe de cauda
  if (dragao.caudaTempo > 0) {
    px(-22, 2, 46, 36, "rgba(244, 114, 182, 0.35)");
    px(12, 12, 22, 8, "#f472b6");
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

  // Espinhos dorsais (brilham ao planar)
  const corEspinho = dragao.planando ? "#2dd4bf" : "#7c3aed";
  px(-15, 10, 4, 3, "#6d28d9");
  px(-10, 9, 4, 4, corEspinho);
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

function desenharInimigos() {
  for (const ini of inimigos) {
    if (!ini.vivo) continue;
    if (ini.x + ini.w < cameraX - 24 || ini.x > cameraX + LARGURA_TELA + 24) continue;

    const x = Math.round(ini.x);
    const y = Math.round(ini.y);

    // Morcego Ígneo Voador (4º tipo de inimigo)
    if (ini.tipo === "morcego") {
      const baterAsa = Math.floor(frameContador / 5) % 2 === 0 ? -4 : 3;
      px(x + 7, y + 4, 10, 10, "#160b29");
      px(x + 8, y + 5, 8, 8, "#7e22ce");
      px(x, y + 5 + baterAsa, 8, 4, "#a855f7");
      px(x + 16, y + 5 + baterAsa, 8, 4, "#a855f7");
      px(x + 9, y + 7, 2, 2, "#f97316");
      px(x + 13, y + 7, 2, 2, "#f97316");
      continue;
    }

    // Barra de vida
    if (ini.maxVida > 1) {
      px(x + 1, y - 8, 22, 5, "#09040f");
      px(x + 2, y - 7, Math.round((ini.vida / ini.maxVida) * 20), 3, "#ef4444");
    }

    px(x + 3, y, 18, 32, "#09040f");

    const corMetal = ini.piscarDano > 0 ? "#ffffff" : (ini.tipo === "escudeiro" ? "#7e22ce" : "#64748b");
    const corBrilho = ini.tipo === "escudeiro" ? "#c084fc" : "#cbd5e1";

    px(x + 4, y + 11, 16, 15, corMetal);
    px(x + 4, y + 11, 16, 3, corBrilho);
    px(x + 6, y + 2, 12, 9, "#94a3b8");
    px(x + 7, y + 6, 10, 3, "#09050f");

    if (ini.tipo === "escudeiro") {
      px(x + 10, y - 3, 5, 4, "#38bdf8");
      if (ini.escudoAtivo) {
        px(x + (ini.dir === -1 ? 0 : 17), y + 8, 7, 18, "#1e1b4b");
        px(x + (ini.dir === -1 ? 1 : 18), y + 9, 5, 16, "#2dd4bf");
      }
    } else if (ini.tipo === "arqueiro") {
      px(x + 6, y, 12, 4, "#15803d");
      px(x + (ini.dir === -1 ? 2 : 20), y + 8, 3, 16, "#fb923c");
    } else {
      px(x + 10, y - 3, 5, 4, "#f43f5e");
      px(x + (ini.dir === -1 ? 2 : 20), y + 4, 3, 15, "#f8fafc");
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
  desenharInimigos();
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
  if (["ArrowUp", "Space", "KeyW"].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat) acionarPulo();
    teclas.pulandoSegurado = true;
  }
  if (["ShiftLeft", "ShiftRight", "KeyK"].includes(e.code)) { e.preventDefault(); acionarDash(); }
  if (["KeyG", "KeyX"].includes(e.code)) { e.preventDefault(); acionarGolpeCauda(); }
  if (["Enter", "KeyF", "KeyJ"].includes(e.code)) { e.preventDefault(); acionarSoproFogo(); }
});

window.addEventListener("keyup", (e) => {
  if (["ArrowLeft", "KeyA"].includes(e.code)) teclas.esquerda = false;
  if (["ArrowRight", "KeyD"].includes(e.code)) teclas.direita = false;
  if (["ArrowUp", "Space", "KeyW"].includes(e.code)) teclas.pulandoSegurado = false;
});

function vincularBotaoSegurar(botao, aoAtivar, aoDesativar) {
  botao.addEventListener("mousedown", (e) => { e.preventDefault(); aoAtivar(); });
  botao.addEventListener("mouseup", (e) => { e.preventDefault(); aoDesativar(); });
  botao.addEventListener("mouseleave", aoDesativar);
  botao.addEventListener("touchstart", (e) => { e.preventDefault(); aoAtivar(); }, { passive: false });
  botao.addEventListener("touchend", (e) => { e.preventDefault(); aoDesativar(); }, { passive: false });
}

vincularBotaoSegurar(btnEsq, () => { teclas.esquerda = true; }, () => { teclas.esquerda = false; });
vincularBotaoSegurar(btnDir, () => { teclas.direita = true; }, () => { teclas.direita = false; });
vincularBotaoSegurar(
  btnPular,
  () => { acionarPulo(); teclas.pulandoSegurado = true; },
  () => { teclas.pulandoSegurado = false; }
);

btnDash.addEventListener("click", acionarDash);
btnCauda.addEventListener("click", acionarGolpeCauda);
btnAtacar.addEventListener("click", acionarSoproFogo);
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

// Inicializa o cenário de fundo logo ao abrir a página
carregarFase(1);
window.addEventListener("resize", notificarAlturaPortal);
window.addEventListener("load", () => {
  desenhar();
  window.parent.postMessage({ type: "vrgame:ready" }, "*");
  notificarAlturaPortal();
});

requestAnimationFrame(loopPrincipal);