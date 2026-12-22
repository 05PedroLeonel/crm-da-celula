# O LT pode tudo, igual ao Líder. Única trava: os acessos do cargo Líder no Painel de acesso.
from comum import Teste, criar_gestao, entrar, ir, nome_unico, nova_pessoa, salvar_folha

CEL = nome_unico("LT")
T = Teste("lt-e-lider")

# 1) Pedro (líder) cria a gestão, põe o Lucas como LT e cria a senha dele
L = T.pagina()
criar_gestao(L, CEL, "Pedro Teste")
nova_pessoa(L, "Lucas Lima", "Homem", cargo="lt")
nova_pessoa(L, "Maria Membro", "Mulher")
ir(L, "/config", 1200)
cartao_lucas = L.locator(".cartao:has-text('Lucas Lima'):has-text('Líder em treinamento')")
cartao_lucas.locator("button", has_text="Criar senha").click()
L.wait_for_timeout(500)
L.get_by_label("Senha (mínimo 6 caracteres)").fill("senha-lucas-1")
salvar_folha(L, 4000)
senha_pedro = L.locator(".cartao:has-text('Pedro Teste')").filter(has=L.locator("button:has-text('Trocar'), button:has-text('Criar senha')"))
T.ok("Líder vê e mexe na própria senha", senha_pedro.count() >= 1 and senha_pedro.locator(".trancado").count() == 0)

# 2) Lucas entra pelo nome e senha (com a chave dos líderes)
LT = T.pagina()
entrar(LT, CEL, "Lucas Lima", "senha-lucas-1", 5000)
T.ok("Lucas entra como líder (LT)", LT.locator(".topo-selo", has_text="Líder").count() == 1)

# 3) senhas: mexe em todas, inclusive na da pessoa que é Líder
ir(LT, "/config", 2000)
pedro = LT.locator(".cartao:has-text('Pedro Teste')").filter(has=LT.locator("button:has-text('Trocar')"))
T.ok("LT mexe na senha do Pedro (Líder)", pedro.count() == 1)
T.ok("LT mexe na própria senha", LT.locator(".cartao:has-text('Lucas Lima'):has-text('Líder em treinamento') button", has_text="Trocar").count() == 1)
T.foto(LT, "01-senhas-no-lt")

# 4) ficha do Líder: link, sair, apagar e cargo liberados
ir(LT, "/pessoas", 1200)
LT.locator(".cartao", has_text="Pedro Teste").first.click()
LT.wait_for_timeout(1200)
T.ok("ficha do Líder toda liberada", all(LT.locator("button", has_text=x).count() == 1 for x in ["Trocar link", "Saiu da célula", "Apagar"]))
LT.locator("button[title='Editar']").click()
LT.wait_for_timeout(500)
T.ok("LT escolhe qualquer cargo, inclusive Líder", LT.locator(".folha select option").count() == 6)
LT.keyboard.press("Escape")

# 5) tem o mesmo menu Mais que o Líder
menus = []
for pg in (L, LT):
    ir(pg, "/mais", 1000)
    menus.append(pg.locator("button.menu-item").all_inner_texts())
T.ok("menu Mais do LT igual ao do Líder", menus[0] == menus[1] and len(menus[0]) > 8)

# 6) Painel: edita os outros cargos; o do Líder não abre
ir(LT, "/acessos", 1200)
LT.locator(".cartao-clicavel:has-text('Núcleo')").first.click()
LT.wait_for_timeout(800)
T.ok("LT edita os acessos do Núcleo", LT.locator(".acesso-tabela .niveis").count() > 5)
ir(LT, "/acessos/cargo-lider", 1000)
T.ok("LT não altera os acessos do cargo Líder", LT.locator(".niveis").count() == 0 and LT.locator("button", has_text="Salvar").count() == 0)

T.fim()
