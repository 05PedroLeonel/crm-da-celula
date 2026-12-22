# Painel de acesso: as três listas, liberar uma ação para o Membro, o acesso somado de uma pessoa
# e as tabelas só de líderes (Multiplicação, Caminhada, Presença...) com os campos e o cadeado.
from comum import Teste, criar_gestao, entrar, ir, nome_unico, salvar_folha

CEL = nome_unico("Painel")
T = Teste("painel-de-acesso")

L = T.pagina()
criar_gestao(L, CEL, "Ana Lider", senha="senha-ana-1")
ir(L, "/pessoas")
L.click("button:has-text('Pessoa')")
L.wait_for_timeout(500)
L.get_by_label("Nome", exact=True).fill("Maddu Teste")
salvar_folha(L, 1200)
ir(L, "/funcoes")
L.locator(".cartao:has-text('Dinâmica') button[title='Trocar os responsáveis']").click()
L.wait_for_timeout(600)
L.locator(".folha").get_by_text("Maddu Teste").first.click()
salvar_folha(L, 1000)
ir(L, "/config")
L.get_by_label("Criar a senha da sala (mínimo 6 caracteres)").fill("sala-123")
L.get_by_label("Criar a senha da sala (mínimo 6 caracteres)").press("Enter")
L.wait_for_timeout(4000)
ir(L, "/semana")
L.click("button:has-text('Abrir semana')")
L.wait_for_timeout(2000)

# o painel
ir(L, "/mais")
T.ok("Mais mostra o Painel de acesso para o líder", L.locator("button.menu-item:has-text('Painel de acesso')").count() == 1)
L.click("button.menu-item:has-text('Painel de acesso')")
L.wait_for_timeout(1200)
T.foto(L, "1-painel")
t = L.inner_text("body")
T.ok("três listas", all(x in t.lower() for x in ["cargos", "funções", "tabelas"]))
T.ok("Líder: ninguém muda o acesso dele", L.locator(".cartao:has-text('Ninguém muda o acesso do Líder')").count() == 1)
T.ok("LT: muda o de todos, menos o do Líder", L.locator(".cartao:has-text('Muda o acesso de todos, menos o do Líder')").count() == 1)
T.ok("tabelas só de líderes com os campos: Caminhada, Multiplicação e Senhas",
     all(L.locator(f".cartao-clicavel:has-text('{n}'):has-text('campos')").count() >= 1 for n in ["Caminhada", "Multiplicação", "Senhas de entrada", "Presença e faltas"]))

# a tabela Caminhada: os campos com cadeado (e o do líder travado)
ir(L, "/acessos/tabela-caminhada")
t = L.inner_text("body")
T.ok("Caminhada mostra etapa, batismo, cursos e o do Líder travado",
     all(x in t for x in ["Etapa: Ganhar", "Batismo", "Grande Corrida", "Mova 3", "Destino na multiplicação", "Travado"]))
T.foto(L, "2-tabela-caminhada")
ir(L, "/acessos/tabela-multiplicacao")
T.ok("Multiplicação mostra as 5 submetas, a data, o anfitrião e a divisão",
     all(x in L.inner_text("body") for x in ["5 submetas", "Data da multiplicação", "Anfitrião", "Divisão"]))

# Responsável Dinâmica
ir(L, "/acessos")
L.click("text=Responsável Dinâmica")
L.wait_for_timeout(1000)
T.foto(L, "3-resp-dinamica")
ir(L, "/acessos")

# Membro: a semana sem célula é uma ação à parte; liberar mandar no grupo
L.locator(".cartao-clicavel:has-text('Membro')").first.click()
L.wait_for_timeout(1000)
semana = L.locator(".acesso-tabela:has-text('Abrir semana nova')")
T.ok("Semana: 'Marcar semana sem célula' separado de 'Mudar horário'",
     semana.locator(".acesso-linha:has-text('Marcar semana sem célula')").count() == 1
     and semana.locator(".acesso-linha:has-text('Mudar horário, local e recado')").count() == 1)
T.ok("caminhada aparece no cargo, com os campos", L.locator(".acesso-tabela:has-text('Caminhada') .acesso-chip-campo").count() >= 4)
card = L.locator(".acesso-tabela:has-text('Mensagens do WhatsApp')")
card.locator(".acesso-linha:has-text('Mandar no grupo') button:has-text('Sim')").click()
L.wait_for_timeout(300)
ler_on = card.locator(".acesso-linha:has-text('Ver a mensagem') .nivel-on").inner_text()
T.ok("liberar Mandar no grupo liga o Ver junto", ler_on.strip() == "Sim")
L.click("button:has-text('Salvar')")
L.wait_for_timeout(1500)
T.ok("salvou", "Mudado em" in L.inner_text("body"))

# tabela e pessoa
ir(L, "/acessos/tabela-mensagens")
T.ok("tabela mostra Membro com Mandar no grupo", "Mandar no grupo" in L.locator(".cartao-clicavel:has-text('Membro')").first.inner_text())
ir(L, "/acessos")
L.locator("select").last.select_option(label="Maddu Teste")
L.click("button:has-text('Ver o acesso')")
L.wait_for_timeout(1000)
T.foto(L, "4-acesso-maddu")
t = L.inner_text("body")
T.ok("pessoa: responsável Dinâmica explicado", "pela função Dinâmica" in t)
T.ok("pessoa: o próprio cadastro todos fazem; o que é só de líder aparece numa linha", "Sim (todos)" in t and "Sem acesso: Presença e faltas, Caminhada" in t)
L.wait_for_timeout(4000)

# o membro agora manda no grupo
M = T.pagina()
entrar(M, CEL, "Maddu Teste", "sala-123", 5000)
ir(M, "/semana", 2500)
T.foto(M, "5-membro-semana")
T.ok("membro vê Mandar no grupo", M.locator("a:has-text('Mandar no grupo'), button:has-text('Mandar no grupo')").count() >= 1)
T.ok("membro tem cadeado em Cobrar", M.locator(".cartao:has-text('Cobrar funções') .trancado").count() >= 1)
T.ok("membro não vê o botão de semana sem célula", M.locator("button.botao-sem-celula").count() == 0)
ir(M, "/mais")
T.ok("membro não vê o Painel", M.locator("button.menu-item:has-text('Painel de acesso')").count() == 0)
ir(M, "/acessos")
T.ok("rota do painel trancada para membro", "Você não tem acesso" in M.inner_text("body"))

T.fim()
