# Sistema de Aluguel de Quadras Esportivas

Plataforma para gestão de um complexo esportivo (vôlei, futsal, tênis): agenda de reservas,
preços, manutenções e relatórios, com login separado para **admin** e **cliente**.

## Stack

- **Backend**: Node.js + Express + Knex (query builder) + SQLite (via `better-sqlite3`) + JWT
- **Frontend**: Angular + Ionic (responsivo, web)

## Estrutura de pastas

```
esporte/
  back/     API Node/Express
  front/    App Angular/Ionic
```

---

## Backend (`/back`)

### Rodando pela primeira vez

```bash
cd back
npm install
cp .env.example .env      # ajuste o JWT_SECRET antes de ir para produção
npm run migrate            # cria as tabelas no banco (data/dev.sqlite3)
npm run seed                # cria estabelecimento, usuários e quadras de exemplo
npm run dev                  # sobe a API em http://localhost:3000 (com reload automático)
```

### Scripts disponíveis

| Script | O que faz |
|---|---|
| `npm run dev` | sobe a API com reload automático (nodemon) |
| `npm start` | sobe a API sem reload (uso em produção) |
| `npm run migrate` | aplica as migrations pendentes |
| `npm run migrate:rollback` | desfaz o último lote de migrations |
| `npm run seed` | popula o banco com dados de exemplo |
| `npm test` | roda a suíte de testes (Jest + Supertest) em um banco SQLite isolado (`data/test.sqlite3`) |

### Usuários criados pelo seed (só ambiente local)

| Papel | Email | Senha |
|---|---|---|
| admin | admin@esporteulbra.com | esporte123 |
| funcionario | funcionario@esporteulbra.com | funcionario123 |

Nunca rode o seed em produção: essas senhas são públicas. Em produção, os logins são criados
pelo admin na tela **Equipe e acessos**.

### Como o sistema funciona

- **Cliente avulso não tem conta.** No site ele vê as quadras, os horários livres e o valor de
  cada horário, escolhe um ou mais horários seguidos e informa **nome completo e telefone**. O
  pedido nasce `pendente` e ele acompanha tudo pelo link `/reserva/:codigo` (status, chave Pix
  com botão copiar, botão para mandar o comprovante pelo WhatsApp, desistir enquanto pendente).
- **Mensalista** é cadastrado uma vez pela equipe, que marca as datas do mês para ele num
  calendário (com valor combinado). Ele não precisa fazer nada no site.
- **Equipe** entra por `/admin/login` (não há link no site público):
  - `admin`: acesso total (preços, horários, despesas, relatórios, equipe, histórico, configurações)
  - `funcionario`: só painel, agenda e mensalistas (confirma, lança, edita e cancela reservas)

### Modelo de dados

```
estabelecimentos        id, nome, percentual_sinal, chave_pix, whatsapp, horas_expiracao_pendente
usuarios                id, nome, email, senha_hash, role (admin|funcionario), ativo
quadras                 id, nome, tipo_esporte, valor_hora (preco base), descricao, ativa
horarios_funcionamento  quadra_id, dia_semana, hora_abertura, hora_fechamento  (sem linha = fechado)
excecoes_horario        data, quadra_id (null = todas), fechado, hora_abertura, hora_fechamento, motivo
faixas_preco            quadra_id, dia_semana, hora_inicio, hora_fim, valor_hora
mensalistas             id, nome, telefone, observacao, ativo
reservas                id, quadra_id, mensalista_id, nome_visitante, telefone_visitante, data,
                        hora_inicio, hora_fim, status, status_pagamento, forma_pagamento,
                        valor_cobrado, valor_sinal, codigo, motivo_cancelamento, observacao
manutencoes             id, quadra_id, data_inicio, data_fim, tipo, descricao, valor_gasto
despesas                id, categoria (agua|luz|funcionarios|outro), valor, data, comprovante_url
funcionarios            id, nome, salario, ativo   (profissionais da folha: geram a despesa do mes)
historico               usuario_id, usuario_nome, acao, descricao, created_at
```

### Regras de negócio

Centralizadas em [`src/services/reservaService.js`](back/src/services/reservaService.js):

1. Quadra inativa não pode ser reservada.
2. Cliente não reserva no passado (a equipe pode lançar). "Agora" e "hoje" são sempre no fuso de
   Brasília, mesmo com o servidor da Vercel em UTC.
3. `hora_fim` maior que `hora_inicio`; datas `AAAA-MM-DD` e horas `HH:MM` validadas.
4. A reserva precisa caber no **horário de funcionamento** do dia (semanal por quadra, com
   exceções por data: feriado fechado ou horário diferente).
5. Quadra em manutenção bloqueia o dia.
6. Sem sobreposição de horário na mesma quadra (transação + trava da quadra no Postgres e índice
   único parcial para reservas ativas). Reserva cancelada libera o horário.
7. Pedido do site nasce `pendente` e já ocupa o horário; a equipe confirma ou recusa. Lançada pela
   equipe já nasce `confirmada`.
8. Pendente que ninguém confirma **expira** depois de `horas_expiracao_pendente` (0 = nunca).
9. **Valor** = soma das faixas de preço do horário (ou `valor_hora` fora das faixas). A equipe pode
   informar outro valor. O valor fica gravado na reserva: mudar preços não altera reservas feitas.
10. **Sinal** = `percentual_sinal` sobre o valor, só para pedidos do site.
11. Um mesmo telefone tem no máximo 5 pedidos pendentes.
12. Tudo o que a equipe altera vai para o **histórico** (quem, quando, o quê).

### Testes automatizados

`npm test` (Jest + Supertest, SQLite isolado) cobre login e permissões por papel, reserva pelo
site, link de acompanhamento, conflitos, horário de funcionamento e exceções, faixas de preço,
fuso horário, expiração de pendentes, mensalistas (lote de datas), relatórios e histórico.

### Endpoints principais

Todos sob o prefixo `/api`, exceto `/health`. `[equipe]` = admin ou funcionario.

```
POST   /auth/login                       equipe entra
GET    /auth/eu                          [equipe]
PATCH  /auth/senha                       [equipe] troca a propria senha

GET    /quadras, /quadras/:id            [publico]
POST/PUT/DELETE /quadras                 [admin]

GET    /reservas/disponibilidade         [publico] grade de 1h do dia com valor e se esta livre
POST   /reservas/publica                 [publico] pedido com nome/telefone (nasce pendente)
GET    /reservas/publica/:codigo         [publico] acompanhar
PATCH  /reservas/publica/:codigo/cancelar[publico] desistir (so pendente)
GET    /reservas                         [equipe] filtros: data, data_inicio, data_fim, status, quadra_id, mensalista_id
GET    /reservas/agenda?data=            [equipe] grade do dia com todas as quadras
POST   /reservas                         [equipe] avulso (nome/telefone) ou mensalista, ja confirmada
POST   /reservas/lote                    [equipe] varias datas de um mensalista
PATCH  /reservas/:id                     [equipe] muda horario, valor, observacao
PATCH  /reservas/:id/confirmar|cancelar|pagamento   [equipe]

GET/POST/PUT /mensalistas                [equipe] ?mes=AAAA-MM traz o resumo do mes
GET    /painel                           [equipe] pendentes, hoje (+ numeros do mes para admin)
GET/PUT /horarios/:quadraId              [admin]  horario semanal
GET/POST/DELETE /horarios/excecoes       [admin]  feriados e datas especiais
GET/POST/DELETE /precos                  [admin]  faixas de preco
GET/POST/PUT/DELETE /manutencoes         [admin]
GET/POST/PUT/DELETE /despesas            [admin]
GET/POST/PUT/DELETE /funcionarios        [admin]  profissionais da folha
GET    /relatorios/completo              [admin]  ?data_inicio=&data_fim=&tipos=resumo,faturamento,... (o front gera o PDF)
GET/POST/PATCH /usuarios                 [admin]  logins da equipe
GET    /historico                        [admin]
GET    /configuracao                     [publico]  PUT [admin]
```

### Indo para produção

Na Vercel, o back aplica sozinho as migrations pendentes na primeira requisição de cada instância.
Variáveis: `DATABASE_URL` (Supabase), `JWT_SECRET`, `JWT_EXPIRES_IN` e, opcional, `CORS_ORIGIN`.

---

## Frontend (`/front`)

Angular 18 (standalone components) + Ionic 8.

**Site público (sem login)**:
- `/` — home com os esportes, o preço por hora e o passo a passo
- `/quadras` e `/quadras/:id` — escolher o dia, os horários (com o valor de cada um) e pedir a reserva
- `/reserva/:codigo` — acompanhar o pedido, copiar a chave Pix, mandar comprovante no WhatsApp

**Área da equipe (`/admin`, com login)** — menu lateral (vira menu hambúrguer no celular):
Painel · Agenda (grade quadras × horários) · Mensalistas · Quadras, preços e horários ·
Feriados e datas especiais · Manutenções · Despesas e profissionais · Relatórios (PDF) ·
Equipe e acessos · Histórico · Configurações · Minha conta. O funcionário só vê as três primeiras
e a própria conta.

### Fotos por esporte

`shared/esporte-visual.ts` mapeia o `tipo_esporte` da quadra (texto livre cadastrado pelo admin,
ex: "futsal") para uma cor e uma foto em `public/assets/`. `shared/foto-esporte` é o componente
que decide o que mostrar: a foto real quando existe, ou cai para o ícone de bola desenhado em SVG
(`shared/icone-bola`) quando o tipo de esporte ainda não tem foto cadastrada — assim um esporte
novo que o admin cadastrar sem foto não quebra a tela, só aparece com o ícone padrão.

Fotos atuais em `front/public/assets/`: `volei.png`, `futsal.png`, `basquete.png`, `tenis.png`,
`futvolei.png`, `beach-tenis.png`. Isso é diferente do campo `quadras.foto_url` do banco (que é
por quadra individual, ainda não usado na tela) — a foto aqui é por **tipo de esporte**,
compartilhada por todas as quadras daquele esporte.

> ⚠️ Algumas das fotos usadas vieram de bancos de imagem (uma tinha marca d'água de preview do
> Unsplash+, outra parece ser de uma partida profissional de verdade com patrocinadores/atletas
> visíveis). Antes de publicar o site de verdade, vale conferir a licença de cada uma ou trocar
> por fotos próprias do complexo.

### Rodando pela primeira vez

```bash
cd front
npm install
npm start          # ng serve, abre em http://localhost:4200 (precisa do backend rodando em paralelo)
```

`environments/environment.development.ts` aponta para `http://localhost:3000/api` — ajuste se a
API rodar em outro endereço.

### Estrutura

```
src/app/
  core/            services (auth, quadra, reserva, gestao, despesa, manutencao, configuracao),
                   guards (authGuard = equipe logada, adminGuard = so admin), interceptors, models
  home/            landing page publica
  quadras/         lista e pagina da quadra (escolher dia/horarios e pedir a reserva)
  reserva/         acompanhamento do pedido pelo link /reserva/:codigo
  auth/login/      login da equipe (/admin/login)
  admin/           casca com menu lateral + uma pasta por tela; componentes/reserva-acoes
                   (detalhe e acoes de uma reserva, usado na agenda, painel e mensalistas)
  shared/          formatos (datas, moeda, WhatsApp), foto-esporte, icone-bola, logo-ulbra
```

Autenticação: token JWT guardado no `localStorage`, anexado automaticamente pelo `jwtInterceptor`;
um 401 do backend desloga e redireciona para `/admin/login` via `errorInterceptor`.
Os estilos compartilhados da área da equipe ficam em `src/theme/admin.scss`, restritos à classe
`.area-admin`.
