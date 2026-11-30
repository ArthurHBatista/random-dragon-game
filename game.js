// ============================================================
// METAL DRAGON - Edição 16-Bit Alta Densidade (640x300 -> 1280x600)
// Cenários:
//   Fases 1-2: Cidadela das Runas Roxas (Céu Nublado + Runas em Brasa)
//   Fases 3-4: Fortaleza do Crânio Dracônico (Gótico + Cachoeiras + Estandartes)
//   Fases 5-6: Monte Vulcânico em Erupção (Lava Rubra + Silhuetas Negras)
// Dragão Serpentino com Dithering Ciano/Verde-Menta/Lima + Barriga Roxa/Bronze
// Autor: Arthur ("Thurzin") - Turma 8C
// ============================================================

const canvas = document.getElementById("tela-jogo");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

// Grade interna de 640x300 pixels ampliada 2x no canvas (1280x600)
// Muito mais pixels por sprite e cenário, mantendo nitidez 16-bit!
const LARGURA_TELA = 640;
const ALTURA_TELA = 300;
const ESCALA_PIXEL = 2;

// Elementos da UI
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

// Botões
const botaoComecar = document.getElementById("botao-comecar");
const botaoReiniciar = document.getElementById("botao-reiniciar");
const botaoTema = document.getElementById("botao-tema");
const btnEsq = document.getElementById("btn-esq");
const btnDir = document.getElementById("btn-dir");
const btnPular = document.getElementById("btn-pular");
const btnDash = document.getElementById("btn-dash");
const btnAtacar = document.getElementById("btn-atacar");

const prefereMenosAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Constantes do mundo
const TOTAL_FASES = 6;
const PONTOS_MAXIMOS = 4000;
const CHAO_Y = 258;
const GRAVIDADE = 0.38;
const FORCA_PULO = -8.2;

// Estado do jogo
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

// Câmera para fases longas
let cameraX = 0;
let larguraFaseAtual = 2000;

// Medidor de ritmo (0 a 100)
let posicaoRitmo = 0;
let direcaoRitmo = 1;
let velocidadeRitmo = 1.3;

// Controles ativos
const teclas = { esquerda: false, direita: false };

// Dragão Serpentino de Alta Densidade (44x40 pixels reais)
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

// Entidades da fase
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

  // Plataforma inicial ampla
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

    // Cristais rúnicos flutuantes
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

    // Guerreiros nas plataformas firmes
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

  // Arena final do baú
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

// BIOMA 1 (Fases 1-2): Cidadela das Runas Roxas (Inspirado na Imagem 1)
function desenharBiomaCidadelaRunica() {
  // Céu roxo-azulado com nuvens texturizadas
  px(0, 0, LARGURA_TELA, 95, "#191538");
  px(0, 95, LARGURA_TELA, 95, "#26204f");
  px(0, 190, LARGURA_TELA, 110, "#342c66");

  // Nuvens em camadas
  const offNuvem = Math.round(cameraX * 0.08) % 320;
  for (let n = -320; n < LARGURA_TELA + 320; n += 320) {
    const nx = n - offNuvem;
    px(nx + 20, 26, 90, 14, "#3b3373");
    px(nx + 35, 20, 60, 8, "#4c438f");
    px(nx + 180, 48, 110, 16, "#3b3373");
    px(nx + 200, 42, 70, 8, "#4c438f");
  }

  // Montanhas distantes roxas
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

  // Torres góticas do castelo com RUNAS ARCANAS EM BRASA (vermelho/laranja)
  const offCastelo = Math.round(cameraX * 0.45) % 420;
  for (let c = -420; c < LARGURA_TELA + 420; c += 420) {
    const cx = c - offCastelo;
    // Torre principal pontiaguda
    px(cx + 60, 88, 54, 172, "#1c1836");
    px(cx + 63, 92, 48, 168, "#2b2552");
    // Telhado cônico gótico
    ctx.fillStyle = "#16122b";
    ctx.beginPath();
    ctx.moveTo(cx + 56, 88);
    ctx.lineTo(cx + 87, 34);
    ctx.lineTo(cx + 118, 88);
    ctx.fill();

    // Vitrais e runas brilhantes vermelhas/laranjas nas paredes
    px(cx + 72, 10