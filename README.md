# Gestão da Célula

**A célula se organiza num lugar só: funções da semana, momentos da noite, pessoas, discipulado, agenda, palavras e
cursos.** Cada célula cria a sua gestão na página inicial e cada pessoa entra com o próprio nome. O WhatsApp continua sendo o canal de aviso, mas sem bot: o site monta a mensagem e abre o WhatsApp, e quem
aperta enviar é sempre uma pessoa.

Site: https://05pedroleonel.github.io/crm-da-celula/

## Custo zero

- Site estático no **GitHub Pages**.
- Dados criptografados (AES-GCM) e assinados (ECDSA) passando por três relays **MQTT públicos** (EMQX, Mosquitto e
  HiveMQ), no mesmo esquema dos outros sites da célula. Cada documento fica retido nos relays; se um relay cair ou
  perder as mensagens, os outros seguem e qualquer aparelho com uma cópia reenvia sozinho quando ele volta. Testado
  num navegador (dez/2026): Mosquitto e HiveMQ guardam as mensagens retidas; o EMQX entrega ao vivo, mas não guardou.
- **Backup do mês**: o Início do líder lembra de baixar a cópia de segurança quando passa de 30 dias (dá para adiar
  uma semana). A data da última cópia fica no documento dos líderes, então todos os líderes sabem.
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
- **Todo mundo faz o cadastro, inclusive os líderes.** O Início lembra até a pessoa fazer, e em Pessoas quem falta
  aparece com "sem cadastro". No aparelho de líder o cadastro grava direto. Para quem lidera, o que todo líder já tem
  vem marcado e travado: batizado, etapa Enviar e os cursos Grande Corrida, Encontro com Deus e Mova 1 e 2 (o Mova 3
  continua livre). O lado (homem ou mulher) vem de quando a gestão foi criada. Os dados aparecem em **Perfil → Meu
  cadastro** e na ficha da pessoa (para os líderes).
- Quem já entrou manda os dados de novo em **Perfil → Meu cadastro**. Pelo QR Code só dá para "ser" alguém da lista que
  é membro ou visitante; líder, LT, núcleo e braço direito entram pela senha própria.
- Sem celular na hora: **Cadastrar à mão** na tela de Cadastros.

## Reuniões interativas (aba Interativo)

Aba para os líderes fazerem projetos interativos com a célula, no jeito de um app de filmes e com as cores da Gestão
(azul-marinho e amarelo): um cartaz grande em destaque que passa sozinho (com **Abrir** e **Saiba mais**), e fileiras
que deslizam para o lado: **Projetos da célula**, **Para cada momento** e **Como levar para a sua célula** (os passos
com números grandes). Tocar num cartaz abre os detalhes do projeto: **Discipulado Interativo**, **Oscar da Célula** e
**Célula da Visão**. Projeto novo: um item a mais em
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

## Cargos, funções e o Painel de acesso

Cada pessoa tem **um cargo** e pode ser responsável por **funções**. O acesso é a **soma** dos dois: em cada ação vale o
maior nível. Não existe "negar": para tirar um acesso, diminua o nível no cargo ou na função.

**Painel de acesso** (Mais → Painel de acesso, só Líder e LT) tem três listas:

- **Cargos**: Líder e LT (acesso total, fixo), Núcleo, Braço direito, Membro e Visitante (vale também para quem abre o link
  sem entrar). Líder e LT mexem no painel. **O LT pode tudo no site, igual ao Líder**; a única coisa que ele não muda são
  os acessos do cargo Líder, que são fixos.
- **Funções**: cada função vira um papel "Responsável <função>", que soma ao cargo de quem é responsável.
- **Tabelas**: cada parte do site. Tocando numa tabela, aparece quem acessa.

Em cada cargo ou função, tabela por tabela, cada ação tem **Não**, **Só o dele** ou **Sim**:

| Grupo | Tabela | Ações |
| --- | --- | --- |
| Semana | Semana | Ver, Abrir semana nova, Mudar horário/local/recado, Marcar semana sem célula, Apagar |
| Semana | Momentos da noite | Ver, Pôr momento, Preencher e mudar (só o dele = só preenche os momentos da função dele), Tirar |
| Semana | Funções da semana | Ver, Preencher (só o dele = só a função de que é responsável) |
| Semana | Mensagens do WhatsApp | Ver a mensagem, Mandar no grupo (e o aviso de semana sem célula), Cobrar as funções |
| Célula | Agenda | Ver, Marcar evento, Editar e Apagar (só o dele = os que marcou), Confirmar que vai |
| Célula | Ideias de extracélula | Ver, Sugerir, Votar, Tirar (só as dele ou todas) |
| Célula | Aniversários | Ver, Mandar parabéns |
| Célula | Pessoas | Ver a lista (cadastrar, editar e tirar: só Líder e LT) |
| Célula | Contatos e cadastro | Ver a ficha dos outros (o próprio cadastro todo mundo faz) |
| Funções | Funções | Ver (criar, editar e apagar: só Líder e LT) |
| Funções | Responsáveis das funções | Ver, Trocar (só o dele = os da função dele) |
| Palavras e cursos | Palavras / Cursos e aulas | Ver, Criar, Editar e Apagar (só o dele = o que criou) |
| Multiplicação | Submetas e planejamento | Ver, Mudar a data, Escolher o anfitrião, Ajustar a meta, Responder a presença de Deus, Marcar futuro LT/anfitrião, Dizer quem fica e quem vai |
| Multiplicação | Caminhada de cada pessoa | Ver e Mudar etapa, batismo e cursos |
| Só líderes | Presença e faltas, Liderança, QR Code e cadastros, Links pessoais, Senhas de entrada, Configurações, Painel | Fixo: Líder e LT (o painel mostra os campos de cada uma) |

- **Sem "Ver", nada mais vale** naquela tabela; liberar uma ação liga o "Ver" junto.
- **Padrão**: sem nada gravado, vale o jeito de antes do painel (Núcleo e Líder de Funções organizam, o responsável
  preenche a dele, a Mídia publica palavras, Núcleo e Braço direito veem os contatos e mandam parabéns...). "Padrão" no
  editor apaga o que foi gravado.
- **Testar**: escolha uma pessoa e veja tudo o que ela pode, e por qual cargo ou função.
- Onde a pessoa vê mas não pode mexer, aparece um **cadeado** com o nome da ação e da tabela, para não parecer defeito.
- As regras ficam na configuração da célula (`acesso:<papel>`), que só os líderes gravam. Cada aparelho aplica as regras
  ao juntar o que as pessoas escreveram, em ordem de tempo: assim "criar", "editar" e "remover" se distinguem e o "só o
  dele" olha quem criou cada registro.
- **Presença, liderança e os links pessoais** ficam cifrados com a chave só dos líderes: por isso são fixos de Líder e LT.
- **Multiplicação** começa só com Líder e LT, e eles liberam por cargo ou função. Os dados continuam cifrados: os aparelhos
  de líder publicam uma cópia de cada parte (`mu/<parte>`) com uma chave só dela, embrulhada para cada pessoa liberada
  (`src/lib/partes.ts`). Quem não foi liberado não abre nem mexendo no site; quem perde o acesso não recebe a chave nova.
  Liberar vale quando um aparelho de líder está com o site aberto. Separando meninos e meninas, cada um mexe no seu lado.
- **O que foi feito com acesso continua**: os aparelhos de líder guardam nos documentos deles o que as pessoas fizeram
  com acesso (evento, semana, momento, palavra, responsáveis...), marcando quem criou cada registro. Se o acesso for
  tirado depois, nada some, e o "só o dele" continua valendo para quem criou.
- **LT que abre pelo link pessoal** (sem senha) também recebe a chave dos líderes: os aparelhos de líder mandam para
  quem tem o cargo Líder ou LT. Se a pessoa deixar de ser Líder ou LT, aquele aparelho sai do modo líder.
- **Verificação geral**: `tests/painel.integracao.ts` libera cada ação do painel para o Membro, faz pelo celular dele e
  confere no líder; depois tira o acesso e confere que bloqueia (90 casos, inclusive o "só o dele").
- **Anotações de discipulado** ficam cifradas com uma senha que só quem escreveu sabe: nem os líderes leem.
- Sem servidor, as permissões são uma trava do site: barram o uso normal, não alguém que monte as mensagens à mão. "Ver"
  esconde a tabela no site; quem tem o link da célula consegue abrir os dados não cifrados para líderes.

## A semana

1. Quem organiza abre a semana (vem do padrão: dia, horário, momentos da noite).
2. **Cobrar funções**: um toque abre o WhatsApp de cada responsável que ainda não preencheu, com a mensagem e o link.
3. Cada responsável preenche a parte dele (quem vai ficar, detalhes, o momento da função).
4. **Mandar no grupo**: abre o WhatsApp com a "Organização da Célula" pronta; é só escolher o grupo.
5. Depois da célula, cada lado marca a presença (o líder os meninos, a líder as meninas) e responde se a presença
   de Deus foi nítida.
6. Semanas com mais de 7 dias são consolidadas pelo aparelho do líder; as cópias das pessoas são limpas depois.

**Semana sem célula** (Natal, Ano Novo, feriado…): no cabeçalho da semana, "Não vai ter célula" (ou "Não teve
célula", depois do horário), com o motivo. Dá para marcar também uma data que nem foi aberta (em "Próxima semana") e
pela tela de presença. A semana fica na lista, mas não conta na presença, na frequência nem nas submetas; o site
monta o aviso para o grupo com a data da próxima célula, e o Início pula para a próxima célula de verdade. Quem pode
é quem muda a semana no Painel de acesso; dá para desfazer ("Vai ter célula sim"). A marca fica na chave
`sc:<semana>` do calendário, separada do índice da semana.

## Multiplicação (Líder, LT e quem eles liberarem)

A aba **Multiplicação** (no lugar de Palavras, na barra dos líderes) mostra as **5 submetas** para a célula multiplicar,
calculadas com o que a célula já preenche no site:

| Submeta | De onde vem | Pronta quando |
| --- | --- | --- |
| Anfitrião | quem os líderes escolhem (os marcados como futuro anfitrião aparecem primeiro) | confirmado |
| Presença de Deus | a pergunta da presença de cada semana | nítida em 3 das últimas 4 células |
| Líder em treinamento | cargo LT e futuro LT de cada lado | cada lado tem o seu LT |
| Membros novos | a meta de pessoas de cada lado × quem está ativo (sem os líderes) | a meta é batida |
| Data de multiplicação | a data (uma só para a célula) e o ritmo de quem chegou nos últimos 3 meses | a data existe e o ritmo dá tempo |

No topo, as 5 aparecem de relance (verde = pronta, amarelo = incompleta). Depois vem um cartão para cada uma: o que é,
cada item com ✓ ou ○ (separado por lado quando é a célula toda), o que **falta** e o botão para resolver. A página
inicial dos líderes também lista as 5, com o que falta em cada uma.

- **Divisão da célula**: cada pessoa fica com os líderes de hoje ou vai com o LT (ou futuro LT) do lado dela, que vai
  liderar a célula nova, na casa do anfitrião. A tela mostra "Ficam com Pedro" e "Vão com Lucas" com os nomes, e avisa
  quando um lado ainda não tem LT ("Falta a LT das meninas").

- **Meninos e meninas**: cada pessoa tem um lado. A presença, a caminhada e o planejamento de cada pessoa são do lado
  dela: quem altera é a liderança daquele lado (o líder é dos meninos e a líder, das meninas, desde a criação da
  gestão; dá para trocar em Configurações → Eu sou). O outro lado aparece com cadeado. Data e anfitrião são da célula
  toda. Dá para desligar a separação em Configurações → Meninos e meninas.
- **Caminhada** (na ficha de cada pessoa): etapa — Ganhar, Consolidar, Servir ou Enviar (o site sugere pelo cargo,
  batismo, cursos, função e presença; o líder confirma) —, batismo (na Central, em outra igreja ou ainda não), os
  cursos da igreja (Grande Corrida e Encontro com Deus, que levam ao batismo, e Mova níveis 1, 2 e 3), o potencial
  (futuro LT ou anfitrião) e se a pessoa fica ou vai com a célula nova.
- **QR Code**: quem chega diz se é homem ou mulher e se é batizado (na Central, em outra igreja ou ainda não); o
  batismo vai direto para a caminhada.
- Dados: `lp/<semana>` guarda a marca de cada pessoa (`pr:<id>`) e o que cada lado anota (`l:<lado>`: visitantes,
  observações, presença de Deus); a caminhada fica no documento de cada pessoa (`lm/<id>`, chave `cam:<id>`) e a
  data, o anfitrião e as metas em `lid` (`mult:*`). Semanas de antes (uma lista só, `p`) continuam valendo.

## Desenvolvimento

```bash
npm install
npm run dev          # http://127.0.0.1:4331
npm test             # testes do núcleo (Node 22.18+)
npm run build
```

- **Testes de ponta a ponta**: `bash e2e/rodar.sh` sobe dois relays locais (`e2e/broker.mjs`) e o site, roda os testes
  de rede (`tests/*.integracao.ts`) e os de tela (`e2e/*.py`, Playwright em Python, como no celular). Precisa de
  `pip install playwright` e `python -m playwright install chromium` (ou `CHROME=/caminho/do/chrome`). Usa uma senha de
  líder só de teste (`public/lideres-e2e.json`, gerado e apagado na hora, fora do Git). No GitHub, o workflow
  **Testes de tela** roda tudo a cada push e guarda as fotos (`e2e/saida/`).
- Só os de rede, com brokers locais: `RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/rede.integracao.ts`.
- Teste de carga com 200 pessoas (só brokers locais): `RELAYS=... node tests/carga.integracao.ts`. Para caber muita
  gente, o que é de uma pessoa só fica num documento dela (`pe/<id>` e, só líderes, `lm/<id>`), e a senha da sala
  tem um acesso por nome (cada um leva só a chave daquela pessoa).
- Em localhost dá para usar relays locais: `?relay=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt`.
- Criar uma célula: `node scripts/criar-celula.ts "Nome" pessoas.json`, com as senhas de líder na entrada padrão (uma
  por linha). Grava a gênese em `public/celulas/<id>.json` e mostra o link. O link é a chave da célula: não vai
  para o código.
- Senhas de líder do site (liberam o Criar): `node scripts/senhas-lideres.ts < senhas.txt`, uma senha por linha (as
  que começam com `geral:` são senhas gerais). Regrava `public/lideres.json` inteiro: mande sempre a lista completa.
  Os cofres usam o mesmo sal, então a conferência deriva a senha uma vez só.
- Senha de líder nova, sem mexer nas outras: `node scripts/adicionar-senha-lider.ts < novas.txt` (só as novas, uma por
  linha). Usa o mesmo sal e as mesmas iterações; os cofres que já estavam lá continuam iguais.
- Publicação: a cada push na `main`, o GitHub Actions roda os testes, compila e publica no GitHub Pages.
- Cópia de segurança: Configurações → Baixar cópia (arquivo criptografado), ou pelo lembrete do Início. Guarde uma vez
  por mês.
