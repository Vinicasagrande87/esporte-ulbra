// Limite de tentativas guardado no banco (funciona mesmo com varias instancias na Vercel).
// Uso: limitar({ prefixo: 'reserva-publica', maximo: 10, janelaMinutos: 60, mensagem: '...' })
const db = require('../db');

// IP do cliente. Na Vercel o cabecalho x-forwarded-for e preenchido pela propria Vercel.
function ipDoCliente(req) {
  const encaminhado = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return encaminhado || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'desconhecido';
}

function desde(minutos) {
  return new Date(Date.now() - minutos * 60 * 1000);
}

async function contar(chave, janelaMinutos) {
  const linha = await db('tentativas_acesso').where('chave', chave).andWhere('criado_em', '>=', desde(janelaMinutos)).count({ total: '*' }).first();
  return Number(linha?.total || 0);
}

async function registrar(chave) {
  await db('tentativas_acesso').insert({ chave: chave.slice(0, 200), criado_em: new Date() });
  // de vez em quando apaga registros com mais de 1 dia, para a tabela nao crescer
  if (Math.random() < 0.02) {
    await db('tentativas_acesso').where('criado_em', '<', desde(24 * 60)).del();
  }
}

async function limpar(chave) {
  await db('tentativas_acesso').where('chave', chave).del();
}

// Middleware: conta cada requisicao por IP; acima do maximo responde 429
function limitar({ prefixo, maximo, janelaMinutos, mensagem }) {
  return async (req, res, next) => {
    try {
      const chave = `${prefixo}:${ipDoCliente(req)}`;
      if ((await contar(chave, janelaMinutos)) >= maximo) {
        res.set('Retry-After', String(janelaMinutos * 60));
        return res.status(429).json({ erro: mensagem });
      }
      await registrar(chave);
      return next();
    } catch (erro) {
      return next(erro);
    }
  };
}

module.exports = { limitar, contar, registrar, limpar, ipDoCliente };
