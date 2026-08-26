// Middleware que so deixa passar usuarios com role "admin"
// Deve ser usado sempre depois do middleware "auth", que preenche req.usuario
function isAdmin(req, res, next) {
  // Se nao existe usuario na requisicao, o middleware "auth" nao rodou antes (erro de uso)
  if (!req.usuario) {
    return res.status(401).json({ erro: 'Usuario nao autenticado' });
  }

  // Se o usuario nao for admin, nega o acesso
  if (req.usuario.role !== 'admin') {
    return res.status(403).json({ erro: 'Acesso restrito ao administrador' }); // 403 = sem permissao
  }

  // Usuario e admin, pode seguir para o controller
  return next();
}

// Exporta o middleware
module.exports = isAdmin;
