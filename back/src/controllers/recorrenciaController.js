// Controller de reservas recorrentes (o "horario fixo" do cliente, ex: toda terca as 20h)
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio
const reservaService = require('../services/reservaService'); // gera/cancela as ocorrencias

// GET /recorrencias - admin ve todas; cliente ve so as proprias
async function listar(req, res, next) {
  try {
    let consulta = db('reservas_recorrentes'); // consulta base

    if (req.usuario.role !== 'admin') {
      consulta = consulta.where('usuario_id', req.usuario.id); // cliente so ve as proprias recorrencias
    }

    const recorrencias = await consulta.orderBy('dia_semana'); // ordena pelo dia da semana
    return res.json(recorrencias);
  } catch (erro) {
    return next(erro);
  }
}

// POST /recorrencias - cria uma nova recorrencia e ja gera as ocorrencias na agenda
async function criar(req, res, next) {
  try {
    const { quadra_id, dia_semana, hora_inicio, hora_fim, data_inicio, data_fim } = req.body; // dados do formulario

    if (quadra_id == null || dia_semana == null || !hora_inicio || !hora_fim || !data_inicio) {
      throw new AppError('quadra_id, dia_semana, hora_inicio, hora_fim e data_inicio sao obrigatorios', 400);
    }
    if (dia_semana < 0 || dia_semana > 6) {
      throw new AppError('dia_semana deve ser um numero entre 0 (domingo) e 6 (sabado)', 400);
    }
    if (hora_inicio >= hora_fim) {
      throw new AppError('Horario de inicio deve ser anterior ao horario de fim', 400);
    }

    // Admin pode cadastrar recorrencia em nome de outro usuario; cliente so para si mesmo
    const ehAdmin = req.usuario.role === 'admin';
    const usuarioId = ehAdmin && req.body.usuario_id ? req.body.usuario_id : req.usuario.id;

    const [{ id }] = await db('reservas_recorrentes')
      .insert({
        quadra_id,
        usuario_id: usuarioId,
        dia_semana,
        hora_inicio,
        hora_fim,
        data_inicio,
        data_fim: data_fim || null, // null = recorrencia por tempo indeterminado
      })
      .returning('id'); // necessario no Postgres para saber o id gerado (SQLite tambem aceita)

    const recorrencia = await db('reservas_recorrentes').where({ id }).first(); // recarrega a recorrencia criada

    // Gera de imediato as ocorrencias futuras na tabela "reservas"
    // Do cliente: ocorrencias pendentes (aguardam o admin); do admin: ja confirmadas
    const { criadas, puladas } = await reservaService.gerarOcorrencias(db, recorrencia, { confirmar: ehAdmin });

    return res.status(201).json({ recorrencia, ocorrencias_criadas: criadas, ocorrencias_puladas: puladas });
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /recorrencias/:id/cancelar - encerra a serie inteira (nao afeta ocorrencias ja passadas)
async function cancelar(req, res, next) {
  try {
    const recorrencia = await reservaService.cancelarRecorrencia(db, req.params.id, req.usuario); // aplica a regra de negocio 6
    return res.json(recorrencia);
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /recorrencias/:id/confirmar - admin confirma de uma vez as ocorrencias futuras pendentes da serie
async function confirmar(req, res, next) {
  try {
    const resultado = await reservaService.confirmarRecorrencia(db, req.params.id);
    return res.json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

// Exporta as funcoes do controller
module.exports = { listar, criar, cancelar, confirmar };
