# Barra de baixo do líder (com "Multiplicação"): cabe sem encostar nas vizinhas em várias larguras.
from comum import SAIDA, Teste, criar_gestao, nome_unico

MEDIR = """() => [...document.querySelectorAll('nav.abas .aba')].map(b => {
  const s = b.querySelector('span').getBoundingClientRect();
  return {nome: b.innerText.trim(), l: s.left, r: s.right};
})"""

T = Teste("barra-de-abas")
L = T.pagina()
criar_gestao(L, nome_unico("Abas"), "Pedro Teste")
for largura in [320, 360, 375, 390, 412, 430]:
    L.set_viewport_size({"width": largura, "height": 844})
    for rota in ["/", "/multiplicacao", "/interativo"]:
        L.evaluate(f"location.hash = '{rota}'")
        L.wait_for_timeout(700)
        m = L.evaluate(MEDIR)
        nomes = [x["nome"] for x in m]
        folgas = [round(m[i + 1]["l"] - m[i]["r"], 1) for i in range(len(m) - 1)]
        dentro = m[0]["l"] >= 0 and m[-1]["r"] <= largura
        T.ok(f"{largura}px {rota}: {nomes[3]} cabe (menor folga {min(folgas)}px)", min(folgas) >= 6 and dentro)
        if largura in (320, 390):
            L.screenshot(path=str(SAIDA / f"barra-de-abas-{largura}-{rota.strip('/') or 'inicio'}.png"), clip={"x": 0, "y": 844 - 80, "width": largura, "height": 80})
T.fim()
