// QR Code (gerado no próprio aparelho, sem serviço de fora).
import qrcode from "qrcode-generator";

export interface MatrizQR {
  /** módulos por lado (sem a margem) */
  n: number;
  escuro: (linha: number, coluna: number) => boolean;
}

export function matrizQR(texto: string, nivel: "L" | "M" | "Q" | "H" = "M"): MatrizQR {
  const q = qrcode(0, nivel);
  q.addData(texto, "Byte");
  q.make();
  return { n: q.getModuleCount(), escuro: (l, c) => q.isDark(l, c) };
}

/** Caminho SVG dos módulos escuros (juntando os vizinhos da mesma linha), com margem de 4 módulos. */
export function caminhoQR(m: MatrizQR, margem = 4): string {
  const partes: string[] = [];
  for (let l = 0; l < m.n; l++) {
    let c = 0;
    while (c < m.n) {
      if (!m.escuro(l, c)) {
        c++;
        continue;
      }
      const ini = c;
      while (c < m.n && m.escuro(l, c)) c++;
      partes.push(`M${ini + margem} ${l + margem}h${c - ini}v1h${ini - c}z`);
    }
  }
  return partes.join("");
}

/** Desenha o QR num canvas (para baixar como imagem). */
export function desenharQR(ctx: CanvasRenderingContext2D, m: MatrizQR, x: number, y: number, lado: number, cor = "#0b1f4a") {
  const passo = lado / m.n;
  ctx.fillStyle = cor;
  for (let l = 0; l < m.n; l++)
    for (let c = 0; c < m.n; c++)
      if (m.escuro(l, c)) ctx.fillRect(Math.floor(x + c * passo), Math.floor(y + l * passo), Math.ceil(passo), Math.ceil(passo));
}
