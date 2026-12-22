# Ajuda comum dos testes de tela (Playwright, em Python).
#
# Os testes abrem o site local (vite, porta E2E_PORTA) ligado a dois relays MQTT locais (e2e/broker.mjs),
# nunca aos relays públicos. A senha de líder é só de teste: vem de E2E_SENHA_LIDER e o site lê
# public/lideres-e2e.json (feito por e2e/preparar.ts). Rode tudo pelo e2e/rodar.sh.
#
# Cada teste marca o que conferiu com t.ok(nome, condição) e termina com t.fim(): imprime OK/FALHOU e sai
# com erro se algo falhou ou se a página teve erro de JavaScript. As fotos vão para E2E_SAIDA.
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

PORTA = os.environ.get("E2E_PORTA", "4361")
RELAYS = os.environ.get("E2E_RELAYS", "ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt")
BASE = f"http://127.0.0.1:{PORTA}/?relay={RELAYS}"
SENHA_LIDER = os.environ.get("E2E_SENHA_LIDER", "")
SAIDA = Path(os.environ.get("E2E_SAIDA") or Path(__file__).parent / "saida")
# Chrome do sistema (CHROME=/usr/bin/google-chrome) ou, sem ele, o Chromium do Playwright.
CHROME = os.environ.get("CHROME") or None


class Teste:
    def __init__(self, nome: str):
        if not SENHA_LIDER:
            print("Falta E2E_SENHA_LIDER. Rode pelo e2e/rodar.sh.")
            sys.exit(2)
        self.nome = nome
        self.res: list[tuple[str, bool]] = []
        self.erros: list[str] = []
        SAIDA.mkdir(parents=True, exist_ok=True)
        self._pw = sync_playwright().start()
        args = ["--no-sandbox"]
        self.navegador = self._pw.chromium.launch(executable_path=CHROME, args=args) if CHROME else self._pw.chromium.launch(args=args)

    def pagina(self, agora: str | None = None, largura: int = 390, altura: int = 844, downloads: bool = False):
        """Um aparelho novo (sem nada guardado). agora: relógio fixo, ex. '2026-12-21T16:00:00-03:00'."""
        ctx = self.navegador.new_context(
            viewport={"width": largura, "height": altura},
            device_scale_factor=2,
            locale="pt-BR",
            timezone_id="America/Sao_Paulo",
            accept_downloads=downloads,
        )
        if agora:
            ctx.clock.set_fixed_time(agora)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: self.erros.append(f"{self.nome}: {e}"))
        pg.on("console", lambda m: m.type == "error" and "WebSocket" not in m.text and self.erros.append(f"{self.nome}: {m.text}"))
        return pg

    def ok(self, nome: str, cond) -> bool:
        self.res.append((nome, bool(cond)))
        return bool(cond)

    def foto(self, pg, nome: str, inteira: bool = True):
        pg.wait_for_timeout(400)
        pg.screenshot(path=str(SAIDA / f"{self.nome}-{nome}.png"), full_page=inteira)

    def fim(self):
        try:
            self.navegador.close()
            self._pw.stop()
        except Exception:
            pass
        falhas = [n for n, c in self.res if not c]
        for n, c in self.res:
            print(("OK      " if c else "FALHOU  ") + n)
        if self.erros:
            print("erros na página:")
            for e in self.erros[:10]:
                print("  " + e)
        print(f"{self.nome}: {len(self.res) - len(falhas)} de {len(self.res)} certos")
        sys.exit(1 if falhas or self.erros or not self.res else 0)


def ir(pg, rota: str, espera: int = 1100):
    pg.evaluate(f"location.hash = '{rota}'")
    pg.wait_for_timeout(espera)


def texto(pg) -> str:
    """Texto da tela em minúsculas (os títulos de seção aparecem em maiúsculas pelo CSS)."""
    return pg.inner_text("body").lower()


def salvar_folha(pg, espera: int = 900):
    pg.locator(".folha-rodape button").last.click()
    pg.wait_for_timeout(espera)


def criar_gestao(pg, celula: str, lider: str, lider2: str | None = None, senha: str = "senha-pedro-1"):
    """Cria uma gestão nova pela página inicial, com a senha de líder de teste."""
    pg.goto(BASE)
    pg.wait_for_timeout(900)
    pg.click("button:has-text('Criar a gestão da minha célula')")
    pg.get_by_label("Senha de líder").fill(SENHA_LIDER)
    pg.keyboard.press("Enter")
    pg.wait_for_timeout(2500)
    pg.get_by_label("Nome da célula").fill(celula)
    pg.get_by_label("Nome do líder").fill(lider)
    if lider2:
        pg.get_by_label("Nome da líder").fill(lider2)
    pg.get_by_label("Senha da célula", exact=False).fill(senha)
    pg.get_by_label("Repita a senha").fill(senha)
    pg.click("form button[type=submit]")
    pg.wait_for_selector("nav.abas", timeout=60000)
    pg.wait_for_timeout(1500)


def entrar(pg, celula: str, nome: str, senha: str, espera: int = 3500):
    """Entra pela página inicial com o nome da célula, o nome da pessoa e a senha."""
    pg.goto(BASE)
    pg.wait_for_timeout(900)
    pg.click("button:has-text('Entrar na minha célula')")
    pg.get_by_label("Nome da célula").fill(celula)
    pg.get_by_label("Seu nome").fill(nome)
    pg.get_by_label("Senha").fill(senha)
    pg.click("form button[type=submit]")
    pg.wait_for_selector("nav.abas", timeout=60000)
    pg.wait_for_timeout(espera)


def nova_pessoa(pg, nome: str, lado: str | None = None, cargo: str | None = None):
    """Cadastra uma pessoa pela lista de Pessoas (lado: 'Homem' ou 'Mulher'; cargo: 'lt', 'nucleo'...)."""
    ir(pg, "/pessoas", 700)
    pg.click("button:has-text('Pessoa')")
    pg.wait_for_timeout(400)
    pg.get_by_label("Nome", exact=True).fill(nome)
    if cargo:
        pg.get_by_label("Cargo").select_option(cargo)
    if lado:
        pg.locator(".folha [role=radiogroup][aria-label='Lado'] button", has_text=lado).click()
    salvar_folha(pg)


def nome_unico(prefixo: str) -> str:
    import time

    return f"{prefixo} {int(time.time() * 1000) % 1000000}"
