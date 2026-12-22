# Aba Interativo no jeito de app de filmes, com as cores da Gestão: cartaz em destaque que passa sozinho,
# fileiras que deslizam para o lado, passo a passo com números grandes e os detalhes de cada projeto.
from comum import Teste, criar_gestao, ir, nome_unico

T = Teste("interativo")
L = T.pagina()
criar_gestao(L, nome_unico("Inter"), "Pedro Teste")
L.locator("nav.abas >> text=Interativo").click()
L.wait_for_timeout(1500)

cores = L.evaluate("""() => ({
  fundo: getComputedStyle(document.querySelector('.casca-escura')).backgroundImage,
  abrir: getComputedStyle(document.querySelector('.nf-botao-abrir')).backgroundColor,
  logo: getComputedStyle(document.querySelector('.nf-logo')).color,
  aba: getComputedStyle(document.querySelector('.aba-ativa')).color,
})""")
T.ok(f"cores da Gestão: fundo azul-marinho ({cores['fundo'][:60]}…)", "rgb(11, 31, 74)" in cores["fundo"] and "rgb(7, 19, 49)" in cores["fundo"])
T.ok(f"amarelo nos destaques (botão Abrir {cores['abrir']}, marca {cores['logo']}, aba {cores['aba']})",
     cores["abrir"] == "rgb(255, 182, 72)" and cores["logo"] == "rgb(255, 182, 72)" and cores["aba"] == "rgb(255, 182, 72)")

# destaque
titulos = ["Discipulado Interativo", "Oscar da Célula", "Célula da Visão"]
T.ok("cartaz em destaque com Abrir e Saiba mais", L.locator(".nf-destaque-titulo").inner_text() in titulos
     and L.locator(".nf-destaque a.nf-botao-abrir").count() == 1 and L.locator(".nf-destaque button", has_text="Saiba mais").count() == 1)
T.foto(L, "01-tela")
T.foto(L, "01b-topo", False)
L.locator(".nf-ponto").nth(1).click()
L.wait_for_timeout(1200)
T.ok("os pontinhos trocam o destaque", L.locator(".nf-destaque-titulo").inner_text() == titulos[1] and L.locator(".nf-ponto[aria-selected=true]").count() == 1)
T.ok("o Abrir do destaque leva ao site do projeto", "oscar-da-celula" in (L.locator(".nf-destaque a.nf-botao-abrir").get_attribute("href") or ""))

# fileiras
T.ok("Projetos da célula: 3 cartazes e o Em breve", L.locator("#nf-projetos .nf-poster").count() == 4 and L.locator(".nf-poster-breve").count() == 1)
T.ok("Para cada momento: 3 cartazes deitados", L.locator("#nf-momentos .nf-paisagem").count() == 3)
T.ok("Como levar: 3 passos com os números grandes", L.locator("#nf-como .nf-top-num").all_inner_texts() == ["1", "2", "3"])
largura = L.evaluate("document.querySelector('#nf-momentos .nf-trilho').scrollWidth > document.querySelector('#nf-momentos .nf-trilho').clientWidth")
T.ok("a fileira desliza para o lado", largura)

# detalhes
L.locator("#nf-projetos .nf-poster").nth(2).click()
L.wait_for_timeout(600)
modal = L.locator(".nf-modal")
T.ok("tocar no cartaz abre os detalhes", modal.count() == 1 and "Célula da Visão" in modal.inner_text() and "Abrir o projeto" in modal.inner_text())
T.ok("detalhes com o link do projeto", "celula-da-visao" in (modal.locator("a.nf-botao-abrir").get_attribute("href") or ""))
T.foto(L, "02-detalhes", False)
L.keyboard.press("Escape")
L.wait_for_timeout(300)
T.ok("Esc fecha os detalhes", L.locator(".nf-modal").count() == 0)
L.locator("#nf-momentos .nf-paisagem").first.click()
L.wait_for_timeout(500)
L.locator(".nf-fechar").click()
L.wait_for_timeout(300)
T.ok("o X fecha os detalhes", L.locator(".nf-modal").count() == 0)

# atalhos do topo
L.evaluate("window.scrollTo(0, 0)")
L.wait_for_timeout(300)
antes = L.evaluate("document.querySelector('#nf-como').getBoundingClientRect().top")
L.locator(".nf-chips button", has_text="Como usar").click()
L.wait_for_timeout(900)
topo = L.evaluate("document.querySelector('#nf-como').getBoundingClientRect().top")
T.ok(f"o atalho Como usar leva à fileira ({round(antes)}px → {round(topo)}px do topo)", antes > 844 and 0 <= topo < 844 - 200)

# telas largas
L.set_viewport_size({"width": 1100, "height": 800})
ir(L, "/interativo", 900)
T.foto(L, "03-computador", False)
T.ok("no computador o destaque não estica (até 420px)", L.evaluate("document.querySelector('.nf-destaque-cartao').getBoundingClientRect().width") <= 421)

T.fim()
