// Middleware que deixa passar qualquer usuario da equipe: admin ou funcionario (que so mexe em reservas)
// Deve ser usado sempre depois do middleware "auth", que preenche req.usuario
function isEquipe(req, res, next) {
  if (!req.usuario) {
    return res.status(401).json({ erro: 'Usuario nao autenticado' });
  }
  if (!['admin', 'funcionario'].includes(req.usuario.role)) {
    return res.status(403).json({ erro: 'Acesso restrito a equipe' });
  }
  return next();
}

module.exports = isEquipe;
