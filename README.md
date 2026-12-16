# CRM da Célula

**A célula se organiza num lugar só: funções da semana, momentos da noite, pessoas, discipulado, agenda, palavras e
cursos.** O WhatsApp continua sendo o canal de aviso, mas sem bot: o site monta a mensagem e abre o WhatsApp, e quem
aperta enviar é sempre uma pessoa.

Site: https://05pedroleonel.github.io/crm-da-celula/

## Custo zero

- Site estático no **GitHub Pages**.
- Dados criptografados (AES-GCM) e assinados (ECDSA) passando por dois relays **MQTT públicos** (EMQX e Mosquitto),
  no mesmo esquema dos outros sites da célula. Cada documento fica retido nos relays; se um relay perder as
  mensagens, qualquer aparelho com uma cópia reenvia sozinho.
- Vídeos das palavras e cursos ficam no **YouTube como "não listado"**; o site só guarda o link.
- WhatsApp por links `wa.me`: sem API, sem bot, sem número pago e sem risco de banimento.

## Cargos e funções (estilo Discord)

Cada pessoa tem **um cargo** e pode ser responsável por **funções**. A permissão é a soma dos dois.

| Área | Líder e LT | Núcleo | Braço direito | Membro | Quem tem a função |
| --- | --- | --- | --- | --- | --- |
| Pessoas, cargos, funções, configurações | Edita | Vê (troca responsáveis) | Vê | Vê nomes | Líder de Funções troca responsáveis |
| Organização da semana | Edita tudo | Edita tudo | Vê | Vê | Edita a parte da função (e o momento ligado a ela) |
| Presença e faltas | Edita | — | — | — | — |
| Liderança (pontos fortes e fracos, futuros LT) | Edita | — | — | — | — |
| Discipulado | Vê quem discipula quem | Os próprios | Os próprios | Os próprios | — |
| Agenda e extracélula | Edita | Edita | Sugere ideias | Sugere ideias, vota, confirma | — |
| Palavras e cursos | Edita | Vê | Vê | Vê | Mídia publica |
| Botões de WhatsApp | Usa | Usa | — | — | Líder de Funções usa |

- **Líderes e LTs** entram com a **senha de líder** (Mais → Sou líder). Cada líder pode ter a sua senha.
- **As outras pessoas** entram pelo **link pessoal** que o líder manda pelo WhatsApp (Pessoas → pessoa → Link pessoal).
  O link leva a chave de assinatura da pessoa: o que ela escreve só vale onde o cargo ou a função dela permite.
  "Trocar link" cancela o antigo.
- **Presença, liderança e os links pessoais** ficam cifrados com a chave só dos líderes.
- **Anotações de discipulado** ficam cifradas com uma senha que só quem escreveu sabe: nem os líderes leem.
- Sem servidor, as permissões são uma trava do site: barram o uso normal, não alguém que monte as mensagens à mão.

## A semana

1. Quem organiza abre a semana (vem do padrão: dia, horário, momentos da noite).
2. **Cobrar funções**: um toque abre o WhatsApp de cada responsável que ainda não preencheu, com a mensagem e o link.
3. Cada responsável preenche a parte dele (quem vai ficar, detalhes, o momento da função).
4. **Mandar no grupo**: abre o WhatsApp com a "Organização da Célula" pronta; é só escolher o grupo.
5. Depois da célula, o líder marca a presença.
6. Semanas com mais de 7 dias são consolidadas pelo aparelho do líder; as cópias das pessoas são limpas depois.

## Desenvolvimento

```bash
npm install
npm run dev          # http://127.0.0.1:4331
npm test             # testes do núcleo (Node 22.18+)
npm run build
```

- Teste de ponta a ponta pelos relays: `node tests/rede.integracao.ts` (com brokers locais:
  `RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/rede.integracao.ts`).
- Em localhost dá para usar relays locais: `?relay=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt`.
- Criar uma célula: `node scripts/criar-celula.ts "Nome" pessoas.json`, com as senhas de líder na entrada padrão (uma
  por linha). Grava a gênese em `public/celulas/<id>.json` e mostra o link. O link é a chave da célula: não vai
  para o código.
- Publicação: a cada push na `main`, o GitHub Actions roda os testes, compila e publica no GitHub Pages.
- Cópia de segurança: Configurações → Baixar cópia (arquivo criptografado). Guarde uma vez por mês.
