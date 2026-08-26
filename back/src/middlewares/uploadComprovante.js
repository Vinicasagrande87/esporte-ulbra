// Middleware de upload do comprovante de uma despesa (PDF ou foto da conta de luz/agua/etc).
// Usa multer com armazenamento em disco, guardando os arquivos em back/uploads/despesas/.
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const AppError = require('../utils/AppError');

// Em teste, usa uma pasta separada para nao sujar os uploads de verdade com arquivos de teste.
// Na Vercel (process.env.VERCEL) o sistema de arquivos e somente leitura, exceto /tmp - la o
// arquivo salvo NAO fica permanente (some quando a funcao "esfria"), entao isso e so para o
// upload nao derrubar o servidor; comprovante de verdade em producao precisa de um storage
// externo (ex: Vercel Blob, S3) no lugar deste disco local.
function calcularPastaUploads() {
  if (process.env.VERCEL) {
    return path.join(require('os').tmpdir(), 'uploads', 'despesas');
  }
  const pastaBase = process.env.NODE_ENV === 'test' ? '../../uploads-test' : '../../uploads';
  return path.join(__dirname, pastaBase, 'despesas');
}

const PASTA_UPLOADS = calcularPastaUploads();

// Garante que a pasta de destino existe antes do multer tentar salvar o arquivo nela
fs.mkdirSync(PASTA_UPLOADS, { recursive: true });

const armazenamento = multer.diskStorage({
  destination: (req, file, cb) => cb(null, PASTA_UPLOADS),
  // Nome unico pra nao sobrescrever arquivos com o mesmo nome original
  filename: (req, file, cb) => {
    const sufixo = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${sufixo}${path.extname(file.originalname)}`);
  },
});

// So aceita PDF ou imagem, que e o que uma conta de luz/agua costuma ser
function filtroDeArquivo(req, file, cb) {
  const permitidos = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
  if (!permitidos.includes(file.mimetype)) {
    return cb(new AppError('Comprovante deve ser PDF ou imagem (png/jpg/webp)', 400));
  }
  cb(null, true);
}

const upload = multer({
  storage: armazenamento,
  fileFilter: filtroDeArquivo,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB por arquivo, suficiente pra uma conta escaneada
});

// Middleware pronto para usar na rota: espera um unico arquivo no campo "comprovante"
module.exports = upload.single('comprovante');
