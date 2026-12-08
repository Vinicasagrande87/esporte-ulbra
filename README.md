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

### Usuários criados pelo seed

| Papel | Email | Senha |
|---|---|---|
| admin | admin@esporteulbra.com | esporte123 |
| cliente | cliente@quadras.com | cliente123 |

### Modelo de dados

```
estabelecimentos      id, nome, endereco
usuarios              id, estabelecimento_id, nome, email, senha_hash, role, telefone
quadras               id, estabelecimento_id, nome, tipo_esporte, valor_hora, descricao, foto_url, ativa
reservas_recorrentes  id, quadra_id, usuario_id, dia_semana, hora_inicio, hora_fim, data_inicio, data_fim, ativa
reservas              id, quadra_id, usuario_id, recorrencia_id, data, hora_inicio, hora_fim,
                       status, status_pagamento, forma_pagamento, valor_cobrado
manutencoes           id, quadra_id, data_inicio, data_fim, tipo, descricao, valor_gasto
```

Já modelamos `estabelecimentos` mesmo operando hoje com um único complexo, para permitir
expansão para múltiplas unidades no futuro sem redesenhar o banco.

### Papéis de acesso

| Recurso | Admin | Cliente |
|---|---|---|
| Quadras | CRUD completo | somente leitura |
| Agenda (reservas) | vê/gerencia todas, confirma/recusa pendentes, marca pagamento | vê e cria as próprias (ficam pendentes), cancela as próprias |
| Reservas recorrentes | vê/cancela/confirma todas | cria/cancela as próprias |
| Configuração do sinal (% e chave Pix) | lê e altera | só lê |
| Manutenções e custos | CRUD completo | sem acesso |
| Relatórios | acesso completo | sem acesso |

### Regras de negócio implementadas

Toda a lógica abaixo está centralizada em [`src/services/reservaService.js`](back/src/services/reservaService.js),
para não ficar espalhada/duplicada entre controllers:

1. **Quadra inativa não pode ser reservada.** Admin desativa uma quadra (ex: reforma longa) sem apagar o histórico de reservas antigas.
2. **Não é possível reservar um horário no passado.**
3. **`hora_fim` deve ser maior que `hora_inicio`.**
4. **Quadra em manutenção bloqueia reservas naquele período.** A checagem é por data (a manutenção bloqueia o dia inteiro, não apenas um horário específico).
5. **Conflito de horário**: não pode haver duas reservas ativas com sobreposição de horário na mesma quadra, mesmo que os horários não sejam idênticos (ex: 10:00–11:00 conflita com 10:30–11:30). Reservas canceladas liberam o horário.
6. **Reserva recorrente = "molde" + ocorrências.** Uma recorrência (`reservas_recorrentes`) gera automaticamente uma linha em `reservas` para cada semana, entre `data_inicio` e `data_fim` (ou um horizonte de 90 dias, se não houver `data_fim`). Cada ocorrência pode ser cancelada isoladamente sem afetar a série; cancelar a série inteira só afeta ocorrências **futuras** (o passado não é alterado). Datas que conflitam com outra reserva ou manutenção são puladas e reportadas ao criar a recorrência, em vez de travar a série inteira.
7. **Permissão de cancelamento**: cliente só cancela a própria reserva; admin cancela qualquer uma.
8. **Criar manutenção não cancela reservas existentes automaticamente** — o admin recebe a lista de reservas afetadas na resposta e decide manualmente o que fazer (remarcar, avisar o cliente, etc.), para não cancelar algo sem o admin saber.
9. **Reserva do cliente aguarda confirmação do admin.** Ela nasce `pendente` e já ocupa o horário (ninguém reserva por cima); o admin confirma (`confirmada`) ou recusa (`cancelada`, libera o horário). Reserva criada pelo próprio admin já nasce confirmada. Horário fixo pode ser confirmado de uma vez (todas as ocorrências futuras pendentes). Relatórios contam só reservas confirmadas.
   **Pagamento é manual** (sem gateway por enquanto): cada reserva tem `status_pagamento` (`pendente`/`pago`), alterado só pelo admin.
10. **Valor cobrado é fixo por quadra** (`valor_hora`) e calculado no momento da criação da reserva, proporcional à duração — assim o valor histórico de uma reserva não muda se o preço da quadra for reajustado depois.
11. **Reservar exige cadastro** (com telefone obrigatório, para o admin combinar o sinal). Sem login, a vitrine mostra só livre/ocupado e o botão "Reservar" leva ao login/cadastro, voltando para a mesma quadra depois. As colunas `*_visitante` em `reservas` ficam só para o histórico de quando dava para reservar sem conta.
12. **Sinal antecipado.** `estabelecimentos.percentual_sinal` (0 a 100, padrão 0 = sem sinal) define o % cobrado; o valor é gravado em `reservas.valor_sinal` na criação (mudar o % não altera reservas antigas). A chave Pix (`estabelecimentos.chave_pix`) aparece para o cliente junto com o valor. O admin configura os dois na aba Perfil.

### Testes automatizados

`npm test` cobre, via Jest + Supertest, contra um banco SQLite isolado:

- cadastro e login (incluindo e-mail duplicado e senha incorreta)
- criação de reserva válida e cálculo do valor cobrado
- regra 5 (conflito de horário) e regra 4 (bloqueio por manutenção)
- regra 2 (reserva no passado)
- regra 7 (permissão de cancelamento: dono, outro cliente, admin)

### Endpoints principais

Todos sob o prefixo `/api`, exceto `/health`.

```
POST   /auth/registrar                 cadastro público (sempre cria role=cliente)
POST   /auth/login

GET    /quadras                        [público]  vitrine do site, antes do login
GET    /quadras/:id                    [público]
POST   /quadras                        [admin]
PUT    /quadras/:id                    [admin]
DELETE /quadras/:id                    [admin]   (soft-delete: so desativa)

GET    /reservas                       [logado]  admin ve todas, cliente ve as suas (?status=pendente)
GET    /reservas/disponibilidade       [público]  ?quadra_id=&data= (sem dados pessoais de quem reservou)
POST   /reservas                       [logado]  cliente: nasce pendente; admin: nasce confirmada
PATCH  /reservas/:id/confirmar         [admin]
PATCH  /reservas/:id/cancelar          [logado]  dono ou admin (admin recusando uma pendente)
PATCH  /reservas/:id/pagamento         [admin]

GET    /recorrencias                   [logado]
POST   /recorrencias                   [logado]
PATCH  /recorrencias/:id/cancelar      [logado]  dono ou admin
PATCH  /recorrencias/:id/confirmar     [admin]   confirma as ocorrencias futuras pendentes

GET    /configuracao                   [logado]  percentual_sinal, chave_pix
PUT    /configuracao                   [admin]

GET    /manutencoes                    [admin]
POST   /manutencoes                    [admin]
PUT    /manutencoes/:id                [admin]
DELETE /manutencoes/:id                [admin]

GET    /relatorios/faturamento         [admin]   ?data_inicio=&data_fim=
GET    /relatorios/ocupacao            [admin]   ?data_inicio=&data_fim=
GET    /relatorios/manutencoes         [admin]   ?data_inicio=&data_fim=
```

### Indo para produção

Trocar de SQLite para PostgreSQL/MySQL exige apenas preencher as variáveis `DB_*` no `.env`
e usar `NODE_ENV=production` — o bloco `production` já está pronto em [`knexfile.js`](back/knexfile.js).

---

## Frontend (`/front`)

Angular 18 (standalone components) + Ionic 8.

**Área pública (sem login)**:
- `/` — home com header dividido em faixas por esporte (vôlei, futsal, basquete, tênis,
  futevôlei) e faixa verde com contorno dourado com os atalhos "Login" e "Quadras"
- `/quadras` — vitrine com todas as quadras ativas (nome, tipo, valor/hora)
- `/quadras/:id` — detalhe da quadra com a agenda de disponibilidade (`modoPublico`: mostra
  livre/ocupado, mas pede login para reservar de fato)

**Após o login**, dois "shells" de tabs (definido pelo `role` do JWT):
- **Cliente**: Agenda · Minhas Reservas · Perfil
- **Admin**: Agenda Geral · Quadras · Manutenções · Relatórios · Perfil

A agenda usa um componente compartilhado (`shared/calendario-disponibilidade`) com `ion-datetime`
mensal + lista de horários do dia — cliente reserva/cancela as próprias reservas, admin vê e
cancela qualquer uma, visitante (`modoPublico`) só visualiza.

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
  core/            services (auth, quadra, reserva, recorrencia, manutencao, relatorio),
                   guards (authGuard, adminGuard), interceptors (jwt, error), models
  home/            landing page publica
  quadras/         vitrine publica (lista + detalhe)
  auth/            login, registrar
  shared/          calendario-disponibilidade, icone-bola, esporte-visual, perfil
  cliente/tabs/    agenda, minhas-reservas, perfil
  admin/tabs/      agenda-geral, quadras, manutencoes, relatorios, perfil
```

Autenticação: token JWT guardado no `localStorage`, anexado automaticamente pelo `jwtInterceptor`;
um 401 do backend desloga e redireciona para `/login` via `errorInterceptor`.

### Detalhe de implementação: `ion-tabs` e `ion-router-outlet`

O Ionic (`<ion-tabs>`) sempre cria um `<ion-router-outlet>` interno próprio, mesmo quando já
existe um explícito no template ([ionic-framework#21748](https://github.com/ionic-team/ionic-framework/issues/21748)).
Esse outlet extra fica vazio mas cobre a tela toda e captura cliques que deveriam ir para os
botões da página. `src/styles.scss` neutraliza especificamente esse outlet fantasma (ele é sempre
filho direto de `ion-tabs`, fora de `.tabs-inner`) sem afetar o outlet real. Se um dia trocar de
versão do Ionic/Angular, vale reconferir se esse workaround ainda é necessário.
