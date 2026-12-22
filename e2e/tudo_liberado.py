# Acesso dado tem que funcionar por inteiro: libera TUDO no Painel para o Membro e passa por cada tela
# procurando cadeado ou "sem acesso" sobrando; depois mexe em cada parte da Multiplicação. A Maddu não tem
# lado (homem ou mulher): mesmo assim o acesso vale.
from comum import Teste, criar_gestao, entrar, ir, nome_unico, nova_pessoa, salvar_folha

CEL = nome_unico("Tudo")
AGORA = "2026-12-25T21:00:00-03:00"
T = Teste("tudo-liberado")
L = T.pagina(AGORA)
criar_gestao(L, CEL, "Ana Lider", "Beto Lider", senha="senha-ana-1")
nova_pessoa(L, "Maddu Teste")
nova_pessoa(L, "Lucas Lima", "Homem")
nova_pessoa(L, "Bia Prado", "Mulher")
ir(L, "/config")
campo = L.get_by_label("Criar a senha da sala (mínimo 6 caracteres)")
campo.fill("sala-123"); campo.press("Enter"); L.wait_for_timeout(4000)
ir(L, "/inicio"); L.locator("button:has-text('Abrir a semana de')").first.click(); L.wait_for_timeout(1500)
sid = L.evaluate("location.hash").split("/")[-1]
ir(L, "/acessos/cargo-membro")
for g in L.locator(".niveis").all():
    g.locator("button").last.click()
L.click("button:has-text('Salvar')"); L.wait_for_timeout(4000)
ir(L, "/pessoas"); L.locator(".cartao", has_text="Lucas Lima").first.click(); L.wait_for_timeout(700)
pid = L.evaluate("location.hash").split("/")[-1]

M = T.pagina(AGORA)
entrar(M, CEL, "Maddu Teste", "sala-123", 6000)
for rota in ["/inicio", f"/semana/{sid}", "/agenda", "/multiplicacao", "/palavras", "/pessoas", f"/pessoa/{pid}", "/funcoes", "/discipulado", "/perfil", "/mais"]:
    ir(M, rota, 1300)
    n = M.locator("main .trancado, main .sem-acesso, main .chip-trancado, main [aria-disabled=true]").count()
    T.ok(f"{rota.replace(pid, 'lucas')}: sem cadeado", n == 0)
    if n:
        T.foto(M, "cadeado-" + rota.strip("/").replace("/", "-"))

# mexe em cada parte da multiplicação
ir(M, "/multiplicacao", 1500)
M.locator("#submeta-deus button", has_text="Ver as células").click(); M.wait_for_timeout(600)
for r in M.locator(".folha [aria-label='A presença de Deus foi nítida?']").all():
    r.locator("button", has_text="Sim, nítida").click(); M.wait_for_timeout(700)
T.foto(M, "deus", False)
M.keyboard.press("Escape"); ir(M, "/inicio", 500); ir(M, "/multiplicacao", 1200)
M.locator("#submeta-membros button", has_text="Ajustar a meta").click(); M.wait_for_timeout(500)
for b in M.locator(".folha button[aria-label^='Mais (Meta']").all():
    b.click(); b.click()
salvar_folha(M, 1500)
M.locator("#submeta-anfitriao button", has_text="Escolher o anfitrião").click(); M.wait_for_timeout(500)
M.get_by_label("Quem abre a casa").select_option(label="Bia Prado"); salvar_folha(M, 1500)
M.locator("#submeta-data button", has_text="Definir a data").click(); M.wait_for_timeout(500)
M.get_by_label("Data", exact=True).fill("2027-06-12"); salvar_folha(M, 1500)
ir(M, f"/pessoa/{pid}", 1200)
M.locator("[aria-label='Etapa'] button", has_text="Servir").click(); M.wait_for_timeout(600)
M.locator("[aria-label='Potencial'] button", has_text="Futuro LT").click(); M.wait_for_timeout(600)
ir(M, "/pessoas", 900); M.locator(".cartao", has_text="Bia Prado").first.click(); M.wait_for_timeout(900)
M.locator("[aria-label='Quando multiplicar'] button", has_text="Fica").click(); M.wait_for_timeout(3500)

ir(L, "/multiplicacao", 3500)
t = L.inner_text("main")
T.ok("líder recebe a data, o anfitrião e a presença de Deus", "12/06/2027" in t and "Bia Prado" in t and "Nítida" in t)
T.ok("líder recebe a meta", "2 pessoas" in t)
ir(L, f"/pessoa/{pid}", 1200)
sel = lambda r: L.locator(f"[role=radiogroup][aria-label='{r}'] [aria-checked=true]").all_inner_texts()
T.ok(f"líder recebe a etapa e o potencial ({sel('Etapa')} {sel('Potencial')})", "Servir" in str(sel("Etapa")) and "Futuro LT" in str(sel("Potencial")))
ir(L, "/pessoas", 900); L.locator(".cartao", has_text="Bia Prado").first.click(); L.wait_for_timeout(900)
T.ok("líder recebe a divisão", "Fica" in str(sel("Quando multiplicar")))
T.fim()
