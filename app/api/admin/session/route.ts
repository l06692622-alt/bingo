import {abrirSessaoAdmin,fecharSessaoAdmin} from '@/lib/admin-sessao';
import {mesmaOrigem} from '@/lib/auth';
import {endpoint} from '@/lib/http';
import {limitar,origemIp} from '@/lib/limites';

export const POST=endpoint(async req=>{
  mesmaOrigem(req);
  await limitar('admin-login',origemIp(req),8,60);
  return abrirSessaoAdmin(req);
});

export const DELETE=endpoint(fecharSessaoAdmin);
