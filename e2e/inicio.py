# Início do líder: a próxima célula no topo, os primeiros passos numa linha ("2 de 5 · Continuar"),
# sem os atalhos repetidos, o lembrete do backup do mês; Pessoas e Perfil sem marcas e números à toa.
from comum import Teste, criar_gestao, ir, nome_unico, nova_pessoa, texto

CEL = nome_unico("Inicio")
T = Teste("inicio")
L = T.pagina("2026-12-21T16:00:00-03:00", downloads=True)
criar_gestao(L, CEL, "Pedro Teste")

# 1) a ordem: próxima célula logo depois da saudação, antes dos lembretes e do QR Code
t = texto(L)
T.ok("próxima célula vem antes dos primeiros passos e do QR Code",
     "próxima célula" in t and t.index("próxima célula") < t.index("primeiros passos") < t.index("cadastro pelo qr code"))
T.ok("sem os atalhos (repetiam a barra de baixo)", "atalhos" not in t and L.locator(".atalho").count() == 0)
T.foto(L, "01-inicio-lider")

# 2) primeiros passos numa linha: anel, "x de 5", o próximo passo e Continuar; o ⌄ abre a lista
linha = L.locator(".passos-compacto")
T.ok("primeiros passos numa linha só", linha.count() == 1 and L.locator(".passo").count() == 0 and " de 5" in linha.inner_text() and "Continuar" in linha.inner_text())
L.locator(".passos-abrir").click()
L.wait_for_timeout(300)
T.ok("o ⌄ mostra os 5 passos", L.locator(".passo").count() == 5 and L.locator(".passos-abrir[aria-expanded=true]").count() == 1)
T.foto(L, "02-passos-abertos", False)
L.locator(".passos-abrir").click()
L.wait_for_timeout(300)
proximo = L.locator(".passos-linha-texto > span").inner_text()
L.locator(".passos-ir").click()
L.wait_for_timeout(900)
destino = L.evaluate("location.hash")
T.ok(f"Continuar leva ao próximo passo ({proximo} → {destino})", destino in ("#/config", "#/pessoas", "#/funcoes", "#/semana"))

# 3) backup: gestão nova sem semana não pede; com a primeira semana aberta, pede
ir(L, "/inicio", 900)
T.ok("gestão recém-criada não pede backup", "backup do mês" not in texto(L))
L.locator("button:has-text('Abrir a semana de')").first.click()
L.wait_for_timeout(1500)
ir(L, "/inicio", 1000)
t = texto(L)
T.ok("com a semana aberta, o Início pede o backup do mês", "backup do mês" in t and "ainda não tem cópia de segurança" in t)
T.foto(L, "03-lembrete-backup", False)
with L.expect_download() as baixou:
    L.locator(".lembrete-backup button", has_text="Baixar cópia").click()
arquivo = baixou.value.suggested_filename
L.wait_for_timeout(800)
T.ok(f"baixou a cópia ({arquivo}) e o lembrete sumiu", arquivo.startswith("gestao-celula-2026-12-21") and "backup do mês" not in texto(L))
ir(L, "/config", 1200)
T.ok("Configurações mostra a última cópia", "Última cópia: 21/12/2026, por Pedro" in L.inner_text("body"))

# 31 dias depois o lembrete volta; "daqui a 1 semana" adia
L.context.clock.set_fixed_time("2027-01-22T10:00:00-03:00")
L.reload()
L.wait_for_selector("nav.abas", timeout=60000)
L.wait_for_timeout(2000)
ir(L, "/inicio", 1000)
T.ok("31 dias depois volta a pedir", "a última cópia foi há 31 dias" in texto(L))
L.locator(".lembrete-backup button", has_text="Lembrar daqui a 1 semana").click()
L.wait_for_timeout(500)
L.reload()
L.wait_for_selector("nav.abas", timeout=60000)
L.wait_for_timeout(1500)
T.ok("adiado por uma semana", "backup do mês" not in texto(L))

# 4) Pessoas: quem não tem cadastro mostra só "sem cadastro" (sem o "sem WhatsApp" junto)
nova_pessoa(L, "Bia Prado", None)
ir(L, "/pessoas", 1200)
marcas = L.locator(".cartao:has-text('Bia Prado') .marcas").inner_text()
T.ok(f"Bia sem cadastro: só uma marca ({marcas.strip()})", "sem cadastro" in marcas and "sem WhatsApp" not in marcas)
T.foto(L, "04-pessoas", False)

# 5) Perfil de quem acabou de chegar: sem a fileira de zeros
ir(L, "/config", 900)
L.get_by_label("Neste aparelho, eu sou").select_option(label="Bia Prado")
L.wait_for_timeout(2500)
ir(L, "/perfil", 1200)
T.ok("perfil novo sem 0 funções / 0 semanas / 0 aulas / 0 favoritas", L.locator(".numeros").count() == 0 and "0 funções" not in L.inner_text("body"))
T.foto(L, "05-perfil-novo")

T.fim()
