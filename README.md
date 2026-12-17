# Gestão da Célula

**A célula se organiza num lugar só: funções da semana, momentos da noite, pessoas, discipulado, agenda, palavras e
cursos.** Cada célula cria a sua gestão na página inicial e cada pessoa entra com o próprio nome. O WhatsApp continua sendo o canal de aviso, mas sem bot: o site monta a mensagem e abre o WhatsApp, e quem
aperta enviar é sempre uma pessoa.

Site: https://05pedroleonel.github.io/crm-da-celula/

## Custo zero

- Site estático no **GitHub Pages**.
- Dados criptografados (AES-GCM) e assinados (ECDSA) passando por dois relays **MQTT públicos** (EMQX e Mosquitto),
  no mesmo esquema dos outros sites da célula. Cada documento fica retido nos relays; se um relay perder as
  mensagens, qualquer aparelho com uma cópia reenvia sozinho.
- Vídeos das palavras e cursos ficam no **YouTube como "não listado"**; o site só guarda o link.
- WhatsApp por links `wa.me`: sem API, sem bot, sem número pago e sem risco de banimento.

## Entrar

- **Página inicial**: explica o site, tem **Entrar na minha célula**, **Criar a gestão da minha célula** e as células
  salvas no aparelho. A seta **‹** no topo de qualquer tela volta para ela; o nome da célula leva ao Início.
- **Criar**: só líderes com senha. Primeiro vem a **senha de líder do site** (`public/lideres.json`, cofres cifrados;
  as senhas não ficam no código):
  - **senha pessoal de líder** (uma por líder): cria a gestão da célula para valer;
  - **senha geral** (líder central): cria uma gestão **de teste, temporária**, que dura 3 dias. Depois de vencer, o
    login diz que venceu e a gestão some do aparelho e dos relays.

  A senha que liberou não abre gestão nenhuma. Depois vêm o nome da célula, o nome do líder, o nome da líder e a
  senha da célula (diferente da que liberou). Os dois líderes entram com o próprio nome e essa senha.
- **Entrar**: nome da célula + seu nome + senha.
  - **Membros** usam a **senha da sala** (Configurações → Senha da sala).
  - **Líder, LT, núcleo e braço direito** usam a **senha por pessoa** (Configurações → Senhas por pessoa). Líder e LT
    entram com acesso total. Os líderes veem, trocam e tiram cada senha.
- Cada acesso vira (PBKDF2) uma chave e um tópico só dele, com o link da célula e as chaves cifrados dentro. A lista dos
  acessos fica no documento só dos líderes, e os aparelhos de líder reenviam aos relays quando conectam.
- O **link pessoal** e o **Sou líder** (senha antiga) continuam funcionando.

## Cadastro pelo QR Code

- Cada célula tem um **QR Code** (Início → Cadastro pelo QR Code, ou Mais → QR Code e cadastros). Dá para mostrar em
  tela cheia ou baixar uma imagem para imprimir.
- Quem escaneia escolhe **"É minha primeira vez"** (entra como visitante) ou **"Já sou da célula"** (toca no próprio
  nome da lista, ou "meu nome não está aqui") e preenche **nome completo, celular, e-mail, data de nascimento** (a idade
  aparece sozinha), como chamam e quem convidou, com foto opcional. Já entra na hora e vê tudo.
- O aparelho da pessoa cria a chave dela e manda o cadastro **cifrado só para os líderes** (ECDH com a chave dos
  líderes). O primeiro aparelho de líder com o site aberto aceita sozinho: a pessoa entra na lista e os dados vão para
  **Cadastros** (documento só dos líderes), com cada dado para copiar e o **"Já coloquei no célula.in"**.
- Quem já entrou manda os dados de novo em **Perfil → Meu cadastro**. Pelo QR Code só dá para "ser" alguém da lista que
  é membro ou visitante; líder, LT, núcleo e braço direito entram pela senha própria.
- Sem celular na hora: **Cadastrar à mão** na tela de Cadastros.

## Reuniões interativas (aba Interativo)

Aba para os líderes fazerem projetos interativos com a célula, em cartões 3D (giram ao deslizar no celular e
inclinam com o mouse no computador). Cada cartão tem uma ilustração, um mini resumo e abre o site do projeto:
**Discipulado Interativo**, **Oscar da Célula** e **Célula da Visão**. Projeto novo: um item a mais em
`src/lib/projetos.ts` (e, se quiser, uma arte própria em `src/telas/Interativo.tsx`), e também em `src/lib/sites.ts`
de todos os sites, para aparecer na **Área interativa** do menu.

## Cabeçalho e menu

Na página inicial, o cabeçalho é igual em todos os sites: **menu (três linhas)** e o **nome do site** de um lado,
**Sou líder** no outro canto. O menu tem **Sou líder**, **Área interativa** (uma pasta com todos os sites, para
navegar entre eles: `src/lib/sites.ts`), **Como funciona para o membro** e **Dúvidas**. Aqui, o Sou líder da página
inicial leva para **Entrar na minha célula** ou **Criar a gestão da minha célula**.

## Foto da célula

Os líderes põem a foto tocando nela (Início, Mais ou Configurações → A célula). Ela aparece no topo do site, na página
inicial, no QR Code, na imagem para imprimir e no cadastro de quem chega.

## Perfil

O avatar no topo abre o perfil: foto, versículo favorito, funções, semanas servindo, cursos com progresso, palavras
favoritas (estrela na palavra), eventos confirmados, ideias, discipulado e como entrar em outro aparelho.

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

- Teste de ponta a ponta pelos relays: `node tests/rede.integracao.ts`, `node tests/acesso.integracao.ts` e
  `node tests/cadastro.integracao.ts` (com brokers locais:
  `RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/cadastro.integracao.ts`).
- Em localhost dá para usar relays locais: `?relay=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt`.
- Criar uma célula: `node scripts/criar-celula.ts "Nome" pessoas.json`, com as senhas de líder na entrada padrão (uma
  por linha). Grava a gênese em `public/celulas/<id>.json` e mostra o link. O link é a chave da célula: não vai
  para o código.
- Senhas de líder do site (liberam o Criar): `node scripts/senhas-lideres.ts < senhas.txt`, uma senha por linha (as
  que começam com `geral:` são senhas gerais). Regrava `public/lideres.json` inteiro: mande sempre a lista completa.
  Os cofres usam o mesmo sal, então a conferência deriva a senha uma vez só.
- Publicação: a cada push na `main`, o GitHub Actions roda os testes, compila e publica no GitHub Pages.
- Cópia de segurança: Configurações → Baixar cópia (arquivo criptografado). Guarde uma vez por mês.
