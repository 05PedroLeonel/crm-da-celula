#!/usr/bin/env bash
# Testes de ponta a ponta: sobe dois relays MQTT locais e o site (vite) e roda
#  - os testes de rede (tests/*.integracao.ts), que passam pelos relays locais;
#  - os testes de tela (e2e/*.py, Playwright em Python), que clicam no site como no celular.
#
# A senha de líder é só de teste (nunca a de verdade): E2E_SENHA_LIDER, ou uma aleatória. O site lê
# public/lideres-e2e.json no lugar de public/lideres.json; esse arquivo é gerado aqui e apagado no fim.
#
# Uso:  bash e2e/rodar.sh                 (tudo)
#       bash e2e/rodar.sh e2e/inicio.py   (só alguns testes de tela, sem os de rede)
# Precisa de: Node 24, as dependências (npm ci) e Python com o Playwright (pip install playwright,
# e python -m playwright install chromium, ou CHROME=/caminho/do/chrome). Fotos e logs: e2e/saida/.
set -uo pipefail
cd "$(dirname "$0")/.."

export E2E_PORTA="${E2E_PORTA:-4361}"
export E2E_SAIDA="${E2E_SAIDA:-$PWD/e2e/saida}"
export E2E_RELAYS="ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt"
if [ -z "${E2E_SENHA_LIDER:-}" ]; then
  E2E_SENHA_LIDER="teste-$(node -e 'process.stdout.write(require("node:crypto").randomBytes(12).toString("hex"))')"
fi
export E2E_SENHA_LIDER
[ -n "${GITHUB_ACTIONS:-}" ] && echo "::add-mask::$E2E_SENHA_LIDER"
mkdir -p "$E2E_SAIDA"

PIDS=()
limpar() {
  for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null; done
  rm -f public/lideres-e2e.json
}
trap limpar EXIT

node e2e/preparar.ts || exit 1
node e2e/broker.mjs > "$E2E_SAIDA/relays.log" 2>&1 &
PIDS+=($!)
VITE_ARQUIVO_LIDERES=lideres-e2e.json node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$E2E_PORTA" --strictPort > "$E2E_SAIDA/vite.log" 2>&1 &
PIDS+=($!)

pronto=""
for _ in $(seq 1 60); do
  if curl -sf "http://127.0.0.1:$E2E_PORTA/" > /dev/null && grep -q "18832" "$E2E_SAIDA/relays.log" 2>/dev/null; then
    pronto=1
    break
  fi
  sleep 1
done
if [ -z "$pronto" ]; then
  echo "O site ou os relays locais não subiram:"
  cat "$E2E_SAIDA/vite.log" "$E2E_SAIDA/relays.log"
  exit 1
fi

falhas=()
if [ $# -eq 0 ]; then
  for t in tests/rede.integracao.ts tests/acesso.integracao.ts tests/cadastro.integracao.ts tests/partes.integracao.ts tests/painel.integracao.ts; do
    echo "=== $t"
    RELAYS="$E2E_RELAYS" node "$t" || falhas+=("$t")
  done
  set -- e2e/*.py
fi
for t in "$@"; do
  [ "$(basename "$t")" = "comum.py" ] && continue
  echo "=== $t"
  python3 "$t" || falhas+=("$t")
done

if [ ${#falhas[@]} -gt 0 ]; then
  echo "FALHARAM: ${falhas[*]}"
  exit 1
fi
echo "TUDO CERTO"
