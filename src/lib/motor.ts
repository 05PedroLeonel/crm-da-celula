// Motor de sincronização da célula (mesmo jeito dos outros sites da célula).
//
// Não existe servidor. Cada aparelho guarda o que é seu e o que já viu, e troca documentos
// cifrados e assinados pelos relays MQTT. A versão mais recente de cada documento fica "retida"
// nos relays, funcionando como caixa postal: quem abre o site depois recebe tudo na hora.
// Se um relay perder as mensagens retidas, qualquer aparelho que tenha uma cópia reenvia sozinho.
// Documentos usam "último que escreveu vence" por chave, então todos convergem para o mesmo estado.
//
// Quem escreve o quê:
// - líderes (senha de líder): cfg, org, cal, bib, sem/<id> e lid (só líderes leem);
// - cada pessoa (chave do link de convite): o próprio m/<id>. O que ela escreve ali só vale
//   onde o cargo ou a função dela permite (ver modelo.ts).
import { b64u, deUtf8 } from "./b64.ts";
import * as A from "./armazenamento.ts";
import {
  abrirAlgumCofre,
  chaveDaCelula,
  chaveDosLideres,
  cofresDe,
  fecharCofre,
  type Celula,
  type ChavePessoal,
  type ChavesPublicasLider,
  type SegredosLider,
} from "./celula.ts";
import * as C from "./crypto.ts";
import { agora, atrasado, docValido, mesclar, revisao, valor, type Doc } from "./doc.ts";
import { abrirEnvelope, envelopeValido, LIMITE_ENVELOPE, selar, verificarEnvelope, type Envelope } from "./envelope.ts";
import { TOPICO_ACESSO } from "./acesso.ts";
import { Relay, RELAYS_PADRAO } from "./relay.ts";
import { classificar, fatiaDe, TIPOS_LIDER, TIPOS_SO_LIDERES, topicos, type Classificado, type Topicos } from "./topicos.ts";

export type EventoMotor =
  | { tipo: "doc"; topico: string; c: Classificado; novas: string[]; remoto: boolean }
  | { tipo: "erro"; mensagem: string };

interface Bruto {
  env: Envelope;
  rev: number;
}

const LIMITE_RECEBIDO = 200_000;

/** Cadastro que este aparelho mandou pelo QR Code (fica reenviando até um líder aceitar). */
export interface CadastroEnviado {
  topico: string;
  env: unknown;
  nome: string;
  t: number;
}

export class Motor {
  readonly celula: Celula;
  readonly t: Topicos;
  readonly dispositivo: string;
  /** pessoa deste aparelho (link de convite) */
  eu: ChavePessoal | null = null;
  /** chaves dos líderes (senha de líder) */
  lider: SegredosLider | null = null;
  readonly docs = new MapaVersionado<string, Doc>();
  private juntos = new Map<string, { v: number; doc: Doc | undefined }>();
  conexao = { conectados: 0, total: 0 };
  versao = 0;

  private readonly chaveCel: CryptoKey;
  private readonly urls: string[];
  private readonly arm: string;
  private brutos = new Map<string, Bruto>();
  private relay: Relay | null = null;
  private vistos: Set<string>[] = [];
  private sujos: Set<string>[] = [];
  private bloqueados = new Set<string>();
  private pendentes = new Map<string, Array<{ env: Envelope; idx: number }>>();
  private filas = new Map<string, Promise<void>>();
  private timersPub = new Map<string, ReturnType<typeof setTimeout>>();
  private timersReenvio = new Map<string, ReturnType<typeof setTimeout>>();
  private timersAusentes: Array<ReturnType<typeof setTimeout> | undefined> = [];
  private cacheChaves = new Map<string, Promise<CryptoKey | null>>();
  private ouvintes = new Set<() => void>();
  private ouvintesEventos = new Set<(e: EventoMotor) => void>();
  private timerNotificar: ReturnType<typeof setTimeout> | null = null;
  private timerProprios: ReturnType<typeof setTimeout> | null = null;
  private timerBrutos: ReturnType<typeof setTimeout> | null = null;
  private fechado = false;

  private constructor(celula: Celula, chaveCel: CryptoKey, urls: string[]) {
    this.celula = celula;
    this.chaveCel = chaveCel;
    this.urls = urls;
    this.t = topicos(celula.base);
    this.arm = `c.${celula.id}`;
    let disp = A.ler<string>("dispositivo");
    if (!disp || !/^[A-Za-z0-9_-]{6,20}$/.test(disp)) {
      disp = C.idAleatorio(6);
      A.gravar("dispositivo", disp);
    }
    this.dispositivo = disp;
  }

  static async abrir(celula: Celula, urls: string[] = RELAYS_PADRAO): Promise<Motor> {
    const m = new Motor(celula, await chaveDaCelula(celula), urls);
    await m.carregar();
    return m;
  }

  // ------------------------------------------------------------------ avisos de mudança

  assinar = (fn: () => void): (() => void) => {
    this.ouvintes.add(fn);
    return () => this.ouvintes.delete(fn);
  };

  aoEvento(fn: (e: EventoMotor) => void): () => void {
    this.ouvintesEventos.add(fn);
    return () => this.ouvintesEventos.delete(fn);
  }

  private emitir(e: EventoMotor) {
    for (const f of this.ouvintesEventos) {
      try {
        f(e);
      } catch (err) {
        console.warn(err);
      }
    }
  }

  private notificar() {
    if (this.timerNotificar) return;
    this.timerNotificar = setTimeout(() => {
      this.timerNotificar = null;
      this.versao++;
      for (const f of this.ouvintes) f();
    }, 30);
  }

  // ------------------------------------------------------------------ carregar / persistir

  private async carregar() {
    this.eu = A.ler<ChavePessoal>(`${this.arm}.eu`) ?? null;
    this.cadEnviado = A.ler<CadastroEnviado>(`${this.arm}.cadastro`) ?? null;
    this.lider = A.ler<SegredosLider>(`${this.arm}.lider`) ?? null;
    const proprios = A.ler<Record<string, Doc>>(`${this.arm}.proprios`) ?? {};
    for (const [t, d] of Object.entries(proprios)) {
      if (classificar(this.celula.base, t) && docValido(d)) this.docs.set(t, d);
    }
    const brutos = A.ler<Record<string, Bruto>>(`${this.arm}.brutos`) ?? {};
    for (const [t, b] of Object.entries(brutos)) {
      const c = classificar(this.celula.base, t);
      if (c && b && envelopeValido(b.env)) this.enfileirar(t, () => this.processar(t, c, b.env, -1));
    }
    await this.aguardarFilas();
  }

  async aguardarFilas(): Promise<void> {
    for (let i = 0; i < 20 && this.filas.size; i++) await Promise.all([...this.filas.values()]);
  }

  private persistirProprios() {
    if (this.timerProprios) return;
    this.timerProprios = setTimeout(() => {
      this.timerProprios = null;
      this.salvarProprios();
    }, 250);
  }

  private salvarProprios() {
    if (this.expirada()) return; // gestão vencida: não fica nada neste aparelho
    const out: Record<string, Doc> = {};
    for (const [t, d] of this.docs) {
      const c = classificar(this.celula.base, t);
      if (c && this.souEscritor(c)) out[t] = d;
    }
    A.gravar(`${this.arm}.proprios`, out);
  }

  private persistirBrutos() {
    if (this.timerBrutos) return;
    this.timerBrutos = setTimeout(() => {
      this.timerBrutos = null;
      this.salvarBrutos();
    }, 1200);
  }

  private salvarBrutos() {
    if (this.expirada()) return;
    const out: Record<string, Bruto> = {};
    for (const [t, b] of this.brutos) {
      const c = classificar(this.celula.base, t);
      if (c && this.interessa(c)) out[t] = b;
    }
    if (A.gravar(`${this.arm}.brutos`, out)) return;
    // Sem espaço: fica o essencial (o resto volta pelos relays).
    const essencial: Record<string, Bruto> = {};
    for (const [t, b] of Object.entries(out)) {
      const tipo = classificar(this.celula.base, t)?.tipo;
      if (tipo === "cfg" || tipo === "org" || tipo === "pe" || tipo === "cal" || tipo === "lid" || tipo === "lm" || tipo === "bib") essencial[t] = b;
    }
    A.gravar(`${this.arm}.brutos`, essencial);
  }

  salvarAgora(): void {
    if (this.timerProprios) clearTimeout(this.timerProprios);
    if (this.timerBrutos) clearTimeout(this.timerBrutos);
    this.timerProprios = this.timerBrutos = null;
    this.salvarProprios();
    this.salvarBrutos();
  }

  // ------------------------------------------------------------------ conexão

  conectar(): void {
    if (this.relay || this.fechado) return;
    this.vistos = this.urls.map(() => new Set());
    this.sujos = this.urls.map(() => new Set());
    this.relay = new Relay(this.urls, {
      mensagem: (t, carga, idx) => this.receber(t, carga, idx),
      status: (conectados, total) => {
        this.conexao = { conectados, total };
        this.notificar();
      },
      conectou: (idx) => this.aoConectar(idx),
    });
    this.relay.inscrever([`${this.t.base}/#`]);
    this.conexao = { conectados: 0, total: this.urls.length };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.aoVisibilidade);
      window.addEventListener("pagehide", this.aoSair);
      window.addEventListener("online", this.aoVoltarRede);
    }
  }

  private desconectar() {
    this.relay?.fechar();
    this.relay = null;
    for (const t of this.timersReenvio.values()) clearTimeout(t);
    this.timersReenvio.clear();
    for (const t of this.timersAusentes) clearTimeout(t);
    this.timersAusentes = [];
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.aoVisibilidade);
      window.removeEventListener("pagehide", this.aoSair);
      window.removeEventListener("online", this.aoVoltarRede);
    }
  }

  fechar(): void {
    this.salvarAgora();
    for (const t of this.timersPub.values()) clearTimeout(t);
    this.desconectar();
    this.fechado = true;
  }

  /** Publica já o que estiver esperando (antes de fechar num teste, por exemplo). */
  async publicarPendentes(): Promise<void> {
    const lista = [...this.timersPub.keys()];
    for (const t of lista) {
      clearTimeout(this.timersPub.get(t));
      this.timersPub.delete(t);
      await this.publicar(t);
    }
  }

  private aoVisibilidade = () => {
    if (document.visibilityState === "visible") this.relay?.reconectarJa();
    else this.salvarAgora();
  };

  private aoSair = () => this.salvarAgora();
  private aoVoltarRede = () => this.relay?.reconectarJa();

  /** Membros não leem o doc dos líderes: não guardam nem reenviam. */
  private interessa(c: Classificado): boolean {
    return !TIPOS_SO_LIDERES.has(c.tipo) || !!this.lider;
  }

  private aoConectar(idx: number) {
    this.republicarAcessos(idx);
    this.reenviarMeuCadastro(idx);
    this.vistos[idx] = new Set();
    for (const t of [...(this.sujos[idx] ?? [])]) this.agendarReenvio(t, idx, 300 + Math.random() * 700);
    clearTimeout(this.timersAusentes[idx]);
    this.timersAusentes[idx] = setTimeout(() => this.verificarAusentes(idx), 6_000 + Math.random() * 4_000);
  }

  private verificarAusentes(idx: number) {
    if (!this.relay?.estaConectado(idx)) return;
    for (const topico of this.topicosGuardados()) {
      if (!this.vistos[idx]?.has(topico)) this.agendarReenvio(topico, idx, Math.random() * 4_000);
    }
  }

  private topicosGuardados(): string[] {
    const r = new Set<string>();
    for (const [t, d] of this.docs) {
      const c = classificar(this.celula.base, t);
      if (c && this.souEscritor(c) && Object.keys(d).length) r.add(t);
    }
    for (const t of this.brutos.keys()) {
      const c = classificar(this.celula.base, t);
      if (c && this.interessa(c)) r.add(t);
    }
    return [...r];
  }

  // ------------------------------------------------------------------ cadastros pelo QR Code

  /** Cadastros que chegaram (cifrados para os líderes). Guardados mesmo sem ser líder ainda. */
  private cadastros = new Map<string, unknown>();

  private receberCadastro(topico: string, carga: Uint8Array) {
    if (!carga.length) {
      const meu = this.meuCadastro();
      // O líder aceitou e limpou: este aparelho para de reenviar.
      if (meu?.topico === topico) this.esquecerMeuCadastro();
      if (this.cadastros.delete(topico) || meu?.topico === topico) this.notificar();
      return;
    }
    if (carga.length > 80_000 || (this.cadastros.size >= 300 && !this.cadastros.has(topico))) return;
    try {
      this.cadastros.set(topico, JSON.parse(deUtf8(carga)));
      if (this.lider) this.notificar();
    } catch {
      /* ignora */
    }
  }

  /** Cadastros que chegaram pelo QR Code (só os aparelhos de líder conseguem abrir). */
  cadastrosRecebidos(): Array<[string, unknown]> {
    const meu = this.meuCadastro()?.topico;
    return [...this.cadastros.entries()].filter(([t]) => t !== meu);
  }

  esquecerCadastroRecebido(topico: string): void {
    this.cadastros.delete(topico);
    this.publicarRetido(topico, "");
  }

  private cadEnviado: CadastroEnviado | null = null;

  /** O cadastro que este aparelho mandou e que ainda espera um líder aceitar. */
  meuCadastro(): CadastroEnviado | null {
    const c = this.cadEnviado;
    if (c && Date.now() - (c.t ?? 0) > 30 * 86_400_000) {
      this.esquecerMeuCadastro();
      return null;
    }
    return c;
  }

  definirMeuCadastro(c: CadastroEnviado | null): void {
    if (!c) {
      this.esquecerMeuCadastro();
      this.notificar();
      return;
    }
    this.cadEnviado = c;
    A.gravar(`${this.arm}.cadastro`, c);
    this.publicarRetido(c.topico, JSON.stringify(c.env));
    this.notificar();
  }

  private esquecerMeuCadastro() {
    this.cadEnviado = null;
    A.apagar(`${this.arm}.cadastro`);
  }

  private reenviarMeuCadastro(idx?: number) {
    const c = this.meuCadastro();
    if (!c || !this.relay) return;
    this.relay.publicar(c.topico, JSON.stringify(c.env), { reter: true, somente: idx });
  }

  /** Quando a chave deste aparelho passa a valer (líder aceitou o cadastro), manda o documento próprio de novo. */
  private validoAntes: boolean | null = null;
  private conferirMeuAcesso() {
    const v = this.conviteValido();
    if (v === true && this.validoAntes === false && this.eu) {
      const meu = this.meuCadastro();
      if (meu && meu.topico === this.t.cad(this.eu.id)) {
        this.esquecerMeuCadastro();
        // Os líderes já aceitaram: limpa o que ficou retido nos relays (se ainda tiver).
        this.publicarRetido(meu.topico, "");
      }
      if (this.docs.has(this.t.m(this.eu.id))) this.agendarPublicacao(this.t.m(this.eu.id), 400);
    }
    if (v !== null) this.validoAntes = v;
  }

  // ------------------------------------------------------------------ acessos (entrar por nome e senha)

  /** Os acessos (senha da sala e senhas por pessoa) ficam no doc dos líderes; os aparelhos de líder reenviam. */
  acessos(): Array<{ chave: string; topico: string; env: unknown }> {
    const lid = this.doc(this.t.lid);
    const out: Array<{ chave: string; topico: string; env: unknown }> = [];
    if (!lid) return out;
    for (const k of Object.keys(lid)) {
      if (!k.startsWith("acesso:") && !k.startsWith("sn:") && !k.startsWith("snv:")) continue;
      const v = lid[k][2] as { topico?: unknown; env?: unknown } | null;
      if (v && typeof v.topico === "string" && TOPICO_ACESSO.test(v.topico) && v.env) out.push({ chave: k, topico: v.topico, env: v.env });
    }
    return out;
  }

  private republicarAcessos(idx?: number) {
    if (!this.lider || !this.relay || this.expirada()) return;
    for (const a of this.acessos()) this.relay.publicar(a.topico, JSON.stringify(a.env), { reter: true, somente: idx });
  }

  /** Publica (retido) uma mensagem avulsa nos relays; carga vazia apaga. */
  publicarRetido(topico: string, carga: string): void {
    if (carga && this.expirada()) return;
    this.relay?.publicar(topico, carga, { reter: true });
  }

  /** Grava neste aparelho quem entrou (pelo nome e senha), para valer quando o site abrir a célula. */
  static guardarEntrada(celulaId: string, dados: { eu?: ChavePessoal | null; lider?: SegredosLider | null }): void {
    const arm = `c.${celulaId}`;
    if (dados.eu) A.gravar(`${arm}.eu`, dados.eu);
    if (dados.lider) {
      A.gravar(`${arm}.lider`, dados.lider);
      A.gravar(`${arm}.cofre`, -1);
    }
  }

  // ------------------------------------------------------------------ recebimento

  private receber(topico: string, carga: Uint8Array, idx: number) {
    const c = classificar(this.celula.base, topico);
    if (!c) return;
    if (c.tipo === "cad") {
      this.receberCadastro(topico, carga);
      return;
    }
    if (carga.length === 0) {
      this.vistos[idx]?.delete(topico);
      if ((this.docs.has(topico) || this.brutos.has(topico)) && this.interessa(c))
        this.agendarReenvio(topico, idx, 2_000 + Math.random() * 3_000);
      return;
    }
    if (carga.length > LIMITE_RECEBIDO) return;
    this.vistos[idx]?.add(topico);
    if (!this.interessa(c)) return;
    let env: unknown;
    try {
      env = JSON.parse(deUtf8(carga));
    } catch {
      return;
    }
    if (!envelopeValido(env)) return;
    this.enfileirar(topico, () => this.processar(topico, c, env, idx));
  }

  private enfileirar(topico: string, tarefa: () => Promise<void>) {
    const anterior = this.filas.get(topico) ?? Promise.resolve();
    const prox: Promise<void> = anterior
      .then(tarefa)
      .catch((e) => console.warn("crm: falha ao processar", e))
      .finally(() => {
        if (this.filas.get(topico) === prox) this.filas.delete(topico);
      });
    this.filas.set(topico, prox);
  }

  private async processar(topico: string, c: Classificado, env: Envelope, idx: number) {
    const doc = await this.abrir(topico, c, env);
    if (doc === "pendente") {
      const lista = this.pendentes.get(topico) ?? [];
      if (lista.length < 4) lista.push({ env, idx });
      this.pendentes.set(topico, lista);
      return;
    }
    if (!doc) return;
    const rev = revisao(doc);
    const bruto = this.brutos.get(topico);
    if (!bruto || rev > bruto.rev) {
      this.brutos.set(topico, { env, rev });
      this.persistirBrutos();
    }
    const local = this.docs.get(topico) ?? {};
    const { doc: mesclado, mudou, novas } = mesclar(local, doc);
    if (mudou) {
      this.docs.set(topico, mesclado);
      if (this.souEscritor(c)) this.persistirProprios();
      this.aoMudar(topico, c, novas, idx >= 0);
    }
    if (idx >= 0) {
      const atras = this.souEscritor(c) ? atrasado(doc, mesclado) : rev < (this.brutos.get(topico)?.rev ?? 0);
      if (atras) this.agendarReenvio(topico, idx, 1_500 + Math.random() * 2_500);
      else this.cancelarReenvio(topico, idx);
    }
  }

  private async abrir(topico: string, c: Classificado, env: Envelope): Promise<Doc | null | "pendente"> {
    switch (c.tipo) {
      case "cfg": {
        const doc = await abrirEnvelope(topico, env, this.chaveCel);
        if (!doc) return null;
        const lk = valor<ChavesPublicasLider>(doc, "lkeys");
        if (!lk?.sig?.x || !lk.dh?.x) return null;
        const fp = (await C.impressaoDigital(lk.sig)).slice(0, 16);
        if (b64u(fp) !== b64u(this.celula.fp)) return null;
        const ver = await this.memo(`vlider|${lk.sig.x}`, () => C.importarAssinaturaPub(lk.sig));
        return ver && (await verificarEnvelope(topico, env, ver)) ? doc : null;
      }
      case "org":
      case "pe":
      case "cal":
      case "bib":
      case "sem":
      case "lid":
      case "lm":
      case "lp":
      case "mu": {
        const ver = await this.verificadorLider();
        if (!ver) return "pendente";
        if (!(await verificarEnvelope(topico, env, ver))) return null;
        const chave = await this.chaveDoTopico(c);
        if (!chave) return null;
        return abrirEnvelope(topico, env, chave);
      }
      case "m": {
        if (!c.id) return null;
        const pub = this.chavePublicaDe(c.id);
        if (!pub) return "pendente";
        const ver = await this.memo(`vm|${c.id}|${pub.x}`, () => C.importarAssinaturaPub(pub));
        if (!ver || !(await verificarEnvelope(topico, env, ver))) return null;
        const doc = await abrirEnvelope(topico, env, this.chaveCel);
        if (doc) this.chaveDoDocPessoa.set(topico, pub.x as string);
        return doc;
      }
      default:
        return null;
    }
  }

  private aoMudar(topico: string, c: Classificado, novas: string[], remoto: boolean) {
    const pessoas = c.tipo === "org" || c.tipo === "pe";
    if (pessoas) this.conferirMeuAcesso();
    if (c.tipo === "cfg" || pessoas) {
      this.repetirPendentes();
      if (pessoas) this.revalidarPessoas(novas);
      for (const t of [...this.bloqueados]) this.agendarPublicacao(t, 50);
    }
    this.emitir({ tipo: "doc", topico, c, novas, remoto });
    this.notificar();
  }

  private repetirPendentes() {
    const todos = [...this.pendentes.entries()];
    this.pendentes.clear();
    for (const [t, lista] of todos) {
      const c = classificar(this.celula.base, t);
      if (!c) continue;
      for (const p of lista) this.enfileirar(t, () => this.processar(t, c, p.env, p.idx));
    }
  }

  /** A chave de alguém mudou (convite revogado): o documento antigo dessa pessoa deixa de valer. */
  private revalidarPessoas(novas: string[]) {
    for (const k of novas) {
      if (!k.startsWith("p:")) continue;
      const id = k.slice(2);
      const topico = this.t.m(id);
      const pub = this.chavePublicaDe(id);
      const doc = this.docs.get(topico);
      if (!doc) continue;
      const assinadoCom = this.chaveDoDocPessoa.get(topico);
      if (assinadoCom && pub && assinadoCom === pub.x) continue;
      if (this.eu?.id === id && pub && this.eu.priv.x === pub.x) continue;
      // Reabre com a chave nova; se não bater, some.
      this.docs.delete(topico);
      const b = this.brutos.get(topico);
      this.brutos.delete(topico);
      if (b) {
        const c = classificar(this.celula.base, topico);
        if (c) this.enfileirar(topico, () => this.processar(topico, c, b.env, -1));
      }
    }
  }
  private chaveDoDocPessoa = new Map<string, string>();

  // ------------------------------------------------------------------ chaves

  private memo(chave: string, f: () => Promise<CryptoKey | null>): Promise<CryptoKey | null> {
    let p = this.cacheChaves.get(chave);
    if (!p) {
      p = f().catch(() => null);
      this.cacheChaves.set(chave, p);
      void p.then((k) => {
        if (!k) this.cacheChaves.delete(chave);
      });
    }
    return p;
  }

  chavesPublicasLider(): ChavesPublicasLider | null {
    return valor<ChavesPublicasLider>(this.docs.get(this.t.cfg), "lkeys") ?? null;
  }

  private verificadorLider(): Promise<CryptoKey | null> {
    const lk = this.chavesPublicasLider();
    if (!lk) return Promise.resolve(null);
    return this.memo(`vlider|${lk.sig.x}`, () => C.importarAssinaturaPub(lk.sig));
  }

  /** Chave pública cadastrada pelos líderes para a pessoa (org, p:<id>.chave). */
  chavePublicaDe(id: string): JsonWebKey | null {
    const p = valor<{ chave?: JsonWebKey | null }>(this.doc(this.t.org), `p:${id}`);
    return p?.chave?.x && p.chave.y ? p.chave : null;
  }

  private chaveDoTopico(c: Classificado): Promise<CryptoKey | null> {
    if (TIPOS_SO_LIDERES.has(c.tipo)) {
      const s = this.lider;
      if (!s) return Promise.resolve(null);
      return this.memo(`lid|${s.lk.slice(0, 10)}`, () => chaveDosLideres(this.celula, s));
    }
    return Promise.resolve(this.chaveCel);
  }

  private assinanteDe(c: Classificado): Promise<CryptoKey | null> {
    if (TIPOS_LIDER.has(c.tipo)) {
      const s = this.lider;
      if (!s) return Promise.resolve(null);
      return this.memo(`alider|${s.sig.x}`, () => C.importarAssinaturaPriv(s.sig));
    }
    const eu = this.eu;
    if (!eu || c.id !== eu.id) return Promise.resolve(null);
    return this.memo(`aeu|${eu.id}|${eu.priv.x}`, () => C.importarAssinaturaPriv(eu.priv));
  }

  souEscritor(c: Classificado): boolean {
    if (TIPOS_LIDER.has(c.tipo)) return !!this.lider;
    return c.tipo === "m" && !!this.eu && c.id === this.eu.id;
  }

  /** O convite deste aparelho ainda vale (a chave bate com a cadastrada pelos líderes)? */
  conviteValido(): boolean | null {
    if (!this.eu) return null;
    const pub = this.chavePublicaDe(this.eu.id);
    if (!this.docs.has(this.t.org)) return null;
    return !!pub && pub.x === this.eu.priv.x && pub.y === this.eu.priv.y;
  }

  // ------------------------------------------------------------------ escrita e publicação

  /** Grava valores num documento próprio e agenda a publicação (cifrada e assinada). */
  escrever(topico: string, valores: Record<string, unknown>): void {
    if (topico === this.t.org || topico === this.t.lid) {
      // o que é de uma pessoa só vai para o documento dela (ver fatiaDe)
      const tipo = topico === this.t.org ? "pe" : "lm";
      const grupos = new Map<string, Record<string, unknown>>();
      for (const [k, v] of Object.entries(valores)) {
        const id = fatiaDe(k, tipo);
        const destino = id ? `${this.t.base}/${tipo}/${id}` : topico;
        let g = grupos.get(destino);
        if (!g) grupos.set(destino, (g = {}));
        g[k] = v;
      }
      for (const [t, g] of grupos) this.escreverUm(t, g);
      return;
    }
    this.escreverUm(topico, valores);
  }

  private escreverUm(topico: string, valores: Record<string, unknown>): void {
    const c = classificar(this.celula.base, topico);
    if (!c || !this.souEscritor(c)) throw new Error("Sem permissão para escrever aqui");
    const doc: Doc = { ...(this.docs.get(topico) ?? {}) };
    const t = agora();
    for (const [k, v] of Object.entries(valores)) doc[k] = [t, this.dispositivo, v === undefined ? null : v];
    this.docs.set(topico, doc);
    this.persistirProprios();
    this.agendarPublicacao(topico);
    this.aoMudar(topico, c, Object.keys(valores), false);
  }

  /** Junta entradas prontas (com a data e o autor delas) num documento próprio; só publica se algo é mais novo. */
  espelhar(topico: string, entradas: Doc): void {
    const grupos = new Map<string, Doc>();
    for (const [k, e] of Object.entries(entradas)) {
      const id = topico === this.t.lid ? fatiaDe(k, "lm") : null;
      const destino = id ? this.t.lm(id) : topico;
      const g = grupos.get(destino) ?? {};
      g[k] = e;
      grupos.set(destino, g);
    }
    for (const [t, g] of grupos) {
      const c = classificar(this.celula.base, t);
      if (!c || !this.souEscritor(c)) throw new Error("Sem permissão para escrever aqui");
      const { doc, mudou, novas } = mesclar(this.docs.get(t) ?? {}, g);
      if (!mudou) continue;
      this.docs.set(t, doc);
      this.persistirProprios();
      this.agendarPublicacao(t);
      this.aoMudar(t, c, novas, false);
    }
  }

  /** Algo que não é documento mudou (ex.: uma parte foi aberta): redesenha. */
  avisarMudanca(): void {
    this.notificar();
  }

  /** Tira chaves de um documento próprio (limpeza de coisas antigas), sem deixar marca de apagado. */
  podar(topico: string, chaves: string[]): void {
    const c = classificar(this.celula.base, topico);
    const atual = this.docs.get(topico);
    if (!c || !atual || !this.souEscritor(c) || !chaves.length) return;
    const doc: Doc = { ...atual };
    for (const k of chaves) delete doc[k];
    this.docs.set(topico, doc);
    this.persistirProprios();
    this.agendarPublicacao(topico);
  }

  private agendarPublicacao(topico: string, atraso = 350) {
    clearTimeout(this.timersPub.get(topico));
    this.timersPub.set(
      topico,
      setTimeout(() => {
        this.timersPub.delete(topico);
        void this.publicar(topico);
      }, atraso),
    );
  }

  private async publicar(topico: string, somente?: number): Promise<void> {
    // gestão temporária vencida: só a configuração (que diz que venceu) volta para os relays
    if (this.expirada() && topico !== this.t.cfg) return;
    const c = classificar(this.celula.base, topico);
    const doc = this.docs.get(topico);
    if (!c || !doc || !this.souEscritor(c)) return;
    const chave = await this.chaveDoTopico(c);
    const assinante = await this.assinanteDe(c);
    if (!chave || !assinante) {
      this.bloqueados.add(topico);
      return;
    }
    this.bloqueados.delete(topico);
    const env = await selar(topico, doc, chave, assinante);
    const carga = JSON.stringify(env);
    if (carga.length > LIMITE_ENVELOPE) {
      this.emitir({
        tipo: "erro",
        mensagem: "Um dos documentos ficou grande demais para sincronizar. Apague coisas antigas ou encurte os textos.",
      });
      return;
    }
    const rev = revisao(doc);
    const b = this.brutos.get(topico);
    if (!b || rev >= b.rev) {
      this.brutos.set(topico, { env, rev });
      this.persistirBrutos();
    }
    if (c.tipo === "m" && this.eu) this.chaveDoDocPessoa.set(topico, this.eu.priv.x as string);
    const enviados = this.relay ? this.relay.publicar(topico, carga, { reter: true, somente }) : [];
    this.urls.forEach((_, i) => {
      if (somente !== undefined && somente !== i) return;
      if (enviados[i]) this.sujos[i]?.delete(topico);
      else this.sujos[i]?.add(topico);
    });
  }

  private agendarReenvio(topico: string, idx: number, atraso: number) {
    const k = `${idx}|${topico}`;
    if (this.timersReenvio.has(k)) return;
    this.timersReenvio.set(
      k,
      setTimeout(() => {
        this.timersReenvio.delete(k);
        if (this.fechado || (this.expirada() && topico !== this.t.cfg)) return;
        const c = classificar(this.celula.base, topico);
        if (!c) return;
        if (!this.relay?.estaConectado(idx)) {
          this.sujos[idx]?.add(topico);
          return;
        }
        if (this.souEscritor(c)) void this.publicar(topico, idx);
        else {
          const b = this.brutos.get(topico);
          if (!b) return;
          this.relay.publicar(topico, JSON.stringify(b.env), { reter: true, somente: idx });
          this.sujos[idx]?.delete(topico);
        }
      }, atraso),
    );
  }

  private cancelarReenvio(topico: string, idx: number) {
    const k = `${idx}|${topico}`;
    const timer = this.timersReenvio.get(k);
    if (timer) {
      clearTimeout(timer);
      this.timersReenvio.delete(k);
    }
  }

  // ------------------------------------------------------------------ quem é este aparelho

  /** Liga este aparelho a uma pessoa (link de convite). */
  async definirPessoa(eu: ChavePessoal | null): Promise<void> {
    if (eu) await C.importarAssinaturaPriv(eu.priv);
    this.eu = eu;
    this.validoAntes = this.conviteValido();
    if (eu) A.gravar(`${this.arm}.eu`, eu);
    else A.apagar(`${this.arm}.eu`);
    this.cacheChaves.clear();
    if (eu) {
      // Documento próprio que já esteja nos relays (de outro aparelho da mesma pessoa) vira "meu".
      const topico = this.t.m(eu.id);
      if (this.docs.has(topico)) {
        this.persistirProprios();
      }
    }
    this.notificar();
  }

  /** Tenta a senha nos cofres (uma senha por líder). */
  async entrarComoLider(senha: string): Promise<"ok" | "senha" | "sem-config"> {
    const cfg = this.docs.get(this.t.cfg);
    const cofres = cofresDe(cfg);
    const lk = this.chavesPublicasLider();
    if (!cofres.length || !lk) return "sem-config";
    const r = await abrirAlgumCofre(this.celula, cofres, senha, lk);
    if (!r) return "senha";
    await this.assumirLideranca(r.segredos, r.indice);
    return "ok";
  }

  async assumirLideranca(segredos: SegredosLider, indice = 0): Promise<void> {
    this.lider = segredos;
    A.gravar(`${this.arm}.lider`, segredos);
    A.gravar(`${this.arm}.cofre`, indice);
    this.cacheChaves.clear();
    // O doc dos líderes que chegou antes (sem chave) volta pelos relays ao reconectar.
    if (this.relay) {
      this.desconectar();
      this.conectar();
    }
    this.notificar();
  }

  /** Líder ou LT que abriu pelo link: os aparelhos de líder mandaram a chave dos líderes para o cargo dele. */
  get liderPeloCargo(): boolean {
    return A.ler<boolean>(`${this.arm}.lider-cargo`) === true;
  }

  async receberLideranca(segredos: SegredosLider): Promise<void> {
    await this.assumirLideranca(segredos, -1);
    A.gravar(`${this.arm}.lider-cargo`, true);
  }

  sairDoModoLider(): void {
    this.salvarAgora();
    this.lider = null;
    A.apagar(`${this.arm}.lider-cargo`);
    A.apagar(`${this.arm}.lider`);
    A.apagar(`${this.arm}.cofre`);
    for (const mapa of [this.docs, this.brutos] as Map<string, unknown>[])
      for (const t of [...mapa.keys()]) {
        const c = classificar(this.celula.base, t);
        if (c && TIPOS_SO_LIDERES.has(c.tipo)) mapa.delete(t);
      }
    this.cacheChaves.clear();
    this.salvarAgora();
    this.notificar();
  }

  quantidadeSenhas(): number {
    return cofresDe(this.docs.get(this.t.cfg)).length;
  }

  /** Troca a senha com que este aparelho entrou (as outras senhas continuam valendo). */
  async trocarSenha(nova: string): Promise<void> {
    if (!this.lider) throw new Error("Só líderes");
    const cofres = cofresDe(this.docs.get(this.t.cfg));
    const indice = A.ler<number>(`${this.arm}.cofre`);
    const novo = await fecharCofre(this.celula, this.lider, nova);
    if (typeof indice === "number" && indice >= 0 && indice < cofres.length) cofres[indice] = novo;
    else {
      cofres.push(novo);
      A.gravar(`${this.arm}.cofre`, cofres.length - 1);
    }
    this.escrever(this.t.cfg, { vaults: cofres, senhaTrocadaEm: Date.now() });
  }

  /** Cadastra mais uma senha de líder (para outro líder ou LT). */
  async adicionarSenha(nova: string): Promise<void> {
    if (!this.lider) throw new Error("Só líderes");
    const cofres = cofresDe(this.docs.get(this.t.cfg));
    cofres.push(await fecharCofre(this.celula, this.lider, nova));
    this.escrever(this.t.cfg, { vaults: cofres });
  }

  // ------------------------------------------------------------------ gênese e backup

  /** Documentos iniciais da célula (arquivo publicado no site): { docs: { "cfg": env, "org": env, ... } } */
  async carregarGenese(g: Record<string, unknown>): Promise<void> {
    const lista = g.docs && typeof g.docs === "object" ? (g.docs as Record<string, unknown>) : {};
    const antes = new Map<string, number>();
    const topicosGenese: string[] = [];
    for (const rel of Object.keys(lista).slice(0, 200)) {
      const topico = `${this.celula.base}/${rel}`;
      const c = classificar(this.celula.base, topico);
      const env = lista[rel];
      if (!c || !envelopeValido(env) || !this.interessa(c)) continue;
      antes.set(topico, revisao(this.docs.get(topico)));
      topicosGenese.push(topico);
      this.enfileirar(topico, () => this.processar(topico, c, env, -1));
    }
    await this.aguardarFilas();
    for (const topico of topicosGenese) {
      if (revisao(this.docs.get(topico)) > (antes.get(topico) ?? 0))
        this.urls.forEach((_, idx) => this.agendarReenvio(topico, idx, 1_500 + Math.random() * 2_500));
    }
  }

  async buscarGenese(base: string): Promise<void> {
    try {
      const r = await fetch(new URL(`celulas/${this.celula.id}.json`, base), { cache: "no-cache" });
      if (r.ok) await this.carregarGenese((await r.json()) as Record<string, unknown>);
    } catch {
      /* sem gênese publicada: tudo bem, vem pelos relays */
    }
  }

  exportarBackup(): unknown {
    const envelopes: Record<string, Envelope> = {};
    for (const [t, b] of this.brutos) envelopes[t] = b.env;
    return { formato: "crm-backup-1", celula: this.celula.id, criadoEm: new Date().toISOString(), envelopes };
  }

  async importarBackup(x: unknown): Promise<number> {
    const b = x as { formato?: unknown; celula?: unknown; envelopes?: Record<string, unknown> };
    if (b?.formato !== "crm-backup-1" || b.celula !== this.celula.id || !b.envelopes) return 0;
    let n = 0;
    for (const [t, env] of Object.entries(b.envelopes)) {
      const c = classificar(this.celula.base, t);
      if (!c || !envelopeValido(env) || !this.interessa(c)) continue;
      n++;
      this.enfileirar(t, () => this.processar(t, c, env, -1));
    }
    await this.aguardarFilas();
    // Pode ter chegado o org depois das pessoas: tenta de novo o que ficou esperando.
    this.repetirPendentes();
    await this.aguardarFilas();
    this.urls.forEach((_, idx) => this.verificarAusentes(idx));
    return n;
  }

  // ------------------------------------------------------------------ leitura

  doc(topico: string): Doc | undefined {
    if (topico === this.t.org) return this.juntar(topico, "pe");
    if (topico === this.t.lid) return this.juntar(topico, "lm");
    return this.docs.get(topico);
  }

  /** O documento junto com os documentos de cada pessoa (ver fatiaDe); vale o valor mais novo de cada chave. */
  private juntar(topico: string, tipo: "pe" | "lm"): Doc | undefined {
    const v = this.docs.versao;
    const cache = this.juntos.get(topico);
    if (cache && cache.v === v) return cache.doc;
    const prefixo = `${this.t.base}/${tipo}/`;
    let out = this.docs.get(topico);
    let copia = false;
    for (const [t, d] of this.docs) {
      if (!t.startsWith(prefixo)) continue;
      if (!copia) {
        out = { ...(out ?? {}) };
        copia = true;
      }
      for (const [k, e] of Object.entries(d)) {
        const a = out![k];
        if (!a || e[0] >= a[0]) out![k] = e;
      }
    }
    this.juntos.set(topico, { v, doc: out });
    return out;
  }

  /** Documentos com id de um tipo (sem, lp, m): id -> documento. */
  docsDo(tipo: "sem" | "lp" | "m"): Map<string, Doc> {
    const out = new Map<string, Doc>();
    const prefixo = `${this.t.base}/${tipo}/`;
    for (const [t, d] of this.docs) if (t.startsWith(prefixo)) out.set(t.slice(prefixo.length), d);
    return out;
  }

  temConfiguracao(): boolean {
    return this.docs.has(this.t.cfg) && this.docs.has(this.t.org);
  }

  // ------------------------------------------------------------------ gestões temporárias

  /** Validade da gestão (só as temporárias, criadas com a senha geral de líder). */
  expiraEm(): number | null {
    const v = this.docs.get(this.t.cfg)?.expiraEm?.[2];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  }

  expirada(): boolean {
    const e = this.expiraEm();
    return e !== null && e < Date.now();
  }

  /**
   * Gestão vencida: apaga dos relays tudo o que este aparelho conhece dela (documentos e acessos), menos a
   * configuração, que fica para quem abrir o link saber que a gestão venceu.
   */
  apagarDosRelays(): void {
    const alvos = new Set<string>([...this.docs.keys(), ...this.brutos.keys(), ...this.acessos().map((a) => a.topico)]);
    alvos.delete(this.t.cfg);
    for (const t of alvos) this.relay?.publicar(t, "", { reter: true });
  }
}

/** Map que conta as mudanças (para saber quando refazer os documentos juntos). */
class MapaVersionado<K, V> extends Map<K, V> {
  versao = 0;
  set(k: K, v: V): this {
    this.versao++;
    return super.set(k, v);
  }
  delete(k: K): boolean {
    this.versao++;
    return super.delete(k);
  }
  clear(): void {
    this.versao++;
    super.clear();
  }
}
